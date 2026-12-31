import { db } from "@/lib/db";

/**
 * A venue owner can have several venues. The portal works on one at a time: the one
 * they used last (User.activeVenueId), or their first venue if that isn't set or
 * no longer belongs to them.
 */
export async function activeVenueIdFor(userId: string): Promise<string | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { activeVenueId: true } });
  if (user?.activeVenueId) {
    const owned = await db.venue.findFirst({ where: { id: user.activeVenueId, ownerId: userId }, select: { id: true } });
    if (owned) return owned.id;
  }
  const first = await db.venue.findFirst({ where: { ownerId: userId }, orderBy: { createdAt: "asc" }, select: { id: true } });
  return first?.id ?? null;
}

/** For `db.venue.findUnique({ where: { id: await activeVenueKey(userId) } })`: never matches when there is no venue. */
export async function activeVenueKey(userId: string): Promise<string> {
  return (await activeVenueIdFor(userId)) ?? "__no_venue__";
}

/** All venues a user owns, for the switcher. */
export function venuesOf(userId: string) {
  return db.venue.findMany({
    where: { ownerId: userId },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, address: true, city: true, state: true, imageUrl: true },
  });
}

/** Make a venue the one the portal shows. Returns false if the user doesn't own it. */
export async function setActiveVenue(userId: string, venueId: string): Promise<boolean> {
  const owned = await db.venue.findFirst({ where: { id: venueId, ownerId: userId }, select: { id: true } });
  if (!owned) return false;
  await db.user.update({ where: { id: userId }, data: { activeVenueId: venueId } });
  return true;
}
