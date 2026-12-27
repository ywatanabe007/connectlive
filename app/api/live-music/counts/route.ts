import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireVenue } from "@/lib/artist";

/** Badge counts for the venue's Live music tabs: things waiting on the venue. */
export async function GET() {
  const r = await requireVenue();
  if ("error" in r) return r.error;
  const today = new Date(new Date().toISOString().slice(0, 10));
  const [counterOffers, applicants] = await Promise.all([
    db.booking.count({ where: { venueId: r.venue.id, status: "COUNTERED", date: { gte: today } } }),
    db.gigApplication.count({ where: { status: "PENDING", gigPost: { venueId: r.venue.id, status: "OPEN", date: { gte: today } } } }),
  ]);
  return NextResponse.json({ bookings: counterOffers, gigs: applicants });
}
