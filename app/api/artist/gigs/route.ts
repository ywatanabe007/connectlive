import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireArtist, clean } from "@/lib/artist";

export async function GET() {
  const r = await requireArtist();
  if ("error" in r) return r.error;
  const gigs = await db.gig.findMany({ where: { artistId: r.artist.id }, orderBy: { date: "asc" } });
  return NextResponse.json(gigs);
}

/** Add a show the musician booked themselves (portal bookings add their own gigs). */
export async function POST(req: Request) {
  const r = await requireArtist();
  if ("error" in r) return r.error;
  const b = await req.json();
  const venueName = clean(b.venueName);
  const startTime = clean(b.startTime);
  if (!b.date || !startTime || !venueName) {
    return NextResponse.json({ error: "Date, start time and venue are required." }, { status: 400 });
  }
  const gig = await db.gig.create({
    data: {
      artistId: r.artist.id,
      date: new Date(b.date),
      startTime,
      endTime: clean(b.endTime),
      venueName,
      city: clean(b.city),
      ticketUrl: clean(b.ticketUrl),
    },
  });
  return NextResponse.json(gig, { status: 201 });
}

export async function DELETE(req: Request) {
  const r = await requireArtist();
  if ("error" in r) return r.error;
  const id = new URL(req.url).searchParams.get("id");
  const gig = id ? await db.gig.findFirst({ where: { id, artistId: r.artist.id } }) : null;
  if (!gig) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (gig.bookingId) {
    return NextResponse.json(
      { error: "This show came from a booking. Cancel it from Bookings instead." },
      { status: 400 }
    );
  }
  await db.gig.delete({ where: { id: gig.id } });
  return NextResponse.json({ ok: true });
}
