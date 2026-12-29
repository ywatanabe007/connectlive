"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { AdminAddAccount } from "@/components/AdminAddAccount";
import {
  MapPin, ChevronRight, CheckCircle, XCircle,
  Search, ChevronDown, ChevronUp, ExternalLink, Tag, RefreshCw,
  Database, Building2, Pencil, Trash2, Loader2, X, Save, ChevronsUpDown,
} from "lucide-react";

// ─── Partner Portal (Neon) types ───────────────────────────────────────────

type PortalVenue = {
  id: string;
  name: string;
  city: string;
  state: string;
  businessType: string | null;
  type: string | null;
  active: boolean;
  createdAt: string;
  owner: { email: string };
  _count: { incentives: number; events: number };
};

// ─── MySQL types ────────────────────────────────────────────────────────────

type Incentive = {
  id?: string;
  title: string;
  incentives?: string;
  description?: string;
  type?: string;
  category?: string;
  schedule?: string;
  incentive_hint?: string;
  start_date?: string;
  end_date?: string;
  group_friendly?: string | boolean;
};

type MySQLVenue = {
  mysqlId: number;
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  businessType: string | null;
  experienceCategory: string | null;
  source: string | null;
  sourceEventId: string | null;
  incentiveSummary: string | null;
  incentiveHint: string | null;
  imageUrl: string | null;
  website: string | null;
  description: string | null;
  groupFriendly: boolean;
  dateUpdated: string | null;
  incentives: Incentive[];
};

type Pagination = { total: number; page: number; limit: number; pages: number };

// ─── Shared ─────────────────────────────────────────────────────────────────

function SourceBadge({ source }: { source: string | null }) {
  if (source === "partner_portal") {
    return <span className="inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">Partner Portal</span>;
  }
  return <span className="inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{source ?? "ConnectLive"}</span>;
}

function FormField({ label, value, onChange, type = "text", textarea = false }: {
  label: string; value: string; onChange: (v: string) => void; type?: string; textarea?: boolean;
}) {
  const cls = "w-full px-3 py-2 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-purple-500";
  const sty = { background: "var(--bg)", borderColor: "var(--border)", color: "var(--fg)" };
  return (
    <div>
      <label className="block text-xs font-medium mb-1" style={{ color: "var(--muted)" }}>{label}</label>
      {textarea
        ? <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3} className={cls} style={sty} />
        : <input type={type} value={value} onChange={(e) => onChange(e.target.value)} className={cls} style={sty} />
      }
    </div>
  );
}

// ─── MySQL edit modal ────────────────────────────────────────────────────────

function MySQLEditModal({ venue, onClose, onSaved }: { venue: MySQLVenue; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    event_title:        venue.name,
    address:            venue.address,
    city:               venue.city,
    state:              venue.state,
    zip_code:           venue.zip,
    event_url:          venue.website ?? "",
    image_url:          venue.imageUrl ?? "",
    description:        venue.description ?? "",
    business_type:      venue.businessType ?? "",
    experience_category: venue.experienceCategory ?? "",
    incentives:         venue.incentiveSummary ?? "",
    incentive_hint:     venue.incentiveHint ?? "",
    group_friendly:     venue.groupFriendly ? "Yes" : "No",
  });
  // Normalize incentives_json — could be an array, a plain object, or empty
  const [incList, setIncList] = useState<Incentive[]>(() => {
    const raw = venue.incentives as any;
    if (Array.isArray(raw) && raw.length > 0) return raw as Incentive[];
    if (raw && typeof raw === "object" && !Array.isArray(raw)) return [raw as Incentive];
    return [];
  });
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState("");
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  function setInc(i: number, field: keyof Incentive, v: string) {
    setIncList((list) => list.map((inc, idx) => idx === i ? { ...inc, [field]: v } : inc));
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      const body: any = { ...form };
      if (incList.length > 0) body.incentives_json = JSON.stringify(incList);
      const res = await fetch(`/api/admin/mysql-venues/${venue.mysqlId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) { const d = await res.json(); throw new Error(d.error ?? "Save failed"); }
      onSaved();
      onClose();
    } catch (e: any) { setError(e.message); }
    finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.5)" }}>
      <div className="w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden" style={{ background: "var(--card)", maxHeight: "90vh", display: "flex", flexDirection: "column" }}>
        <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: "var(--border)" }}>
          <h2 className="font-semibold" style={{ color: "var(--fg)" }}>Edit Venue — MySQL #{venue.mysqlId}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-purple-50 transition-colors" style={{ color: "var(--muted)" }}><X className="w-4 h-4" /></button>
        </div>
        <div className="overflow-y-auto p-6 space-y-4">
          <FormField label="Venue name" value={form.event_title} onChange={set("event_title")} />
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Business type" value={form.business_type} onChange={set("business_type")} />
            <FormField label="Experience category" value={form.experience_category} onChange={set("experience_category")} />
          </div>
          <FormField label="Address" value={form.address} onChange={set("address")} />
          <div className="grid grid-cols-3 gap-4">
            <FormField label="City" value={form.city} onChange={set("city")} />
            <FormField label="State" value={form.state} onChange={set("state")} />
            <FormField label="ZIP" value={form.zip_code} onChange={set("zip_code")} />
          </div>
          <FormField label="Website" value={form.event_url} onChange={set("event_url")} type="url" />
          <FormField label="Image URL" value={form.image_url} onChange={set("image_url")} type="url" />
          <FormField label="Description" value={form.description} onChange={set("description")} textarea />
          <FormField label="Incentive hint / teaser" value={form.incentive_hint} onChange={set("incentive_hint")} />
          <div>
            <p className="text-xs font-medium mb-2" style={{ color: "var(--muted)" }}>
              Incentives {incList.length > 0 ? `(${incList.length} structured)` : "(plain text)"}
            </p>
            {incList.length > 0 ? (
              <div className="space-y-4">
                {incList.map((inc, i) => (
                  <div key={i} className="p-3 rounded-xl border space-y-2" style={{ borderColor: "var(--border)", background: "var(--bg)" }}>
                    <FormField label="Title" value={inc.title ?? ""} onChange={(v) => setInc(i, "title", v)} />
                    <FormField label="Description" value={inc.incentives ?? inc.description ?? ""} onChange={(v) => setInc(i, "incentives", v)} textarea />
                    <FormField label="Schedule" value={inc.schedule ?? ""} onChange={(v) => setInc(i, "schedule", v)} />
                  </div>
                ))}
              </div>
            ) : (
              <FormField label="" value={form.incentives} onChange={set("incentives")} textarea />
            )}
          </div>
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: "var(--muted)" }}>Group friendly</label>
            <select value={form.group_friendly} onChange={(e) => setForm((f) => ({ ...f, group_friendly: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              style={{ background: "var(--bg)", borderColor: "var(--border)", color: "var(--fg)" }}>
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
          </div>
          {error && <p className="text-sm text-red-500">{error}</p>}
        </div>
        <div className="flex justify-end gap-3 px-6 py-4 border-t" style={{ borderColor: "var(--border)" }}>
          <button onClick={onClose} disabled={saving} className="px-4 py-2 rounded-xl border text-sm hover:bg-purple-50 transition-colors" style={{ borderColor: "var(--border)", color: "var(--muted)" }}>Cancel</button>
          <button onClick={save} disabled={saving} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-purple-600 text-white hover:bg-purple-700 transition-colors disabled:opacity-50">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save changes
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── MySQL venue row ─────────────────────────────────────────────────────────

function IncentiveRow({ inc }: { inc: Incentive }) {
  const desc = inc.incentives ?? inc.description ?? "";
  const category = inc.type ?? inc.category ?? "";
  return (
    <div className="py-2 border-t first:border-t-0" style={{ borderColor: "var(--border)" }}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold" style={{ color: "var(--fg)" }}>{inc.title}</p>
          {desc && <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>{desc}</p>}
          {inc.incentive_hint && <p className="text-xs italic mt-0.5" style={{ color: "var(--muted)" }}>Hint: {inc.incentive_hint}</p>}
          {inc.schedule && <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>⏱ {inc.schedule}</p>}
        </div>
        {category && <span className="flex-shrink-0 text-xs px-1.5 py-0.5 rounded bg-purple-50 text-purple-700">{category}</span>}
      </div>
      <div className="flex gap-3 mt-1 text-xs" style={{ color: "var(--muted)" }}>
        {inc.start_date && <span>From {new Date(inc.start_date).toLocaleDateString()}</span>}
        {inc.end_date && <span>Until {new Date(inc.end_date).toLocaleDateString()}</span>}
        {(inc.group_friendly === "Yes" || inc.group_friendly === true) && <span className="text-emerald-600">Group friendly</span>}
      </div>
    </div>
  );
}

function MySQLVenueRow({ venue, onRefresh }: { venue: MySQLVenue; onRefresh: () => void }) {
  const [open, setOpen]       = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const hasIncentives = venue.incentives.length > 0;

  async function handleDelete() {
    if (!confirm(`Delete "${venue.name}" from the mobile database? This cannot be undone.`)) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/mysql-venues/${venue.mysqlId}`, { method: "DELETE" });
      if (res.ok) onRefresh();
      else alert("Delete failed.");
    } finally { setDeleting(false); }
  }

  return (
    <>
      {editing && <MySQLEditModal venue={venue} onClose={() => setEditing(false)} onSaved={onRefresh} />}
      <tr className="hover:bg-purple-50/20 transition-colors" style={{ borderBottom: open ? "none" : "1px solid var(--border)" }}>
        <td className="px-4 py-3 cursor-pointer" onClick={() => hasIncentives && setOpen((o) => !o)}>
          <div className="flex items-start gap-2">
            <span className="mt-0.5 w-4 flex-shrink-0 text-purple-500">
              {hasIncentives ? (open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />) : null}
            </span>
            <div>
              <p className="text-sm font-medium" style={{ color: "var(--fg)" }}>{venue.name}</p>
              <p className="text-xs flex items-center gap-1 mt-0.5" style={{ color: "var(--muted)" }}>
                <MapPin className="w-3 h-3" />{venue.city}, {venue.state}
              </p>
            </div>
          </div>
        </td>
        <td className="px-4 py-3 text-xs" style={{ color: "var(--muted)" }}>{venue.businessType ?? venue.experienceCategory ?? "—"}</td>
        <td className="px-4 py-3"><SourceBadge source={venue.source} /></td>
        <td className="px-4 py-3 text-center">
          {hasIncentives
            ? <span className="inline-flex items-center gap-1 text-xs font-medium text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full"><Tag className="w-3 h-3" />{venue.incentives.length}</span>
            : <span className="text-xs" style={{ color: "var(--muted)" }}>—</span>}
        </td>
        <td className="px-4 py-3 text-xs" style={{ color: "var(--muted)" }}>
          {venue.dateUpdated ? new Date(venue.dateUpdated).toLocaleDateString() : "—"}
        </td>
        <td className="px-4 py-3">
          <div className="flex items-center justify-end gap-1">
            {venue.website && (
              <a href={venue.website} target="_blank" rel="noopener noreferrer"
                className="inline-flex p-1.5 rounded-lg hover:bg-purple-100 transition-colors">
                <ExternalLink className="w-3.5 h-3.5 text-purple-600" />
              </a>
            )}
            <button onClick={() => setEditing(true)}
              className="inline-flex p-1.5 rounded-lg hover:bg-purple-100 transition-colors" title="Edit">
              <Pencil className="w-3.5 h-3.5 text-purple-600" />
            </button>
            <button onClick={handleDelete} disabled={deleting}
              className="inline-flex p-1.5 rounded-lg hover:bg-red-100 transition-colors disabled:opacity-40" title="Delete">
              {deleting ? <Loader2 className="w-3.5 h-3.5 text-red-500 animate-spin" /> : <Trash2 className="w-3.5 h-3.5 text-red-500" />}
            </button>
          </div>
        </td>
      </tr>
      {open && hasIncentives && (
        <tr style={{ borderBottom: "1px solid var(--border)" }}>
          <td colSpan={6} className="px-4 pb-3 pt-0">
            <div className="ml-6 rounded-xl border p-3" style={{ background: "var(--bg)", borderColor: "var(--border)" }}>
              <p className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: "var(--muted)" }}>Incentives</p>
              {venue.incentives.map((inc, i) => <IncentiveRow key={inc.id ?? i} inc={inc} />)}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

// ─── Partner Portal tab ─────────────────────────────────────────────────────

function PortalVenuesTab() {
  const [venues, setVenues] = useState<PortalVenue[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/portal-venues")
      .then((r) => r.json())
      .then((d) => setVenues(d.venues ?? []))
      .finally(() => setLoading(false));
  }, []);

  const activeCount = venues.filter((v) => v.active).length;

  return (
    <div>
      <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>
        {venues.length} total · {activeCount} active
      </p>
      <div className="rounded-2xl border shadow-sm overflow-hidden" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
        <table className="w-full text-sm">
          <thead>
            <tr style={{ borderBottom: "1px solid var(--border)", color: "var(--muted)", background: "var(--bg)" }}>
              <th className="text-left px-6 py-3 font-medium">Venue</th>
              <th className="text-left px-6 py-3 font-medium">Owner</th>
              <th className="text-left px-6 py-3 font-medium">Type</th>
              <th className="text-center px-6 py-3 font-medium">Incentives</th>
              <th className="text-center px-6 py-3 font-medium">Status</th>
              <th className="text-right px-6 py-3 font-medium">Joined</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-6 py-12 text-center" style={{ color: "var(--muted)" }}>Loading…</td></tr>
            ) : venues.length === 0 ? (
              <tr><td colSpan={7} className="px-6 py-12 text-center" style={{ color: "var(--muted)" }}>No venues registered yet.</td></tr>
            ) : venues.map((v) => (
              <tr key={v.id} className="hover:bg-purple-50/20 transition-colors" style={{ borderBottom: "1px solid var(--border)" }}>
                <td className="px-6 py-3">
                  <p className="font-medium" style={{ color: "var(--fg)" }}>{v.name}</p>
                  <p className="text-xs flex items-center gap-1 mt-0.5" style={{ color: "var(--muted)" }}>
                    <MapPin className="w-3 h-3" />{v.city}, {v.state}
                  </p>
                </td>
                <td className="px-6 py-3 text-xs" style={{ color: "var(--muted)" }}>{v.owner.email}</td>
                <td className="px-6 py-3 text-xs" style={{ color: "var(--muted)" }}>{v.businessType ?? v.type ?? "—"}</td>
                <td className="px-6 py-3 text-center text-sm" style={{ color: "var(--fg)" }}>{v._count.incentives}</td>
                <td className="px-6 py-3 text-center">
                  {v.active
                    ? <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full"><CheckCircle className="w-3 h-3" /> Active</span>
                    : <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600 bg-red-50 px-2 py-0.5 rounded-full"><XCircle className="w-3 h-3" /> Suspended</span>}
                </td>
                <td className="px-6 py-3 text-right text-xs" style={{ color: "var(--muted)" }}>
                  {new Date(v.createdAt).toLocaleDateString()}
                </td>
                <td className="px-4 py-3">
                  <Link href={`/admin/venues/${v.id}`} className="p-1.5 rounded-lg hover:bg-purple-100 transition-colors inline-flex">
                    <ChevronRight className="w-4 h-4 text-purple-600" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── All Venues (MySQL) tab ─────────────────────────────────────────────────

type SortKey = "venue" | "type" | "source" | "incentives" | "updated";

type Filters = {
  venue: string;
  type: string;
  source: string;
  incentives: string; // "all" | "has" | "none"
  dateFrom: string;
  dateTo: string;
};

const EMPTY_FILTERS: Filters = { venue: "", type: "", source: "all", incentives: "all", dateFrom: "", dateTo: "" };

function SortIcon({ col, sort, dir }: { col: SortKey; sort: SortKey; dir: "asc" | "desc" }) {
  if (col !== sort) return <ChevronsUpDown className="w-3 h-3 ml-1 opacity-40 inline" />;
  return dir === "asc"
    ? <ChevronUp className="w-3 h-3 ml-1 inline text-purple-600" />
    : <ChevronDown className="w-3 h-3 ml-1 inline text-purple-600" />;
}

const inputCls = "w-full px-2 py-1 rounded-lg border text-xs focus:outline-none focus:ring-1 focus:ring-purple-400";
const inputSty = { background: "var(--bg)", borderColor: "var(--border)", color: "var(--fg)" };

function AllVenuesTab() {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage]       = useState(1);
  const [sort, setSort]       = useState<SortKey>("updated");
  const [dir, setDir]         = useState<"asc" | "desc">("desc");
  const [venues, setVenues]   = useState<MySQLVenue[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(false);
  const [sources, setSources] = useState<string[]>([]);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load distinct source values once
  useEffect(() => {
    fetch("/api/admin/mysql-venues/sources")
      .then((r) => r.json())
      .then((d) => setSources(d.sources ?? []))
      .catch(() => {});
  }, []);

  const fetchVenues = useCallback(async (f: Filters, p: number, sortCol: SortKey, sortDir: "asc" | "desc") => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(p), limit: "25", sort: sortCol, dir: sortDir,
        venue: f.venue, type: f.type, source: f.source,
        incentives: f.incentives, dateFrom: f.dateFrom, dateTo: f.dateTo,
      });
      const res = await fetch(`/api/admin/mysql-venues?${params}`, { cache: "no-store" });
      const data = await res.json();
      setVenues(data.venues ?? []);
      setPagination(data.pagination ?? null);
    } finally { setLoading(false); }
  }, []);

  // debounce text filters
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { setPage(1); fetchVenues(filters, 1, sort, dir); }, 350);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [filters, fetchVenues]); // eslint-disable-line

  useEffect(() => { fetchVenues(filters, page, sort, dir); }, [page]); // eslint-disable-line
  useEffect(() => { setPage(1); fetchVenues(filters, 1, sort, dir); }, [sort, dir]); // eslint-disable-line

  const refresh = () => fetchVenues(filters, page, sort, dir);
  const setFilter = (k: keyof Filters) => (v: string) => setFilters((f) => ({ ...f, [k]: v }));
  const hasFilters = Object.entries(filters).some(([k, v]) => k === "source" ? v !== "all" : k === "incentives" ? v !== "all" : v !== "");

  function handleSort(col: SortKey) {
    if (col === sort) setDir((d) => d === "asc" ? "desc" : "asc");
    else { setSort(col); setDir("asc"); }
  }

  return (
    <div>
      {/* Toolbar */}
      <div className="flex items-center justify-between mb-3">
        {pagination && (
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            {pagination.total.toLocaleString()} total · showing {((page - 1) * 25) + 1}–{Math.min(page * 25, pagination.total)}
          </p>
        )}
        <div className="flex items-center gap-2 ml-auto">
          {hasFilters && (
            <button onClick={() => setFilters(EMPTY_FILTERS)}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs border hover:bg-red-50 hover:border-red-300 hover:text-red-600 transition-colors"
              style={{ borderColor: "var(--border)", color: "var(--muted)" }}>
              <X className="w-3 h-3" /> Clear filters
            </button>
          )}
          <button onClick={refresh}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs hover:bg-purple-50 transition-colors"
            style={{ borderColor: "var(--border)", color: "var(--muted)" }}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </div>

      <div className="rounded-2xl border shadow-sm overflow-x-auto" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
        <table className="w-full text-sm">
          <thead>
            {/* Sort row */}
            <tr style={{ borderBottom: "1px solid var(--border)", color: "var(--muted)", background: "var(--bg)" }}>
              {([
                { key: "venue",      label: "Venue",      align: "left"   },
                { key: "type",       label: "Type",       align: "left"   },
                { key: "source",     label: "Source",     align: "left"   },
                { key: "incentives", label: "Incentives", align: "center" },
                { key: "updated",    label: "Updated",    align: "left"   },
              ] as { key: SortKey; label: string; align: string }[]).map(({ key, label, align }) => (
                <th key={key}
                  className={`px-4 py-2.5 font-medium text-${align} cursor-pointer select-none hover:text-purple-600 transition-colors whitespace-nowrap`}
                  onClick={() => handleSort(key)}>
                  {label}<SortIcon col={key} sort={sort} dir={dir} />
                </th>
              ))}
              <th className="text-right px-4 py-2.5 font-medium">Actions</th>
            </tr>
            {/* Filter row */}
            <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--bg)" }}>
              {/* Venue filter */}
              <td className="px-3 py-2">
                <div className="relative">
                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3" style={{ color: "var(--muted)" }} />
                  <input type="text" placeholder="Filter venue…" value={filters.venue}
                    onChange={(e) => setFilter("venue")(e.target.value)}
                    className={inputCls + " pl-6"} style={inputSty} />
                </div>
              </td>
              {/* Type filter */}
              <td className="px-3 py-2">
                <input type="text" placeholder="Filter type…" value={filters.type}
                  onChange={(e) => setFilter("type")(e.target.value)}
                  className={inputCls} style={inputSty} />
              </td>
              {/* Source filter */}
              <td className="px-3 py-2">
                <select value={filters.source} onChange={(e) => setFilter("source")(e.target.value)}
                  className={inputCls} style={inputSty}>
                  <option value="all">All sources</option>
                  {sources.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </td>
              {/* Incentives filter */}
              <td className="px-3 py-2">
                <select value={filters.incentives} onChange={(e) => setFilter("incentives")(e.target.value)}
                  className={inputCls} style={inputSty}>
                  <option value="all">All</option>
                  <option value="has">Has incentives</option>
                  <option value="none">No incentives</option>
                </select>
              </td>
              {/* Updated date range */}
              <td className="px-3 py-2">
                <div className="flex items-center gap-1">
                  <input type="date" value={filters.dateFrom} onChange={(e) => setFilter("dateFrom")(e.target.value)}
                    className={inputCls} style={inputSty} title="From date" />
                  <span className="text-xs" style={{ color: "var(--muted)" }}>–</span>
                  <input type="date" value={filters.dateTo} onChange={(e) => setFilter("dateTo")(e.target.value)}
                    className={inputCls} style={inputSty} title="To date" />
                </div>
              </td>
              <td className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {loading && venues.length === 0 ? (
              <tr><td colSpan={6} className="px-6 py-12 text-center" style={{ color: "var(--muted)" }}>Loading…</td></tr>
            ) : venues.length === 0 ? (
              <tr><td colSpan={6} className="px-6 py-12 text-center" style={{ color: "var(--muted)" }}>No venues found.</td></tr>
            ) : venues.map((v) => <MySQLVenueRow key={v.mysqlId} venue={v} onRefresh={refresh} />)}
          </tbody>
        </table>
      </div>

      {pagination && pagination.pages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-6">
          <button disabled={page === 1 || loading} onClick={() => setPage((p) => p - 1)}
            className="px-4 py-2 rounded-xl border text-sm disabled:opacity-40 hover:bg-purple-50 transition-colors"
            style={{ borderColor: "var(--border)", color: "var(--fg)" }}>Previous</button>
          <span className="text-sm px-2" style={{ color: "var(--muted)" }}>Page {page} of {pagination.pages}</span>
          <button disabled={page === pagination.pages || loading} onClick={() => setPage((p) => p + 1)}
            className="px-4 py-2 rounded-xl border text-sm disabled:opacity-40 hover:bg-purple-50 transition-colors"
            style={{ borderColor: "var(--border)", color: "var(--fg)" }}>Next</button>
        </div>
      )}
    </div>
  );
}

// ─── Page ───────────────────────────────────────────────────────────────────

export default function AdminVenuesPage() {
  const [tab, setTab] = useState<"portal" | "all">("portal");

  const tabs = [
    { key: "portal", label: "Partner Portal", icon: Building2 },
    { key: "all",    label: "All Venues",      icon: Database  },
  ] as const;

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold" style={{ color: "var(--fg)" }}>Venues</h1>
      </div>
      <div className="mb-6"><AdminAddAccount kind="venue" /></div>

      <div className="flex gap-1 mb-6 p-1 rounded-xl w-fit" style={{ background: "var(--bg)", border: "1px solid var(--border)" }}>
        {tabs.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${tab === key ? "bg-purple-600 text-white shadow-sm" : "hover:bg-purple-50/60"}`}
            style={tab === key ? {} : { color: "var(--muted)" }}>
            <Icon className="w-4 h-4" />{label}
          </button>
        ))}
      </div>

      {tab === "portal" ? <PortalVenuesTab /> : <AllVenuesTab />}
    </div>
  );
}
