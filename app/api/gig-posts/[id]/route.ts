import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { notify } from "@/lib/bookings";
import { describeGig } from "@/lib/gigs";

type RouteParams = { params: Promise<{ id: string }> };

/** Venue cancels its gig post. Applicants are told. */
export async function PATCH(req: Request, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const { action } = await req.json().catch(() => ({}));

  const post = await db.gigPost.findUnique({
    where: { id },
    include: { venue: true, applications: { where: { status: "PENDING" }, include: { artist: { include: { owner: true } } } } },
  });
  if (!post || post.venue.ownerId !== session.user.id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (action !== "cancel") return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  if (post.status !== "OPEN") return NextResponse.json({ error: "Only open gigs can be cancelled." }, { status: 400 });

  await db.gigPost.update({ where: { id }, data: { status: "CANCELLED" } });
  await db.gigApplication.updateMany({ where: { gigPostId: id, status: "PENDING" }, data: { status: "DECLINED" } });
  for (const a of post.applications) {
    await notify(a.artist.owner.email, `Gig cancelled: ${post.title}`, [`${post.venue.name} cancelled the gig you applied for: ${describeGig(post, post.venue)}.`], "/artist/gigs");
  }
  return NextResponse.json({ ok: true });
}
