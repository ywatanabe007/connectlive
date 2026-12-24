"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";

const ROLES = ["USER", "VENUE_OWNER", "MUSICIAN", "ADMIN"];

export function AdminUserActions({
  userId,
  currentRole,
  currentIsAdmin,
  strikes,
  suspended,
}: {
  userId: string;
  currentRole: string;
  currentIsAdmin: boolean;
  strikes: number;
  suspended: boolean;
}) {
  const [role, setRole] = useState(currentRole);
  const [adminFlag, setAdminFlag] = useState(currentIsAdmin);
  const [strikeCount, setStrikeCount] = useState(strikes);
  const [isSuspended, setIsSuspended] = useState(suspended);

  async function patch(body: Record<string, unknown>) {
    setSaving(true);
    setMsg("");
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setMsg(res.ok ? "Saved" : "Failed");
    setSaving(false);
    setTimeout(() => setMsg(""), 2000);
    return res.ok;
  }

  async function toggleAdmin() {
    if (await patch({ isAdmin: !adminFlag })) setAdminFlag(!adminFlag);
  }

  async function resetStrikes() {
    if (!confirm("Clear this account's cancellation strikes and lift any suspension?")) return;
    if (await patch({ resetStrikes: true })) {
      setStrikeCount(0);
      setIsSuspended(false);
    }
  }
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [msg, setMsg] = useState("");

  async function changeRole(newRole: string) {
    if (newRole === role) return;
    setSaving(true);
    setMsg("");
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: newRole }),
    });
    if (res.ok) {
      setRole(newRole);
      setMsg("Saved");
    } else {
      setMsg("Failed");
    }
    setSaving(false);
    setTimeout(() => setMsg(""), 2000);
  }

  async function deleteUser() {
    if (!confirm("Delete this user? This cannot be undone.")) return;
    setDeleting(true);
    setMsg("");
    const res = await fetch(`/api/admin/users/${userId}`, { method: "DELETE" });
    if (res.ok) {
      setDeleted(true);
      setMsg("Deleted");
    } else {
      setMsg("Delete failed");
      setDeleting(false);
    }
  }

  if (deleted) {
    return <span className="text-xs text-red-500 font-medium">Deleted</span>;
  }

  return (
    <div className="flex items-center gap-2">
      {msg && <span className="text-xs text-purple-600">{msg}</span>}
      {saving && <Loader2 className="w-3 h-3 animate-spin text-purple-600" />}
      <select
        value={role}
        onChange={(e) => changeRole(e.target.value)}
        disabled={saving || deleting}
        className="text-xs px-2 py-1 rounded-lg border focus:outline-none focus:ring-1 focus:ring-purple-400 disabled:opacity-50"
        style={{ background: "var(--bg)", borderColor: "var(--border)", color: "var(--fg)" }}
      >
        {ROLES.map((r) => (
          <option key={r} value={r}>{r}</option>
        ))}
      </select>
      <label className="flex items-center gap-1 text-xs cursor-pointer" style={{ color: "var(--muted)" }} title="Admin access is separate from the account type">
        <input type="checkbox" checked={adminFlag || role === "ADMIN"} disabled={saving || role === "ADMIN"} onChange={toggleAdmin} className="accent-purple-600" />
        Admin
      </label>
      {(strikeCount > 0 || isSuspended) && (
        <button
          onClick={resetStrikes}
          disabled={saving}
          title="Clear cancellation strikes"
          className={`text-xs px-2 py-1 rounded-lg border ${isSuspended ? "border-red-200 text-red-600" : "border-amber-200 text-amber-700"}`}
        >
          {isSuspended ? "Suspended · reset" : `${strikeCount} strike · reset`}
        </button>
      )}
      <button
        onClick={deleteUser}
        disabled={deleting}
        title="Delete user"
        className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-red-200 text-red-500 hover:bg-red-50 transition-colors disabled:opacity-50"
      >
        {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
}
