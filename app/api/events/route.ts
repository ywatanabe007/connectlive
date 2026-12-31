import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { syncEventToMySQL } from "@/lib/mysql-sync";
import { activeVenueKey } from "@/lib/active-venue";

async function getVenueForSession() {
  const session = await auth();
  if (!session?.user?.id) return { session: null, venue: null };
  const venue = await db.venue.findUnique({ where: { id: await activeVenueKey(session.user.id) } });
  return { session, venue };
}

export async function GET() {
  const { session, venue } = await getVenueForSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!venue) return NextResponse.json({ error: "No venue found" }, { status: 404 });

  const events = await db.event.findMany({
    where: { venueId: venue.id },
    orderBy: { date: "asc" },
  });

  // Events created from a performer booking carry the performer, so the venue
  // can get back to their profile from the Events page.
  const bookings = await db.booking.findMany({
    where: { venueId: venue.id, eventId: { in: events.map((e) => e.id) } },
    select: { eventId: true, status: true, artist: { select: { id: true, name: true, imageUrl: true } } },
  });
  const byEvent = new Map(bookings.map((b) => [b.eventId, { ...b.artist, bookingStatus: b.status }]));
  return NextResponse.json(events.map((e) => ({ ...e, performer: byEvent.get(e.id) ?? null })));
}

export async function POST(req: Request) {
  const { session, venue } = await getVenueForSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!venue) return NextResponse.json({ error: "No venue found" }, { status: 404 });

  try {
    const {
      title, description, date, startTime, endTime, coverCharge, imageUrl,
      eventType, category, businessType, experienceCategory, timingRestrictions,
      groupFriendly, incentiveHint, incentiveDesc, eventUrl,
    } = await req.json();

    if (!title || !date || !startTime) {
      return NextResponse.json({ error: "Title, date, and start time are required." }, { status: 400 });
    }

    const event = await db.event.create({
      data: {
        venueId: venue.id,
        title: title.trim(),
        description: description?.trim() || null,
        date: new Date(date),
        startTime,
        endTime: endTime || null,
        coverCharge: coverCharge != null && coverCharge !== "" ? parseFloat(String(coverCharge)) : null,
        imageUrl: imageUrl?.trim() || null,
        eventType: eventType?.trim() || null,
        category: category?.trim() || null,
        businessType: businessType?.trim() || null,
        experienceCategory: experienceCategory?.trim() || null,
        timingRestrictions: timingRestrictions?.trim() || null,
        groupFriendly: groupFriendly ?? false,
        incentiveHint: incentiveHint?.trim() || null,
        incentiveDesc: incentiveDesc?.trim() || null,
        eventUrl: eventUrl?.trim() || null,
      },
    });

    // Sync to DigitalOcean MySQL. Awaited: an un-awaited write can be cut off when
    // Vercel ends the function after the response. A failure is logged, not thrown.
    await syncEventToMySQL(event, venue).catch((err) =>
      console.error("[mysql-sync] event POST sync failed:", err)
    );

    return NextResponse.json(event, { status: 201 });
  } catch (err) {
    console.error("[events POST] Error:", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
