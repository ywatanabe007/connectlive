// Small shared building blocks for portal pages, matching the existing look.
export const inputCls =
  "w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/40 transition-all";
export const inputStyle = { background: "var(--bg)", borderColor: "var(--border)", color: "var(--fg)" };
export const primaryBtn =
  "inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl font-semibold text-white bg-gradient-to-r from-purple-600 to-fuchsia-500 hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md";
export const secondaryBtn =
  "inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-sm font-medium border hover:bg-purple-50 transition-colors disabled:opacity-50";

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-8 flex items-start justify-between gap-4 flex-wrap">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: "var(--fg)" }}>{title}</h1>
        {subtitle && <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border p-6 mb-4 shadow-sm ${className}`} style={{ background: "var(--card)", borderColor: "var(--border)" }}>
      {children}
    </section>
  );
}

export function Label({ children }: { children: React.ReactNode }) {
  return <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--fg)" }}>{children}</label>;
}

export function Alert({ kind, children }: { kind: "error" | "success" | "info"; children: React.ReactNode }) {
  const cls =
    kind === "error" ? "bg-red-50 border-red-200 text-red-700"
    : kind === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-700"
    : "bg-purple-50 border-purple-200 text-purple-800";
  return <div className={`mb-6 px-4 py-3 rounded-xl border text-sm ${cls}`}>{children}</div>;
}

export function Spinner() {
  return (
    <div className="flex items-center justify-center py-20">
      <div className="w-8 h-8 border-4 border-purple-600 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

export function fmtDate(d: string | Date) {
  const s = typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10);
  const [y, m, day] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function fmtTime(t: string | null | undefined) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const ap = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m ?? 0).padStart(2, "0")} ${ap}`;
}

export function fmtFee(min?: number | null, max?: number | null) {
  if (min == null && max == null) return null;
  if (min != null && max != null) return min === max ? `$${min}` : `$${min}–$${max}`;
  return min != null ? `From $${min}` : `Up to $${max}`;
}
