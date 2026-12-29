import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { PERFORMER_STYLE_GROUPS } from "@/lib/constants";
import { requireVenue, visibleArtistWhere } from "@/lib/artist";
import type { Prisma } from "@prisma/client";

/**
 * Venues browse musicians. Filters: q (name), genre, city, date (YYYY-MM-DD:
 * only musicians who marked that date open and have no show that day), maxFee.
 */
export async function GET(req: Request) {
  const r = await requireVenue();
  if ("error" in r) return r.error;

  const p = new URL(req.url).searchParams;
  const q = p.get("q")?.trim();
  const genre = p.get("genre")?.trim();
  const type = p.get("type")?.trim();
  const city = p.get("city")?.trim();
  const date = p.get("date")?.trim();
  const maxFee = p.get("maxFee") ? Number(p.get("maxFee")) : null;

  const where: Prisma.ArtistWhereInput = { ...visibleArtistWhere };
  const and: Prisma.ArtistWhereInput[] = [];
  if (q) and.push({ name: { contains: q, mode: "insensitive" } });
  if (genre) and.push({ genres: { has: genre } });
  // A kind of act with no specific style: any of that kind's styles
  else if (type) {
    const styles = PERFORMER_STYLE_GROUPS.find((g) => g.group === type)?.styles;
    if (styles) and.push({ genres: { hasSome: [...styles] } });
  }
  if (city) and.push({ city: { contains: city, mode: "insensitive" } });
  if (maxFee != null && Number.isFinite(maxFee)) and.push({ OR: [{ feeMin: null }, { feeMin: { lte: maxFee } }] });
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const d = new Date(date);
    const next = new Date(d.getTime() + 864e5);
    and.push({ availability: { some: { date: d, status: "OPEN" } } });
    and.push({ gigs: { none: { date: { gte: d, lt: next }, status: "UPCOMING" } } });
  }
  if (and.length) where.AND = and;

  const artists = await db.artist.findMany({
    where,
    include: {
      samples: { orderBy: { createdAt: "asc" }, take: 3 },
      // This venue's open requests and upcoming confirmed bookings with each musician,
      // so the page can show their status on the button.
      bookings: {
        where: {
          venueId: r.venue.id,
          OR: [
            { status: { in: ["PENDING", "COUNTERED"] } },
            { status: "CONFIRMED", date: { gte: new Date(new Date().toISOString().slice(0, 10)) } },
          ],
        },
        select: { id: true, status: true, date: true },
        orderBy: { date: "asc" },
        take: 5,
      },
    },
    orderBy: [{ updatedAt: "desc" }],
    take: 60,
  });
  return NextResponse.json(artists);
}
