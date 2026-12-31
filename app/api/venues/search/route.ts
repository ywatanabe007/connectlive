import { NextResponse } from "next/server";
import { searchClaimableVenues } from "@/lib/mysql-sync";
import { findClaimedByName, venueKey } from "@/lib/claimed-venues";

// Public endpoint — no auth required (read-only search of venue names/addresses)
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const name = searchParams.get("name")?.trim();
  const city = searchParams.get("city")?.trim();

  if (!name || name.length < 2) {
    return NextResponse.json({ error: "Name must be at least 2 characters." }, { status: 400 });
  }

  try {
    // Venues that already have a portal account are shown as "Already claimed".
    const [unclaimed, claimed] = await Promise.all([
      searchClaimableVenues(name, city).catch((e) => { console.error("[venues/search] mysql:", e); return []; }),
      findClaimedByName(name, city).catch((e) => { console.error("[venues/search] portal:", e); return []; }),
    ]);
    // A listing for a venue that someone already set up by hand is not claimable again.
    const taken = new Set(claimed.map((c) => venueKey(c.name, c.city)));
    const open = unclaimed.filter((v) => !taken.has(venueKey(v.name, v.city))).map((v) => ({ ...v, claimed: false as const }));
    return NextResponse.json([...open, ...claimed]);
  } catch (err) {
    console.error("[venues/search] Error:", err);
    return NextResponse.json({ error: "Search failed." }, { status: 500 });
  }
}
