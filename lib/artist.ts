import { auth } from "@/auth";
import { db } from "@/lib/db";
import { NextResponse } from "next/server";
import { activeVenueKey } from "@/lib/active-venue";

/** The signed-in musician's artist profile, or an error response to return. */
export async function requireArtist() {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  }
  const artist = await db.artist.findUnique({ where: { ownerId: session.user.id } });
  if (!artist) {
    return { error: NextResponse.json({ error: "No performer profile on this account." }, { status: 404 }) } as const;
  }
  return { session, artist } as const;
}

/** The signed-in venue owner's venue, or an error response to return. */
export async function requireVenue() {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  }
  const venue = await db.venue.findUnique({ where: { id: await activeVenueKey(session.user.id) } });
  if (!venue) {
    return { error: NextResponse.json({ error: "No venue on this account." }, { status: 404 }) } as const;
  }
  return { session, venue } as const;
}

/** Turn "" / undefined into null and trim strings. */
export function clean(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t : null;
}

export function toInt(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** An artist is visible to venues when it's active, its owner isn't suspended, and any claim was approved. */
export const visibleArtistWhere = {
  active: true,
  claimStatus: { in: ["NONE", "APPROVED"] },
  owner: { suspended: false },
};
