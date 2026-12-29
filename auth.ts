import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  secret: process.env.AUTH_SECRET,
  providers: [
    Credentials({
      credentials: {
        email: { type: "email" },
        password: { type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;
        const user = await db.user.findUnique({
          where: { email: (credentials.email as string).toLowerCase().trim() },
        });
        if (!user?.passwordHash) return null;
        const valid = await bcrypt.compare(
          credentials.password as string,
          user.passwordHash
        );
        if (!valid) return null;
        return { id: user.id, email: user.email, name: user.name ?? "", role: user.role };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        // Initial sign-in: persist the user id into the token
        token.id = user.id ?? "";
      }
      // "Manage as": an admin acting for a venue or performer. Set or cleared
      // through unstable_update({ manageAs }) by /api/admin/manage-as.
      if (trigger === "update" && session && typeof session === "object" && "manageAs" in session) {
        token.manageAs = (session as { manageAs?: string | null }).manageAs || null;
      }
      // Always re-fetch role from DB so any role change (e.g. venue claim)
      // is reflected on the very next request — no manual session refresh needed.
      if (token.id) {
        const dbUser = await db.user.findUnique({
          where: { id: token.id as string },
          select: { role: true, isAdmin: true, suspended: true, email: true },
        });
        if (dbUser) {
          const realIsAdmin = dbUser.isAdmin || dbUser.role === "ADMIN";
          token.role = dbUser.role;
          token.isAdmin = realIsAdmin;
          token.suspended = dbUser.suspended;
          token.actingId = null;
          token.actingEmail = null;
          token.managedBy = null;

          // Only a real admin can act as someone else; checked on every request.
          if (token.manageAs && realIsAdmin) {
            const target = await db.user.findUnique({
              where: { id: token.manageAs as string },
              select: { id: true, email: true, role: true, suspended: true },
            });
            if (target && target.id !== token.id) {
              token.actingId = target.id;
              token.actingEmail = target.email;
              token.managedBy = dbUser.email;
              token.role = target.role;
              token.isAdmin = false; // the owner's view, not the admin's
              token.suspended = target.suspended;
            } else {
              token.manageAs = null;
            }
          } else if (token.manageAs) {
            token.manageAs = null;
          }
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.actingId as string) || (token.id as string);
        if (token.actingEmail) session.user.email = token.actingEmail as string;
        const u = session.user as { role?: string; isAdmin?: boolean; suspended?: boolean; managedBy?: string | null };
        u.role = token.role as string;
        u.isAdmin = Boolean(token.isAdmin);
        u.suspended = Boolean(token.suspended);
        u.managedBy = (token.managedBy as string) || null;
      }
      return session;
    },
  },
  pages: { signIn: "/login" },
  session: { strategy: "jwt" },
});
