import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { geocodeAddress } from "@/lib/geo";
import { syncVenueToMySQL } from "@/lib/mysql-sync";
import { createAdminHeldUser } from "@/lib/admin-accounts";

/** Admin adds a venue (and its owner's account) on the owner's behalf. */
export async function POST(req: Request) {
  await requireAdmin();
  const { email, name, businessType, address, city, state, zip } = await req.json().catch(() => ({}));
  if (!name?.trim() || !address?.trim() || !city?.trim() || !state?.trim() || !zip?.trim()) {
    return NextResponse.json({ error: "Name and full address are required." }, { status: 400 });
  }

  const created = await createAdminHeldUser(String(email ?? ""), "VENUE_OWNER");
  if ("error" in created) return NextResponse.json({ error: created.error }, { status: 400 });

  try {
    const { lat, lng } = await geocodeAddress(address, city, state, zip);
    const venue = await db.venue.create({
      data: {
        ownerId: created.user.id,
        name: name.trim(),
        type: businessType || "",
        businessType: businessType || null,
        address: address.trim(),
        city: city.trim(),
        state: state.trim().toUpperCase(),
        zip: zip.trim(),
        lat,
        lng,
      },
    });
    await syncVenueToMySQL({ ...venue, businessHours: venue.businessHours as any }).catch((err) =>
      console.error("[mysql-sync] admin venue create sync failed:", err)
    );
    return NextResponse.json({ venueId: venue.id, ownerId: created.user.id }, { status: 201 });
  } catch (err) {
    // Don't leave an orphaned account behind if the venue couldn't be created
    await db.user.delete({ where: { id: created.user.id } }).catch(() => {});
    console.error("[admin/venues POST] Error:", err);
    return NextResponse.json({ error: "Couldn't create the venue. Check the address and try again." }, { status: 500 });
  }
}
