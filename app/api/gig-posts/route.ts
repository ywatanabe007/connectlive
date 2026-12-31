import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { clean, toInt } from "@/lib/artist";
import { MUSIC_GENRES } from "@/lib/constants";
import { notifyMusiciansOfGig } from "@/lib/gigs";
import { activeVenueKey } from "@/lib/active-venue";

const todayUTC = () => new Date(new Date().toISOString().slice(0, 10));

/**
 * Venue: its own gig posts with applicants.
 * Musician: open gigs in their state (plus ones they've applied to), with their application status.
 */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const venue = await db.venue.findUnique({ where: { id: await activeVenueKey(session.user.id) } });
  if (venue) {
    const posts = await db.gigPost.findMany({
      where: { venueId: venue.id },
      include: {
        applications: {
          where: { status: { not: "WITHDRAWN" } },
          include: {
            artist: {
              select: {
                id: true, name: true, city: true, state: true, genres: true, groupSize: true, bio: true,
                feeMin: true, feeMax: true, imageUrl: true, spotifyUrl: true, youtubeUrl: true, instagramUrl: true,
                samples: { select: { id: true, title: true, url: true }, take: 2, orderBy: { createdAt: "asc" } },
              },
            },
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: [{ date: "asc" }],
    });
    return NextResponse.json({ side: "VENUE", posts });
  }

  const artist = await db.artist.findUnique({ where: { ownerId: session.user.id } });
  if (!artist) return NextResponse.json({ error: "No venue or performer profile on this account." }, { status: 404 });

  const posts = await db.gigPost.findMany({
    where: {
      OR: [
        {
          status: "OPEN",
          date: { gte: todayUTC() },
          ...(artist.state ? { venue: { state: { equals: artist.state, mode: "insensitive" } } } : {}),
        },
        { applications: { some: { artistId: artist.id } } },
      ],
    },
    include: {
      venue: { select: { id: true, name: true, city: true, state: true, address: true, businessType: true, imageUrl: true } },
      applications: { where: { artistId: artist.id }, select: { id: true, status: true, fee: true, message: true } },
      _count: { select: { applications: true } },
    },
    orderBy: [{ date: "asc" }],
    take: 100,
  });
  return NextResponse.json({ side: "ARTIST", artistState: artist.state, artistGenres: artist.genres, posts });
}

/** A venue posts a gig. */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = await db.user.findUnique({ where: { id: session.user.id }, select: { suspended: true } });
  if (me?.suspended) return NextResponse.json({ error: "Your account is suspended." }, { status: 403 });
  const venue = await db.venue.findUnique({ where: { id: await activeVenueKey(session.user.id) } });
  if (!venue) return NextResponse.json({ error: "Only venues can post gigs." }, { status: 403 });

  const b = await req.json();
  const title = clean(b.title);
  const startTime = clean(b.startTime);
  if (!title || !b.date || !startTime) return NextResponse.json({ error: "Title, date and start time are required." }, { status: 400 });
  if (b.date < new Date().toISOString().slice(0, 10)) return NextResponse.json({ error: "Pick a date that hasn't passed." }, { status: 400 });
  const budgetMin = toInt(b.budgetMin);
  const budgetMax = toInt(b.budgetMax);
  if (budgetMin != null && budgetMax != null && budgetMin > budgetMax) {
    return NextResponse.json({ error: "Minimum budget can't be more than the maximum." }, { status: 400 });
  }
  const genres = Array.isArray(b.genres)
    ? b.genres.filter((g: unknown): g is string => typeof g === "string" && (MUSIC_GENRES as readonly string[]).includes(g))
    : [];

  const post = await db.gigPost.create({
    data: {
      venueId: venue.id,
      title,
      date: new Date(b.date),
      startTime,
      endTime: clean(b.endTime),
      genres,
      budgetMin,
      budgetMax,
      details: clean(b.details),
    },
  });
  notifyMusiciansOfGig(post, venue).catch((err) => console.error("[gig-posts] notify failed:", err));
  return NextResponse.json(post, { status: 201 });
}

