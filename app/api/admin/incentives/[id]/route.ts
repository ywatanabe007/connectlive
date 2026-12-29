import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { syncVenueToMySQL } from "@/lib/mysql-sync";

type RouteParams = { params: Promise<{ id: string }> };

/** Admin removes an incentive, then re-syncs the venue's incentives to the app's database. */
export async function DELETE(_req: Request, { params }: RouteParams) {
  await requireAdmin();
  const { id } = await params;
  const incentive = await db.incentive.findUnique({ where: { id }, include: { venue: true } });
  if (!incentive) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await db.redemption.deleteMany({ where: { incentiveId: id } });
  await db.incentive.delete({ where: { id } });

  const venue = incentive.venue;
  const incentives = await db.incentive.findMany({ where: { venueId: venue.id } });
  await syncVenueToMySQL({ ...venue, businessHours: venue.businessHours as any, incentives: incentives as any }).catch((err) =>
    console.error("[mysql-sync] admin incentive delete sync failed:", err)
  );
  return NextResponse.json({ success: true });
}
