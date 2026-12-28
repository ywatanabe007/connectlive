import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { updateVenueSettings } from "@/lib/venue-settings";

type RouteParams = { params: Promise<{ id: string }> };

/** Admin: read any venue's settings, for editing on the owner's behalf. */
export async function GET(_req: Request, { params }: RouteParams) {
  await requireAdmin();
  const { id } = await params;
  const venue = await db.venue.findUnique({ where: { id } });
  if (!venue) return NextResponse.json({ error: "Venue not found" }, { status: 404 });
  return NextResponse.json(venue);
}

/** Admin: save venue settings exactly as the owner's Settings page would. */
export async function PATCH(req: Request, { params }: RouteParams) {
  await requireAdmin();
  const { id } = await params;
  const venue = await db.venue.findUnique({ where: { id } });
  if (!venue) return NextResponse.json({ error: "Venue not found" }, { status: 404 });
  try {
    const updated = await updateVenueSettings(venue, await req.json());
    return NextResponse.json(updated);
  } catch (err) {
    console.error("[admin/venues settings PATCH] Error:", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
