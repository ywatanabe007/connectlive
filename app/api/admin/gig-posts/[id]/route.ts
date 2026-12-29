import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";

type RouteParams = { params: Promise<{ id: string }> };

/**
 * Admin removes a posted gig and its applications. A gig that's already been
 * filled has a confirmed booking: cancel that booking first (Manage the venue,
 * then Bookings), so the performer is told.
 */
export async function DELETE(_req: Request, { params }: RouteParams) {
  await requireAdmin();
  const { id } = await params;
  const post = await db.gigPost.findUnique({ where: { id } });
  if (!post) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (post.status === "FILLED" && post.bookingId) {
    const booking = await db.booking.findUnique({ where: { id: post.bookingId }, select: { status: true } });
    if (booking?.status === "CONFIRMED") {
      return NextResponse.json({ error: "This gig is booked. Cancel the booking first (Manage the venue → Live music → Bookings) so the performer is told." }, { status: 400 });
    }
  }
  await db.gigPost.delete({ where: { id } }); // applications are removed with it
  return NextResponse.json({ success: true });
}
