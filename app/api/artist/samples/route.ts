import { NextResponse } from "next/server";
import { del } from "@vercel/blob";
import { db } from "@/lib/db";
import { requireArtist, clean } from "@/lib/artist";
import { MAX_SAMPLES_PER_ARTIST } from "@/lib/constants";

export async function GET() {
  const r = await requireArtist();
  if ("error" in r) return r.error;
  const samples = await db.musicSample.findMany({ where: { artistId: r.artist.id }, orderBy: { createdAt: "asc" } });
  return NextResponse.json(samples);
}

/** Save a sample after the browser finished uploading the file to Vercel Blob. */
export async function POST(req: Request) {
  const r = await requireArtist();
  if ("error" in r) return r.error;
  const { title, genre, url } = await req.json();

  const t = clean(title);
  const u = clean(url);
  if (!t || !u) return NextResponse.json({ error: "Title and file are required." }, { status: 400 });
  // Only accept files that were uploaded to our own Blob store.
  if (!/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(u)) {
    return NextResponse.json({ error: "Invalid file URL." }, { status: 400 });
  }
  const count = await db.musicSample.count({ where: { artistId: r.artist.id } });
  if (count >= MAX_SAMPLES_PER_ARTIST) {
    return NextResponse.json({ error: `You can upload up to ${MAX_SAMPLES_PER_ARTIST} samples.` }, { status: 400 });
  }

  const sample = await db.musicSample.create({
    data: { artistId: r.artist.id, title: t, genre: clean(genre), url: u },
  });
  return NextResponse.json(sample, { status: 201 });
}

export async function DELETE(req: Request) {
  const r = await requireArtist();
  if ("error" in r) return r.error;
  const id = new URL(req.url).searchParams.get("id");
  const sample = id ? await db.musicSample.findFirst({ where: { id, artistId: r.artist.id } }) : null;
  if (!sample) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await db.musicSample.delete({ where: { id: sample.id } });
  del(sample.url).catch((err) => console.error("[samples DELETE] blob delete failed:", err));
  return NextResponse.json({ ok: true });
}
