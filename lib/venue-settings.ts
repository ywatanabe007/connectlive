import { db } from "@/lib/db";
import { geocodeAddress } from "@/lib/geo";
import { syncVenueToMySQL } from "@/lib/mysql-sync";
import type { Venue } from "@prisma/client";

/**
 * Apply a venue settings update, used by both the owner's Settings page and an
 * admin editing on the owner's behalf: re-geocodes on address changes and syncs
 * the venue (with its incentives) to the app's database.
 */
export async function updateVenueSettings(venue: Venue, body: Record<string, unknown>) {
  const { ownerId: _o, id: _i, createdAt: _c, updatedAt: _u, ...updateData } = body as Record<string, any>;

  // Keep type in sync with businessType
  if (updateData.businessType) {
    updateData.type = updateData.businessType;
  }

  const addressFields = ["address", "city", "state", "zip"];
  const addressChanged = addressFields.some((f) => updateData[f] !== undefined);

  if (addressChanged) {
    const { lat, lng } = await geocodeAddress(
      updateData.address ?? venue.address,
      updateData.city ?? venue.city,
      updateData.state ?? venue.state,
      updateData.zip ?? venue.zip
    );
    updateData.lat = lat;
    updateData.lng = lng;
  }

  const updated = await db.venue.update({ where: { id: venue.id }, data: updateData });

  // Fetch incentives so the sync includes the latest set
  const incentives = await db.incentive.findMany({ where: { venueId: venue.id } });
  try {
    await syncVenueToMySQL({ ...updated, businessHours: updated.businessHours as any, incentives: incentives as any });
  } catch (err) {
    console.error("[mysql-sync] venue settings sync failed:", err);
  }
  return updated;
}
