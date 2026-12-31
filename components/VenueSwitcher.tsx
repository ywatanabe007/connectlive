"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, ChevronsUpDown, Plus, Building2 } from "lucide-react";

type V = { id: string; name: string; address: string; city: string; state: string; imageUrl: string | null };

/** Sidebar control: shows the current venue, switches between the user's venues, adds another. */
export default function VenueSwitcher({ venues, activeId }: { venues: V[]; activeId: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const active = venues.find((v) => v.id === activeId) ?? venues[0];

  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  async function pick(id: string) {
    if (id === active?.id) { setOpen(false); return; }
    setBusy(id);
    const res = await fetch("/api/venues/active", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ venueId: id }) });
    setBusy(null);
    setOpen(false);
    if (res.ok) {
      // Pages read the current venue on the server, so reload the current page's data.
      router.refresh();
      window.location.reload();
    }
  }

  if (!active) return null;

  const thumb = (v: V, size = "w-8 h-8") => v.imageUrl
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={v.imageUrl} alt="" className={`${size} rounded-lg object-cover flex-shrink-0`} />
    : <div className={`${size} rounded-lg bg-purple-100 flex items-center justify-center flex-shrink-0`}><Building2 className="w-4 h-4 text-purple-600" /></div>;

  return (
    <div ref={ref} className="relative px-3 pt-3">
      <button type="button" onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2.5 p-2 rounded-xl border text-left hover:border-purple-300 transition-colors"
        style={{ borderColor: "var(--border)", background: "var(--bg)" }}>
        {thumb(active)}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold truncate" style={{ color: "var(--fg)" }}>{active.name}</p>
          <p className="text-xs truncate" style={{ color: "var(--muted)" }}>
            {venues.length > 1 && <span className="font-medium text-purple-600">{venues.length} venues · </span>}
            {active.address || `${active.city}, ${active.state}`}
          </p>
        </div>
        <ChevronsUpDown className="w-4 h-4 flex-shrink-0" style={{ color: "var(--muted)" }} />
      </button>

      {open && (
        <div className="absolute left-3 right-3 mt-1 z-30 rounded-xl border shadow-lg overflow-hidden"
          style={{ background: "var(--card)", borderColor: "var(--border)" }}>
          <div className="max-h-72 overflow-y-auto py-1">
            {venues.map((v) => (
              <button key={v.id} type="button" onClick={() => pick(v.id)} disabled={!!busy}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-purple-50 disabled:opacity-60">
                {thumb(v, "w-7 h-7")}
                <div className="min-w-0 flex-1">
                  <p className="text-sm truncate" style={{ color: "var(--fg)" }}>{v.name}</p>
                  <p className="text-[11px] truncate" style={{ color: "var(--muted)" }}>{[v.address, v.city].filter(Boolean).join(", ")}</p>
                </div>
                {v.id === active.id && <Check className="w-4 h-4 text-purple-600 flex-shrink-0" />}
                {busy === v.id && <span className="text-[11px]" style={{ color: "var(--muted)" }}>…</span>}
              </button>
            ))}
          </div>
          <Link href="/onboarding?add=1" onClick={() => setOpen(false)}
            className="flex items-center gap-2 px-3 py-2.5 border-t text-sm font-semibold text-purple-700 hover:bg-purple-50"
            style={{ borderColor: "var(--border)" }}>
            <Plus className="w-4 h-4" /> Add another venue
          </Link>
        </div>
      )}
    </div>
  );
}
