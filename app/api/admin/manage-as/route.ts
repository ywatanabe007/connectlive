import { NextResponse } from "next/server";
import { auth, unstable_update } from "@/auth";
import { db } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { setActiveVenue } from "@/lib/active-venue";

/**
 * "Manage as": an admin starts acting for a venue owner or performer, so they
 * can use that account's own portal pages on its behalf. The session keeps the
 * admin's identity and re-checks admin rights on every request (see auth.ts).
 */
export async function POST(req: Request) {
  const session = await auth();
  const user = session?.user as { email?: string | null; role?: string; isAdmin?: boolean; managedBy?: string | null } | undefined;
  if (!session?.user || user?.managedBy || !isAdmin(user)) {
    return NextResponse.json({ error: "Only admins can do this. If you're already managing an account, exit it first." }, { status: 403 });
  }

  const { userId, venueId } = await req.json().catch(() => ({}));
  const target = typeof userId === "string"
    ? await db.user.findUnique({ where: { id: userId }, select: { id: true, email: true, role: true } })
    : null;
  if (!target) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  if (target.role !== "VENUE_OWNER" && target.role !== "MUSICIAN") {
    return NextResponse.json({ error: "Only venue and performer accounts can be managed." }, { status: 400 });
  }

  console.log(`[manage-as] ${user?.email} started managing ${target.email} (${target.role})`);
  // Opened from a specific venue: show that one (an owner can have several).
  if (typeof venueId === "string") await setActiveVenue(target.id, venueId);
  await unstable_update({ manageAs: target.id } as never);
  return NextResponse.json({ redirect: target.role === "MUSICIAN" ? "/artist/dashboard" : "/dashboard" });
}

/** Stop managing and go back to the admin's own view. */
export async function DELETE() {
  const session = await auth();
  const managedBy = (session?.user as { managedBy?: string | null } | undefined)?.managedBy;
  if (managedBy) console.log(`[manage-as] ${managedBy} stopped managing ${session?.user?.email}`);
  await unstable_update({ manageAs: null } as never);
  return NextResponse.json({ redirect: "/admin" });
}
