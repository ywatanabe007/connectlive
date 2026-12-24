"use client";

import { useState } from "react";

export function AdminArtistActions({ id, claimStatus, active }: { id: string; claimStatus: string; active: boolean }) {
  const [status, setStatus] = useState(claimStatus);
  const [isActive, setIsActive] = useState(active);
  const [busy, setBusy] = useState(false);

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    const res = await fetch(`/api/admin/artists/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) {
      const d = await res.json();
      setStatus(d.claimStatus);
      setIsActive(d.active);
    }
    setBusy(false);
  }

  const btn = "text-xs px-2.5 py-1 rounded-lg border disabled:opacity-50";
  return (
    <div className="flex items-center gap-2 justify-end">
      {status === "PENDING" && (
        <>
          <button disabled={busy} onClick={() => patch({ claimStatus: "APPROVED" })} className={`${btn} border-emerald-300 text-emerald-700 hover:bg-emerald-50`}>Approve claim</button>
          <button disabled={busy} onClick={() => patch({ claimStatus: "REJECTED" })} className={`${btn} border-red-200 text-red-600 hover:bg-red-50`}>Reject</button>
        </>
      )}
      <button disabled={busy} onClick={() => patch({ active: !isActive })} className={btn} style={{ borderColor: "var(--border)", color: "var(--muted)" }}>
        {isActive ? "Hide" : "Unhide"}
      </button>
    </div>
  );
}
