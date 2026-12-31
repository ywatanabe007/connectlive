import { auth } from "@/auth";
import { NextResponse } from "next/server";

type SessionUser = { role?: string; isAdmin?: boolean };

/** Where each kind of account lands after signing in. */
function homeFor(user: SessionUser | undefined): string {
  if (user?.role === "VENUE_OWNER") return "/dashboard";
  if (user?.role === "MUSICIAN") return "/artist/dashboard";
  if (user?.role === "ADMIN" || user?.isAdmin) return "/admin";
  return "/onboarding";
}

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const session = req.auth;
  const publicRoutes = ["/login", "/signup"];

  if (publicRoutes.includes(pathname)) return NextResponse.next();

  if (pathname === "/") {
    if (!session) return NextResponse.redirect(new URL("/login", req.url));
    return NextResponse.redirect(new URL(homeFor(session.user as SessionUser), req.url));
  }

  if (!session) {
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const user = session.user as SessionUser;
  const role = user?.role;

  if (pathname === "/onboarding") {
    // Onboarding is only for new venue accounts that haven't set up a venue yet.
    // Venue owners may come back to add another venue (/onboarding?add=1).
    if (role === "VENUE_OWNER" && req.nextUrl.searchParams.get("add") === "1") return NextResponse.next();
    if (role === "VENUE_OWNER" || role === "MUSICIAN" || role === "ADMIN") {
      return NextResponse.redirect(new URL(homeFor(user), req.url));
    }
    return NextResponse.next();
  }

  // Venue and musician routes only require authentication here — role checks
  // happen in their layouts, which read the role fresh from the database.

  if (pathname.startsWith("/admin") && role !== "ADMIN" && !user?.isAdmin) {
    // Signed in but not an admin: send them home rather than to /login,
    // which looked like a failed sign-in.
    return NextResponse.redirect(new URL("/", req.url));
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/",
    "/dashboard/:path*",
    "/incentives/:path*",
    "/events/:path*",
    "/settings/:path*",
    "/musicians/:path*",
    "/gigs/:path*",
    "/bookings/:path*",
    "/artist/:path*",
    "/admin/:path*",
    "/onboarding",
    "/login",
    "/signup",
  ],
};
