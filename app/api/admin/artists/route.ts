import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { createAdminHeldUser } from "@/lib/admin-accounts";

/** Admin adds a performer (and their account) on the performer's behalf. */
export async function POST(req: Request) {
  await requireAdmin();
  const { email, name, city, state } = await req.json().catch(() => ({}));
  if (!name?.trim()) return NextResponse.json({ error: "Enter the performer's name." }, { status: 400 });

  const created = await createAdminHeldUser(String(email ?? ""), "MUSICIAN", name);
  if ("error" in created) return NextResponse.json({ error: created.error }, { status: 400 });

  const artist = await db.artist.create({
    data: {
      ownerId: created.user.id,
      name: name.trim(),
      city: city?.trim() || null,
      state: state?.trim().toUpperCase() || null,
      genres: [],
    },
  });
  return NextResponse.json({ artistId: artist.id, ownerId: created.user.id }, { status: 201 });
}
