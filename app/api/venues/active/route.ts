import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { setActiveVenue } from "@/lib/active-venue";

/** Switch which of the user's venues the portal shows. */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { venueId } = await req.json().catch(() => ({}));
  if (typeof venueId !== "string" || !(await setActiveVenue(session.user.id, venueId))) {
    return NextResponse.json({ error: "Venue not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
