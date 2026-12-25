import { db } from "@/lib/db";
import { notify } from "@/lib/bookings";
import type { GigPost, Venue } from "@prisma/client";

export function gigDay(d: Date) {
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function gigBudget(min?: number | null, max?: number | null) {
  if (min == null && max == null) return null;
  if (min != null && max != null) return min === max ? `$${min}` : `$${min}–$${max}`;
  return min != null ? `from $${min}` : `up to $${max}`;
}

export function describeGig(g: Pick<GigPost, "title" | "date" | "startTime" | "budgetMin" | "budgetMax">, venue: Pick<Venue, "name" | "city">) {
  const budget = gigBudget(g.budgetMin, g.budgetMax);
  return `${g.title} at ${venue.name}, ${venue.city} on ${gigDay(g.date)}, ${g.startTime}${budget ? ` (${budget})` : ""}`;
}

/**
 * Tell musicians in the venue's state about a new gig. Only musicians whose styles
 * match (or who listed none, or when the gig wants any style); capped to keep it
 * from turning into spam.
 */
export async function notifyMusiciansOfGig(gig: GigPost, venue: Venue) {
  const artists = await db.artist.findMany({
    where: {
      active: true,
      claimStatus: { in: ["NONE", "APPROVED"] },
      owner: { suspended: false },
      state: { equals: venue.state, mode: "insensitive" },
      ...(gig.genres.length ? { OR: [{ genres: { hasSome: gig.genres } }, { genres: { isEmpty: true } }] } : {}),
    },
    include: { owner: { select: { email: true } } },
    take: 100,
  });
  for (const a of artists) {
    await notify(
      a.owner.email,
      `New gig near you: ${gig.title} at ${venue.name}`,
      [`${venue.name} posted a gig: ${describeGig(gig, venue)}.`, ...(gig.details ? [gig.details] : []), "Apply from Open gigs in your musician portal."],
      "/artist/gigs"
    );
  }
}
