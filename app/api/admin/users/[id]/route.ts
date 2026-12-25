import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { getPool } from "@/lib/mysql-sync";

const VENUE_TABLE = process.env.MYSQL_VENUE_TABLE ?? "tbl_venues";

type RouteParams = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: RouteParams) {
  await requireAdmin();
  const { id } = await params;
  const { role, isAdmin, resetStrikes } = await req.json();
  const data: { role?: "USER" | "VENUE_OWNER" | "MUSICIAN" | "ADMIN"; isAdmin?: boolean; cancellationStrikes?: number; suspended?: boolean } = {};

  if (role !== undefined) {
    const allowed = ["USER", "VENUE_OWNER", "MUSICIAN", "ADMIN"] as const;
    if (!allowed.includes(role)) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }
    data.role = role;
  }
  if (typeof isAdmin === "boolean") data.isAdmin = isAdmin;
  if (resetStrikes === true) {
    data.cancellationStrikes = 0;
    data.suspended = false;
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  const user = await db.user.update({ where: { id }, data });
  return NextResponse.json({ id: user.id, role: user.role, isAdmin: user.isAdmin });
}

export async function DELETE(_req: Request, { params }: RouteParams) {
  await requireAdmin();
  const { id } = await params;

  const user = await db.user.findUnique({
    where: { id },
    include: { venue: { include: { incentives: true, events: true } }, artist: true },
  });
  if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Delete venue children first to satisfy foreign key constraints
  if (user.venue) {
    const venueId = user.venue.id;

    // Reset the MySQL source row so the venue reappears in search for future claims
    try {
      const pool = getPool();
      await pool.execute(
        `UPDATE \`${VENUE_TABLE}\` SET source = 'ConnectLive', source_event_id = NULL WHERE source_event_id = ?`,
        [venueId]
      );
    } catch (err) {
      console.error("[admin/users DELETE] Failed to reset MySQL venue row:", err);
    }
    // Redemptions reference incentives, so clear them first
    const incentiveIds = user.venue.incentives.map((i) => i.id);
    if (incentiveIds.length > 0) {
      await db.redemption.deleteMany({ where: { incentiveId: { in: incentiveIds } } });
    }
    await db.gigPost.deleteMany({ where: { venueId } });
    await db.booking.deleteMany({ where: { venueId } });
    await db.gig.updateMany({ where: { venueId }, data: { venueId: null } });
    await db.incentive.deleteMany({ where: { venueId } });
    await db.event.deleteMany({ where: { venueId } });
    await db.venue.delete({ where: { id: venueId } });
  }

  if (user.artist) {
    // Samples, gigs and open dates are removed with the artist (cascade).
    await db.booking.deleteMany({ where: { artistId: user.artist.id } });
    await db.artist.delete({ where: { id: user.artist.id } });
  }

  await db.user.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
