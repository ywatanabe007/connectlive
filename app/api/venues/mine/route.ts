import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { geocodeAddress } from "@/lib/geo";
import { syncVenueToMySQL } from "@/lib/mysql-sync";
import { updateVenueSettings } from "@/lib/venue-settings";
import { activeVenueKey } from "@/lib/active-venue";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const venue = await db.venue.findUnique({ where: { id: await activeVenueKey(session.user.id) } });
  if (!venue) {
    return NextResponse.json({ error: "Venue not found" }, { status: 404 });
  }

  return NextResponse.json(venue);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // One login can hold several venues, but not a performer profile and a venue.
  const me = await db.user.findUnique({ where: { id: session.user.id }, select: { role: true } });
  if (me?.role === "MUSICIAN") {
    return NextResponse.json({ error: "Performer accounts can't add a venue. Sign up for a separate venue account." }, { status: 409 });
  }

  try {
    const {
      name, type, businessType, experienceCategory,
      address, city, state, zip,
      phone, website, imageUrl, description,
      groupFriendly, timeZone, businessHours,
    } = await req.json();

    if (!name || !address || !city || !state || !zip) {
      return NextResponse.json({ error: "Missing required fields." }, { status: 400 });
    }

    const { lat, lng } = await geocodeAddress(address, city, state, zip);

    const venue = await db.venue.create({
      data: {
        ownerId: session.user.id,
        name: name.trim(),
        type: businessType || type || "",
        businessType: businessType || type || null,
        experienceCategory: experienceCategory || null,
        address: address.trim(),
        city: city.trim(),
        state: state.trim().toUpperCase(),
        zip: zip.trim(),
        phone: phone?.trim() || null,
        website: website?.trim() || null,
        imageUrl: imageUrl?.trim() || null,
        description: description?.trim() || null,
        groupFriendly: groupFriendly ?? false,
        timeZone: timeZone || null,
        businessHours: businessHours || null,
        lat,
        lng,
      },
    });

    await db.user.update({
      where: { id: session.user.id },
      data: { role: "VENUE_OWNER", activeVenueId: venue.id },
    });

    // Sync to mobile app MySQL. Awaited so Vercel doesn't stop the function before
    // the write finishes; the .catch means a sync failure still doesn't fail the request.
    await syncVenueToMySQL({ ...venue, businessHours: venue.businessHours as any }).catch((err) =>
      console.error("[mysql-sync] venue POST sync failed:", err)
    );

    return NextResponse.json(venue, { status: 201 });
  } catch (err) {
    console.error("[venues/mine POST] Error:", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const venue = await db.venue.findUnique({ where: { id: await activeVenueKey(session.user.id) } });
  if (!venue) {
    return NextResponse.json({ error: "Venue not found" }, { status: 404 });
  }

  try {
    const updated = await updateVenueSettings(venue, await req.json());
    return NextResponse.json(updated);
  } catch (err) {
    console.error("[venues/mine PATCH] Error:", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
