"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { BUSINESS_TYPES } from "@/lib/constants";

const input = "w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/40";
const inputStyle = { background: "var(--bg)", borderColor: "var(--border)", color: "var(--fg)" };

/**
 * Admin "Add venue" / "Add performer". Creates the owner's account without
 * emailing them (they use Forgot password to take over later), then opens the
 * new account with "Manage as" so the admin can finish setting it up.
 */
export function AdminAddAccount({ kind }: { kind: "venue" | "performer" }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [f, setF] = useState({ email: "", name: "", businessType: "", address: "", city: "", state: "", zip: "" });
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch(kind === "venue" ? "/api/admin/venues" : "/api/admin/artists", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setError(d.error || "Couldn't create it."); setBusy(false); return; }
    // Open the new account to finish its profile
    const m = await fetch("/api/admin/manage-as", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: d.ownerId }) });
    const md = await m.json().catch(() => ({}));
    window.location.href = m.ok && md.redirect ? (kind === "venue" ? "/settings" : md.redirect) : window.location.href;
  }

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-fuchsia-500 hover:opacity-90">
        <Plus className="w-4 h-4" /> Add {kind}
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="mb-6 rounded-2xl border p-5 shadow-sm space-y-3" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
      <div className="flex items-center justify-between">
        <p className="font-semibold" style={{ color: "var(--fg)" }}>Add a {kind}</p>
        <button type="button" onClick={() => setOpen(false)} className="p-1 rounded-lg hover:bg-gray-100" aria-label="Close"><X className="w-4 h-4" style={{ color: "var(--muted)" }} /></button>
      </div>
      <p className="text-xs" style={{ color: "var(--muted)" }}>
        We&apos;ll create the {kind === "venue" ? "owner's" : "performer's"} account without emailing them. When they&apos;re ready to take over, they use <strong>Forgot password</strong> on the sign-in page with this email. After saving you&apos;ll be taken into the new account to finish the profile.
      </p>
      <div className="grid sm:grid-cols-2 gap-3">
        <input required type="email" placeholder={kind === "venue" ? "Owner's email" : "Performer's email"} value={f.email} onChange={(e) => set("email", e.target.value)} className={input} style={inputStyle} />
        <input required placeholder={kind === "venue" ? "Venue name" : "Performer or act name"} value={f.name} onChange={(e) => set("name", e.target.value)} className={input} style={inputStyle} />
        {kind === "venue" && (
          <>
            <select value={f.businessType} onChange={(e) => set("businessType", e.target.value)} className={input} style={inputStyle}>
              <option value="">Business type…</option>
              {BUSINESS_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input required placeholder="Street address" value={f.address} onChange={(e) => set("address", e.target.value)} className={input} style={inputStyle} />
          </>
        )}
        <input required={kind === "venue"} placeholder="City" value={f.city} onChange={(e) => set("city", e.target.value)} className={input} style={inputStyle} />
        <div className="grid grid-cols-2 gap-3">
          <input required={kind === "venue"} placeholder="State" maxLength={2} value={f.state} onChange={(e) => set("state", e.target.value.toUpperCase())} className={input} style={inputStyle} />
          {kind === "venue" && <input required placeholder="ZIP" value={f.zip} onChange={(e) => set("zip", e.target.value)} className={input} style={inputStyle} />}
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-fuchsia-500 hover:opacity-90 disabled:opacity-60">
        {busy ? "Creating…" : `Create ${kind} and open it`}
      </button>
    </form>
  );
}

/** Admin "Remove" button with a confirmation. Calls DELETE on the given URL. */
export function AdminRemoveButton({ url, what, warning }: { url: string; what: string; warning?: string }) {
  const [busy, setBusy] = useState(false);
  async function remove() {
    if (!confirm(`Remove ${what}? ${warning ?? ""}This can't be undone.`)) return;
    setBusy(true);
    const res = await fetch(url, { method: "DELETE" });
    const d = await res.json().catch(() => ({}));
    if (res.ok) window.location.reload();
    else { alert(d.error || "Couldn't remove it."); setBusy(false); }
  }
  return (
    <button onClick={remove} disabled={busy} className="whitespace-nowrap text-xs px-2.5 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50">
      {busy ? "Removing…" : "Remove"}
    </button>
  );
}
