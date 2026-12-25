import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clean, requireArtist, toInt } from "@/lib/artist";
import { notify } from "@/lib/bookings";
import { describeGig } from "@/lib/gigs";

type RouteParams = { params: Promise<{ id: string }> };

/** Musician applies to a gig (or updates their application). */
export async function POST(req: Request, { params }: RouteParams) {
  const r = await requireArtist();
  if ("error" in r) return r.error;
  const { id } = await params;
  const owner = await db.user.findUnique({ where: { id: r.session.user!.id! }, select: { suspended: true } });
  if (owner?.suspended) return NextResponse.json({ error: "Your account is suspended." }, { status: 403 });
  if (r.artist.claimStatus === "PENDING" || r.artist.claimStatus === "REJECTED" || !r.artist.active) {
    return NextResponse.json({ error: "Your profile needs to be approved before you can apply to gigs." }, { status: 403 });
  }

  const post = await db.gigPost.findUnique({ where: { id }, include: { venue: { include: { owner: true } } } });
  if (!post || post.status !== "OPEN") return NextResponse.json({ error: "This gig is no longer open." }, { status: 400 });

  const b = await req.json().catch(() => ({}));
  const existing = await db.gigApplication.findUnique({ where: { gigPostId_artistId: { gigPostId: id, artistId: r.artist.id } } });
  const app = await db.gigApplication.upsert({
    where: { gigPostId_artistId: { gigPostId: id, artistId: r.artist.id } },
    create: { gigPostId: id, artistId: r.artist.id, message: clean(b.message), fee: toInt(b.fee) },
    update: { message: clean(b.message), fee: toInt(b.fee), status: "PENDING" },
  });

  if (!existing || existing.status === "WITHDRAWN") {
    await notify(
      post.venue.owner.email,
      `${r.artist.name} applied to your gig`,
      [`${r.artist.name} applied for ${describeGig(post, post.venue)}.`, ...(app.fee != null ? [`Asking fee: $${app.fee}`] : []), ...(app.message ? [`Their note: "${app.message}"`] : []), "Review applicants under Gigs."],
      "/gigs"
    );
  }
  return NextResponse.json(app, { status: existing ? 200 : 201 });
}

/** Musician withdraws their application. */
export async function DELETE(_req: Request, { params }: RouteParams) {
  const r = await requireArtist();
  if ("error" in r) return r.error;
  const { id } = await params;
  const app = await db.gigApplication.findUnique({ where: { gigPostId_artistId: { gigPostId: id, artistId: r.artist.id } } });
  if (!app || app.status !== "PENDING") return NextResponse.json({ error: "Nothing to withdraw." }, { status: 400 });
  await db.gigApplication.update({ where: { id: app.id }, data: { status: "WITHDRAWN" } });
  return NextResponse.json({ ok: true });
}
