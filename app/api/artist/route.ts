import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireArtist, clean, toInt } from "@/lib/artist";
import { MUSIC_GENRES, GROUP_SIZES } from "@/lib/constants";

export async function GET() {
  const r = await requireArtist();
  if ("error" in r) return r.error;
  const artist = await db.artist.findUnique({
    where: { id: r.artist.id },
    include: { samples: { orderBy: { createdAt: "asc" } } },
  });
  return NextResponse.json(artist);
}

export async function PUT(req: Request) {
  const r = await requireArtist();
  if ("error" in r) return r.error;
  const b = await req.json();

  const name = clean(b.name);
  if (!name) return NextResponse.json({ error: "Artist name is required." }, { status: 400 });

  const genres = Array.isArray(b.genres)
    ? b.genres.filter((g: unknown): g is string => typeof g === "string" && (MUSIC_GENRES as readonly string[]).includes(g))
    : [];
  const groupSize = (GROUP_SIZES as readonly string[]).includes(b.groupSize) ? b.groupSize : null;
  const feeMin = toInt(b.feeMin);
  const feeMax = toInt(b.feeMax);
  if (feeMin !== null && feeMax !== null && feeMin > feeMax) {
    return NextResponse.json({ error: "Minimum fee can't be more than the maximum." }, { status: 400 });
  }

  const artist = await db.artist.update({
    where: { id: r.artist.id },
    data: {
      name,
      bio: clean(b.bio),
      genres,
      city: clean(b.city),
      state: clean(b.state),
      travelRadiusMiles: toInt(b.travelRadiusMiles),
      groupSize,
      setLengths: clean(b.setLengths),
      feeMin,
      feeMax,
      imageUrl: clean(b.imageUrl),
      spotifyUrl: clean(b.spotifyUrl),
      appleMusicUrl: clean(b.appleMusicUrl),
      instagramUrl: clean(b.instagramUrl),
      youtubeUrl: clean(b.youtubeUrl),
      websiteUrl: clean(b.websiteUrl),
    },
  });
  return NextResponse.json(artist);
}
