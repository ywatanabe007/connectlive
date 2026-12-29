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
 * Tell every musician on the portal in the venue's state about a new gig, whatever
 * styles they play (the email says which styles the venue wants).
 */
export async function notifyMusiciansOfGig(gig: GigPost, venue: Venue) {
  const artists = await db.artist.findMany({
    where: {
      active: true,
      claimStatus: { in: ["NONE", "APPROVED"] },
      owner: { suspended: false },
      state: { equals: venue.state, mode: "insensitive" },
    },
    include: { owner: { select: { email: true } } },
    take: 500,
  });
  for (const a of artists) {
    await notify(
      a.owner.email,
      `New gig near you: ${gig.title} at ${venue.name}`,
      [
        `${venue.name} posted a gig: ${describeGig(gig, venue)}.`,
        `Styles wanted: ${gig.genres.length ? gig.genres.join(", ") : "any"}.`,
        ...(gig.details ? [gig.details] : []),
        "Apply from Open gigs in your performer portal.",
      ],
      "/artist/gigs"
    );
  }
}


/**
 * A gig's booking is confirmed (picked straight from the applicants, or agreed
 * after a counter offer): mark the gig filled, the performer's application
 * accepted, and tell the other applicants.
 */
export async function fillGigWithBooking(gigPostId: string, bookingId: string, artistId: string) {
  const post = await db.gigPost.findUnique({ where: { id: gigPostId }, include: { venue: true } });
  if (!post) return;
  await db.gigPost.update({ where: { id: gigPostId }, data: { status: "FILLED", bookingId } });
  await db.gigApplication.updateMany({ where: { gigPostId, artistId }, data: { status: "ACCEPTED" } });
  const others = await db.gigApplication.findMany({
    where: { gigPostId, status: { in: ["PENDING", "NEGOTIATING"] }, NOT: { artistId } },
    include: { artist: { include: { owner: true } } },
  });
  await db.gigApplication.updateMany({ where: { gigPostId, status: { in: ["PENDING", "NEGOTIATING"] }, NOT: { artistId } }, data: { status: "DECLINED" } });
  // Any other counter-offer negotiations for this gig end too
  await db.booking.updateMany({ where: { gigPostId, status: { in: ["PENDING", "COUNTERED"] }, NOT: { id: bookingId } }, data: { status: "DECLINED" } });
  const what = describeGig(post, post.venue);
  for (const o of others) {
    await notify(o.artist.owner.email, `Update on your application: ${post.title}`, [`${post.venue.name} has filled ${what}. Keep an eye on Open gigs for more.`], "/artist/gigs");
  }
}
