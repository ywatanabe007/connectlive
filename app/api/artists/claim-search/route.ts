import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { searchScrapedMusicians } from "@/lib/scraped-musicians";

/**
 * At musician signup: search the musicians the scraping engine found
 * (sources local_music, osm_music, overture_music) so the musician can claim
 * their listing. Listings already claimed in the portal are hidden.
 */
export async function GET(req: Request) {
  const name = (new URL(req.url).searchParams.get("name") ?? "").trim();
  if (name.length < 2) return NextResponse.json([]);

  try {
    const taken = await db.artist.findMany({
      where: { sourceArtistId: { not: null }, claimStatus: { in: ["PENDING", "APPROVED"] } },
      select: { sourceArtistId: true },
    });
    const { musicians } = await searchScrapedMusicians({
      q: name,
      limit: 10,
      excludeIds: taken.map((t) => t.sourceArtistId!).filter(Boolean),
    });
    return NextResponse.json(
      musicians.map((m) => ({ sourceArtistId: m.sourceArtistId, name: m.name, city: m.city, genre: m.category }))
    );
  } catch (err) {
    console.error("[artists/claim-search]", err);
    return NextResponse.json({ error: "Search failed." }, { status: 500 });
  }
}
