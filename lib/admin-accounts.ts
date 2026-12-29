import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { db } from "@/lib/db";

/**
 * Create an account for a venue owner or performer that an admin is setting up.
 * The account gets an unguessable random password: the owner takes over later
 * by using "Forgot password" with this email. No email is sent now.
 */
export async function createAdminHeldUser(email: string, role: "VENUE_OWNER" | "MUSICIAN", name?: string | null) {
  const clean = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return { error: "Enter a valid email for the owner." } as const;
  const existing = await db.user.findUnique({ where: { email: clean } });
  if (existing) return { error: `An account already exists for ${clean}.` } as const;
  const passwordHash = await bcrypt.hash(randomBytes(24).toString("hex"), 10);
  const user = await db.user.create({ data: { email: clean, passwordHash, role, name: name?.trim() || null } });
  return { user } as const;
}
