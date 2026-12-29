import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { AdminArtistActions } from "./AdminArtistActions";
import { ManageAsButton } from "@/components/ManageAs";
import { AdminAddAccount, AdminRemoveButton } from "@/components/AdminAddAccount";

export const dynamic = "force-dynamic";

const CLAIM_LABEL: Record<string, string> = {
  NONE: "New profile",
  PENDING: "Claim pending",
  APPROVED: "Claim approved",
  REJECTED: "Claim rejected",
};

export default async function AdminArtistsPage() {
  await requireAdmin();
  const artists = await db.artist.findMany({
    include: {
      owner: { select: { email: true, suspended: true, cancellationStrikes: true } },
      _count: { select: { samples: true, bookings: true } },
    },
    orderBy: [{ claimStatus: "desc" }, { createdAt: "desc" }],
  });
  const pending = artists.filter((a) => a.claimStatus === "PENDING").length;

  return (
    <div className="p-8">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold" style={{ color: "var(--fg)" }}>Performers</h1>
      </div>
      <p className="mt-1 mb-6 text-sm" style={{ color: "var(--muted)" }}>
        {artists.length} performer profiles · {pending} claim{pending === 1 ? "" : "s"} waiting for review. A claimed listing stays hidden from venues until you approve it. Use <strong>Manage</strong> to edit a profile, samples, calendar or bookings on the performer&apos;s behalf.
      </p>
      <div className="mb-6"><AdminAddAccount kind="performer" /></div>
      <div className="rounded-2xl border overflow-x-auto" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs" style={{ color: "var(--muted)" }}>
              <th className="p-3">Artist</th><th className="p-3">Owner</th><th className="p-3">Listing</th>
              <th className="p-3">Samples</th><th className="p-3">Bookings</th><th className="p-3">Account</th><th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {artists.map((a) => (
              <tr key={a.id} className="border-t" style={{ borderColor: "var(--border)" }}>
                <td className="p-3" style={{ color: "var(--fg)" }}>
                  <span className="font-medium">{a.name}</span>
                  <span className="block text-xs" style={{ color: "var(--muted)" }}>{[a.city, a.genres.slice(0, 2).join(", ")].filter(Boolean).join(" · ")}</span>
                </td>
                <td className="p-3 text-xs" style={{ color: "var(--muted)" }}>{a.owner.email}</td>
                <td className="p-3 text-xs" style={{ color: "var(--fg)" }}>
                  {CLAIM_LABEL[a.claimStatus] ?? a.claimStatus}
                  {a.sourceArtistId && <span className="block" style={{ color: "var(--muted)" }}>app listing #{a.sourceArtistId}</span>}
                </td>
                <td className="p-3" style={{ color: "var(--fg)" }}>{a._count.samples}</td>
                <td className="p-3" style={{ color: "var(--fg)" }}>{a._count.bookings}</td>
                <td className="p-3 text-xs">
                  {a.owner.suspended ? <span className="text-red-600">Suspended</span>
                    : a.owner.cancellationStrikes > 0 ? <span className="text-amber-700">{a.owner.cancellationStrikes} strike</span>
                    : !a.active ? <span style={{ color: "var(--muted)" }}>Hidden</span>
                    : <span className="text-emerald-700">Active</span>}
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-2 justify-end flex-wrap">
                    <AdminArtistActions id={a.id} claimStatus={a.claimStatus} active={a.active} />
                    <ManageAsButton userId={a.ownerId} />
                    <AdminRemoveButton url={`/api/admin/users/${a.ownerId}`} what={`${a.name} and their account`} warning="Their samples, calendar and bookings are deleted, booked shows are taken off venues' events, and any gig they were booked for reopens. " />
                  </div>
                </td>
              </tr>
            ))}
            {artists.length === 0 && (
              <tr><td colSpan={7} className="p-6 text-center text-sm" style={{ color: "var(--muted)" }}>No performers yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
