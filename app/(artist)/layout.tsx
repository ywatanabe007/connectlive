import { auth, signOut } from "@/auth";
import { redirect } from "next/navigation";
import { ArtistSidebarNav } from "@/components/ArtistSidebarNav";
import { db } from "@/lib/db";
import { LogOut } from "lucide-react";
import { AccountStatusBanner, getAccountStatus } from "@/components/AccountStatusBanner";
import { ManagingBanner } from "@/components/ManageAs";

async function SignOutForm() {
  async function handleSignOut() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }
  return (
    <form action={handleSignOut}>
      <button
        type="submit"
        className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium w-full transition-all hover:bg-red-50 hover:text-red-600"
        style={{ color: "var(--muted)" }}
      >
        <LogOut className="w-4 h-4 flex-shrink-0" />
        Sign out
      </button>
    </form>
  );
}

export default async function ArtistLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  const role = (session?.user as { role?: string })?.role;

  if (!session) redirect("/login");
  if (role !== "MUSICIAN") redirect("/");
  const status = await getAccountStatus(session.user!.id!);
  // An admin using "Manage as" sees a banner with a way back to the admin view.
  const managedBy = (session.user as { managedBy?: string | null }).managedBy ?? null;
  const managedName = managedBy ? (await db.artist.findUnique({ where: { ownerId: session.user!.id! }, select: { name: true } }))?.name ?? null : null;
  const artist = await db.artist.findUnique({
    where: { ownerId: session.user!.id! },
    select: { claimStatus: true },
  });

  return (
    <div className="flex min-h-screen" style={{ background: "var(--bg)" }}>
      {/* ── Sidebar ── */}
      <aside
        className="w-64 border-r flex-shrink-0 flex flex-col sticky top-0 h-screen"
        style={{ background: "var(--card)", borderColor: "var(--border)" }}
      >
        {/* Logo */}
        <div className="p-5 border-b flex-shrink-0" style={{ borderColor: "var(--border)" }}>
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="ConnectLive" className="w-8 h-8 object-contain flex-shrink-0" />
            <div>
              <p className="font-bold text-sm leading-tight" style={{ color: "var(--fg)" }}>
                ConnectLive
              </p>
              <p className="text-xs" style={{ color: "var(--muted)" }}>Performer Portal</p>
            </div>
          </div>
        </div>

        {/* Nav — client component for active-state */}
        <ArtistSidebarNav />

        {/* Sign out */}
        <div className="p-4 flex-shrink-0 border-t" style={{ borderColor: "var(--border)" }}>
          <SignOutForm />
        </div>
      </aside>

      {/* ── Main content ── */}
      <main className="flex-1 min-w-0 overflow-auto">
        {managedBy && <ManagingBanner managedBy={managedBy} accountEmail={session.user!.email ?? ""} accountName={managedName} />}
        <AccountStatusBanner {...status} />
        {artist?.claimStatus === "PENDING" && !status.suspended && (
          <div className="mx-8 mt-6 px-4 py-3 rounded-xl border border-purple-200 bg-purple-50 text-purple-800 text-sm">
            We&apos;re reviewing your claim to this artist listing. Venues will see your profile once it&apos;s approved.
            You can keep setting it up in the meantime.
          </div>
        )}
        {artist?.claimStatus === "REJECTED" && !status.suspended && (
          <div className="mx-8 mt-6 px-4 py-3 rounded-xl border border-red-200 bg-red-50 text-red-700 text-sm">
            Your claim to this artist listing wasn&apos;t approved. Contact support@connectlive.app if you think this is a mistake.
          </div>
        )}
        {!status.suspended && children}
      </main>
    </div>
  );
}
