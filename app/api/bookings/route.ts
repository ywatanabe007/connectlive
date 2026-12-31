import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { clean, toInt, visibleArtistWhere } from "@/lib/artist";
import { addHistory, describe, notify } from "@/lib/bookings";
import { activeVenueKey } from "@/lib/active-venue";

/** Bookings for whichever side the signed-in user is on (venue or musician). */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [venue, artist] = await Promise.all([
    db.venue.findUnique({ where: { id: await activeVenueKey(session.user.id) }, select: { id: true } }),
    db.artist.findUnique({ where: { ownerId: session.user.id }, select: { id: true } }),
  ]);
  if (!venue && !artist) return NextResponse.json([]);

  const bookings = await db.booking.findMany({
    where: venue ? { venueId: venue.id } : { artistId: artist!.id },
    include: {
      venue: { select: { id: true, name: true, city: true, state: true, address: true, imageUrl: true } },
      artist: { select: { id: true, name: true, city: true, imageUrl: true, genres: true } },
    },
    orderBy: [{ date: "asc" }],
  });
  // Bookings made by picking a gig applicant carry the gig's name, so the show
  // has a title on the Bookings page (and the gig doesn't need its own entry).
  const gigs = await db.gigPost.findMany({
    where: {
      OR: [
        { bookingId: { in: bookings.map((b) => b.id) } },
        { id: { in: bookings.map((b) => b.gigPostId).filter((x): x is string => !!x) } },
      ],
    },
    select: { id: true, bookingId: true, title: true },
  });
  const byBooking = new Map(gigs.filter((g) => g.bookingId).map((g) => [g.bookingId, g.title]));
  const byId = new Map(gigs.map((g) => [g.id, g.title]));
  const gigTitle = new Map(bookings.map((b) => [b.id, byBooking.get(b.id) ?? (b.gigPostId ? byId.get(b.gigPostId) : undefined)]));
  return NextResponse.json({
    side: venue ? "VENUE" : "ARTIST",
    bookings: bookings.map((b) => ({ ...b, gigTitle: gigTitle.get(b.id) ?? null })),
  });
}

/** A venue sends a booking request to a musician. */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const me = await db.user.findUnique({ where: { id: session.user.id }, select: { suspended: true } });
  if (me?.suspended) return NextResponse.json({ error: "Your account is suspended." }, { status: 403 });

  const venue = await db.venue.findUnique({ where: { id: await activeVenueKey(session.user.id) } });
  if (!venue) return NextResponse.json({ error: "Only venues can send booking requests." }, { status: 403 });

  const b = await req.json();
  const startTime = clean(b.startTime);
  if (!b.artistId || !b.date || !startTime) {
    return NextResponse.json({ error: "Performer, date and start time are required." }, { status: 400 });
  }
  const date = new Date(b.date);
  if (Number.isNaN(date.getTime()) || b.date < new Date().toISOString().slice(0, 10)) {
    return NextResponse.json({ error: "Pick a date that hasn't passed." }, { status: 400 });
  }

  const artist = await db.artist.findFirst({ where: { id: b.artistId, ...visibleArtistWhere }, include: { owner: true } });
  if (!artist) return NextResponse.json({ error: "That performer isn't available for booking." }, { status: 404 });

  const duplicate = await db.booking.findFirst({
    where: { venueId: venue.id, artistId: artist.id, date, status: { in: ["PENDING", "COUNTERED", "CONFIRMED"] } },
  });
  if (duplicate) return NextResponse.json({ error: "You already have a booking with this performer on that date." }, { status: 409 });

  const booking = await db.booking.create({
    data: {
      venueId: venue.id,
      artistId: artist.id,
      date,
      startTime,
      endTime: clean(b.endTime),
      setLength: clean(b.setLength),
      offeredFee: toInt(b.offeredFee),
      message: clean(b.message),
      history: addHistory({ history: null }, "VENUE", "requested", clean(b.message), { fee: toInt(b.offeredFee), startTime }),
    },
  });

  await notify(
    artist.owner.email,
    `New booking request from ${venue.name}`,
    [`${venue.name} wants to book you: ${describe(booking, venue.name, artist.name)}.`, ...(booking.message ? [`Their note: "${booking.message}"`] : []), "You can accept, decline or suggest different terms."],
    "/artist/bookings"
  );
  return NextResponse.json(booking, { status: 201 });
}
