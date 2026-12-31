import { db } from "@/lib/db";

/** A venue that already has a Partner Portal account. Only public details — never the owner. */
export type ClaimedVenue = {
  claimed: true;
  venueId: string;
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  imageUrl: string | null;
};

const norm = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const venueKey = (name: string, city: string) => `${norm(name)}|${norm(city)}`;

function toClaimed(v: { id: string; name: string; address: string; city: string; state: string; zip: string; imageUrl: string | null }): ClaimedVenue {
  return { claimed: true, venueId: v.id, name: v.name, address: v.address, city: v.city, state: v.state, zip: v.zip, imageUrl: v.imageUrl };
}

const select = { id: true, name: true, address: true, city: true, state: true, zip: true, imageUrl: true } as const;

/** Portal venues whose name (and city, if given) match the search. */
export async function findClaimedByName(name: string, city?: string): Promise<ClaimedVenue[]> {
  const rows = await db.venue.findMany({
    where: {
      name: { contains: name.trim(), mode: "insensitive" },
      ...(city?.trim() ? { city: { contains: city.trim(), mode: "insensitive" } } : {}),
    },
    select,
    take: 5,
  });
  return rows.map(toClaimed);
}

/** Portal venues at the same street address (first two words, e.g. "123 Main"), city and state. */
export async function findClaimedByAddress(address: string, city: string, state: string): Promise<ClaimedVenue[]> {
  const prefix = address.trim().split(/\s+/).slice(0, 2).join(" ");
  if (prefix.length < 3) return [];
  const rows = await db.venue.findMany({
    where: {
      address: { contains: prefix, mode: "insensitive" },
      city: { contains: city.trim(), mode: "insensitive" },
      state: { equals: state.trim(), mode: "insensitive" },
    },
    select,
    take: 3,
  });
  return rows.map(toClaimed);
}
