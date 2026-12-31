import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { ManageAsButton } from "@/components/ManageAs";
import { AdminRemoveButton } from "@/components/AdminAddAccount";

export const dynamic = "force-dynamic";

function day(d: Date) {
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** Every posted gig, so the team can step in and fill open ones by hand early on. */
export default async function AdminGigsPage() {
  await requireAdmin();
  const today = new Date(new Date().toISOString().slice(0, 10));
  const posts = await db.gigPost.findMany({
    include: {
      venue: { select: { name: true, city: true, state: true, ownerId: true, owner: { select: { email: true } } } },
      applications: { where: { status: { in: ["PENDING", "NEGOTIATING", "ACCEPTED"] } }, include: { artist: { select: { name: true } } } },
    },
    orderBy: [{ date: "asc" }],
    take: 300,
  });
  const open = posts.filter((p) => p.status === "OPEN" && p.date >= today);
  const needHelp = open.filter((p) => p.applications.length === 0);

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold" style={{ color: "var(--fg)" }}>Gigs</h1>
      <p className="mt-1 mb-6 text-sm" style={{ color: "var(--muted)" }}>
        {open.length} open gig{open.length === 1 ? "" : "s"} · {needHelp.length} with no applicants yet. Those are the ones to fill by inviting performers. To post or edit a gig for a venue, click Manage.
      </p>
      <div className="rounded-2xl border overflow-x-auto" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs" style={{ color: "var(--muted)" }}>
              <th className="p-3">Date</th><th className="p-3">Gig</th><th className="p-3">Venue</th>
              <th className="p-3">Styles · budget</th><th className="p-3">Applicants</th><th className="p-3">Status</th><th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {posts.map((p) => {
              const booked = p.applications.find((a) => a.status === "ACCEPTED");
              const pending = p.applications.filter((a) => a.status === "PENDING" || a.status === "NEGOTIATING");
              const past = p.date < today;
              const status = p.status === "FILLED" ? "Booked" : p.status === "CANCELLED" ? "Cancelled" : past ? "Expired" : pending.length ? "Open" : "Needs performers";
              const cls = status === "Booked" ? "text-emerald-700" : status === "Needs performers" ? "text-amber-700 font-semibold" : status === "Open" ? "text-purple-700" : "";
              return (
                <tr key={p.id} className="border-t align-top" style={{ borderColor: "var(--border)" }}>
                  <td className="p-3 whitespace-nowrap" style={{ color: "var(--fg)" }}>{day(p.date)}<span className="block text-xs" style={{ color: "var(--muted)" }}>{p.startTime}{p.endTime ? `–${p.endTime}` : ""}</span></td>
                  <td className="p-3" style={{ color: "var(--fg)" }}>{p.title}{p.details && <span className="block text-xs line-clamp-2" style={{ color: "var(--muted)" }}>{p.details}</span>}</td>
                  <td className="p-3" style={{ color: "var(--fg)" }}>{p.venue.name}<span className="block text-xs" style={{ color: "var(--muted)" }}>{p.venue.city}, {p.venue.state} · {p.venue.owner.email}</span></td>
                  <td className="p-3 text-xs" style={{ color: "var(--fg)" }}>
                    {p.genres.length ? p.genres.join(", ") : "Any style"}
                    <span className="block" style={{ color: "var(--muted)" }}>
                      {p.budgetMin != null || p.budgetMax != null ? `$${p.budgetMin ?? "?"}–$${p.budgetMax ?? "?"}` : "No budget given"}
                    </span>
                  </td>
                  <td className="p-3 text-xs" style={{ color: "var(--fg)" }}>{booked ? booked.artist.name : pending.length ? pending.map((a) => a.artist.name).join(", ") : "None"}</td>
                  <td className={`p-3 text-xs ${cls}`} style={cls ? undefined : { color: "var(--muted)" }}>{status}</td>
                  <td className="p-3">
                    <div className="flex items-center gap-2 justify-end">
                      <ManageAsButton userId={p.venue.ownerId} venueId={p.venueId} label="Manage" />
                      <AdminRemoveButton url={`/api/admin/gig-posts/${p.id}`} what={`the gig "${p.title}"`} warning="Its applications are deleted too. " />
                    </div>
                  </td>
                </tr>
              );
            })}
            {posts.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-sm" style={{ color: "var(--muted)" }}>No gigs posted yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
