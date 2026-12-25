import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireVenue } from "@/lib/artist";
import { searchScrapedMusicians, ArtistColumnMissing } from "@/lib/scraped-musicians";

/**
 * Musicians the scraping engine found (sources local_music, osm_music,
 * overture_music) who haven't joined the portal yet. Venues can see them but
 * can't book them until they sign up and claim their listing.
 */
export async function GET(req: Request) {
  const r = await requireVenue();
  if ("error" in r) return r.error;

  const p = new URL(req.url).searchParams;
  const page = Math.max(1, Number(p.get("page") ?? 1) || 1);
  const limit = 24;

  try {
    // Hide listings already claimed by a musician on the portal (they show in the bookable list instead).
    const claimed = await db.artist.findMany({
      where: { sourceArtistId: { not: null }, claimStatus: { in: ["PENDING", "APPROVED"] } },
      select: { sourceArtistId: true },
    });
    const result = await searchScrapedMusicians({
      q: p.get("q")?.trim() || undefined,
      city: p.get("city")?.trim() || undefined,
      limit,
      offset: (page - 1) * limit,
      excludeIds: claimed.map((c) => c.sourceArtistId!).filter(Boolean),
    });
    return NextResponse.json({ ...result, page, pageSize: limit });
  } catch (err) {
    console.error("[musicians/listed]", err);
    const detail = err instanceof ArtistColumnMissing ? ` ${err.message}` : err instanceof Error ? ` (${err.message})` : "";
    return NextResponse.json({ error: `Couldn't load musicians from the ConnectLive database.${detail}`, total: 0, musicians: [] }, { status: 500 });
  }
}
