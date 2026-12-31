"use client";

import { useState } from "react";
import { UserCog, LogOut } from "lucide-react";

/** Admin button: open a venue's or performer's portal to work on their behalf. */
export function ManageAsButton({ userId, venueId, label = "Manage", className }: { userId: string; venueId?: string; label?: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    const res = await fetch("/api/admin/manage-as", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, venueId }) });
    const d = await res.json().catch(() => ({}));
    if (res.ok && d.redirect) window.location.href = d.redirect;
    else { alert(d.error || "Couldn't open that account."); setBusy(false); }
  }
  return (
    <button onClick={go} disabled={busy} title="Open their portal and make changes on their behalf"
      className={className ?? "inline-flex items-center gap-1.5 whitespace-nowrap text-xs px-2.5 py-1 rounded-lg border border-purple-300 text-purple-700 hover:bg-purple-50 disabled:opacity-50"}>
      <UserCog className="w-3.5 h-3.5 flex-shrink-0" /> {busy ? "Opening…" : label}
    </button>
  );
}

/** Banner across the top of a managed account's portal, with a way back. */
export function ManagingBanner({ managedBy, accountEmail, accountName }: { managedBy: string; accountEmail: string; accountName?: string | null }) {
  const [busy, setBusy] = useState(false);
  async function exit() {
    setBusy(true);
    const res = await fetch("/api/admin/manage-as", { method: "DELETE" });
    const d = await res.json().catch(() => ({}));
    window.location.href = d.redirect || "/admin";
  }
  return (
    <div className="sticky top-0 z-30 flex items-center justify-between gap-3 px-5 py-2.5 bg-amber-400 text-amber-950 text-sm">
      <p className="min-w-0 truncate">
        <strong>Admin view:</strong> you&apos;re managing <strong>{accountName || accountEmail}</strong>
        {accountName ? ` (${accountEmail})` : ""}. Changes you make are saved to their account. Signed in as {managedBy}.
      </p>
      <button onClick={exit} disabled={busy} className="flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-950 text-amber-50 text-xs font-semibold hover:opacity-90 disabled:opacity-60">
        <LogOut className="w-3.5 h-3.5" /> {busy ? "Exiting…" : "Exit to admin"}
      </button>
    </div>
  );
}
