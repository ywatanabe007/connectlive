import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { notify } from "@/lib/bookings";

type RouteParams = { params: Promise<{ id: string }> };

/** Approve or reject a musician's claim to a scraped artist listing, or hide/show a profile. */
export async function PATCH(req: Request, { params }: RouteParams) {
  await requireAdmin();
  const { id } = await params;
  const { claimStatus, active } = await req.json();

  const data: { claimStatus?: string; active?: boolean } = {};
  if (claimStatus !== undefined) {
    if (!["APPROVED", "REJECTED"].includes(claimStatus)) return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    data.claimStatus = claimStatus;
  }
  if (typeof active === "boolean") data.active = active;
  if (!Object.keys(data).length) return NextResponse.json({ error: "Nothing to update" }, { status: 400 });

  const artist = await db.artist.update({ where: { id }, data, include: { owner: true } });

  if (claimStatus === "APPROVED") {
    await notify(artist.owner.email, "Your artist profile is approved", [`Your claim to ${artist.name} on ConnectLive is approved. Venues can now find and book you.`], "/artist");
  } else if (claimStatus === "REJECTED") {
    await notify(artist.owner.email, "Your artist claim wasn't approved", [`We couldn't confirm that you own the ${artist.name} listing.`, "Reply to support@connectlive.app with proof (for example a link from your official social account) and we'll take another look."], "/artist");
  }
  return NextResponse.json({ id: artist.id, claimStatus: artist.claimStatus, active: artist.active });
}
