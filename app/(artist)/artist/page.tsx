"use client";

import { useEffect, useState } from "react";
import { Save, Upload, X } from "lucide-react";
import { GROUP_SIZES } from "@/lib/constants";
import { StylePicker } from "@/components/StylePicker";
import { PageHeader, Card, Label, Alert, Spinner, inputCls, inputStyle, primaryBtn } from "@/components/ui";
import { PhotoCropper } from "@/components/PhotoCropper";

type Profile = {
  name: string;
  bio: string;
  genres: string[];
  city: string;
  state: string;
  travelRadiusMiles: string;
  groupSize: string;
  setLengths: string;
  feeMin: string;
  feeMax: string;
  imageUrl: string;
  spotifyUrl: string;
  appleMusicUrl: string;
  instagramUrl: string;
  youtubeUrl: string;
  websiteUrl: string;
};

const EMPTY: Profile = {
  name: "", bio: "", genres: [], city: "", state: "", travelRadiusMiles: "", groupSize: "", setLengths: "",
  feeMin: "", feeMax: "", imageUrl: "", spotifyUrl: "", appleMusicUrl: "", instagramUrl: "", youtubeUrl: "", websiteUrl: "",
};

const LINKS: { key: keyof Profile; label: string; placeholder: string }[] = [
  { key: "spotifyUrl", label: "Spotify", placeholder: "https://open.spotify.com/artist/…" },
  { key: "appleMusicUrl", label: "Apple Music", placeholder: "https://music.apple.com/…" },
  { key: "youtubeUrl", label: "YouTube", placeholder: "https://youtube.com/@…" },
  { key: "instagramUrl", label: "Instagram", placeholder: "https://instagram.com/…" },
  { key: "websiteUrl", label: "Website", placeholder: "https://…" },
];

export default function ArtistProfilePage() {
  const [form, setForm] = useState<Profile>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch("/api/artist")
      .then((r) => r.json())
      .then((a) => {
        if (a && !a.error) {
          const s = (v: unknown) => (v == null ? "" : String(v));
          setForm({
            name: s(a.name), bio: s(a.bio), genres: a.genres ?? [], city: s(a.city), state: s(a.state),
            travelRadiusMiles: s(a.travelRadiusMiles), groupSize: s(a.groupSize), setLengths: s(a.setLengths),
            feeMin: s(a.feeMin), feeMax: s(a.feeMax), imageUrl: s(a.imageUrl), spotifyUrl: s(a.spotifyUrl),
            appleMusicUrl: s(a.appleMusicUrl), instagramUrl: s(a.instagramUrl), youtubeUrl: s(a.youtubeUrl), websiteUrl: s(a.websiteUrl),
          });
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setForm((f) => ({ ...f, [k]: v }));

  function toggleGenre(g: string) {
    set("genres", form.genres.includes(g) ? form.genres.filter((x) => x !== g) : [...form.genres, g]);
  }

  /** Upload the framed photo from the cropper. */
  async function uploadPhoto(photo: Blob) {
    setCropFile(null);
    setUploading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", photo, "performer-photo.jpg");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Upload failed (error ${res.status}). Please try again.`);
      set("imageUrl", data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  /** A photo was chosen: open the cropper so the performer can frame it first. */
  function choosePhoto(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("Choose a photo (JPG or PNG).");
    setError("");
    // Make sure the browser can read it (iPhone HEIC photos often can't be read in Chrome)
    const url = URL.createObjectURL(file);
    const test = new Image();
    test.onload = () => { URL.revokeObjectURL(url); setCropFile(file); };
    test.onerror = () => { URL.revokeObjectURL(url); setError("We couldn't read that photo. Please use a JPG or PNG (iPhone HEIC photos may need converting)."); };
    test.src = url;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSaved(false);
    const res = await fetch("/api/artist", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (res.ok) {
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } else setError(data.error || "Couldn't save your profile.");
    setSaving(false);
  }

  if (loading) return <Spinner />;

  return (
    <div className="p-8 max-w-2xl mx-auto">
      <PageHeader title="Artist profile" subtitle="This is what venues see when they look for performers to book." />
      {error && <Alert kind="error">{error}</Alert>}
      {saved && <Alert kind="success">✓ Profile saved</Alert>}

      <form onSubmit={handleSubmit}>
        <Card>
          <h2 className="font-semibold mb-4" style={{ color: "var(--fg)" }}>About</h2>
          <div className="space-y-4">
            <div>
              <Label>Performer, band or act name *</Label>
              <input value={form.name} onChange={(e) => set("name", e.target.value)} required className={inputCls} style={inputStyle} />
            </div>
            <div>
              <Label>Bio</Label>
              <textarea
                value={form.bio}
                onChange={(e) => { set("bio", e.target.value); fitToText(e.target); }}
                ref={(el) => { if (el) fitToText(el); }}
                rows={8}
                maxLength={1500}
                placeholder="Your sound, your story, where you've played…"
                className={`${inputCls} resize-y leading-relaxed`}
                style={{ ...inputStyle, minHeight: "12rem" }}
              />
              <p className="text-xs text-right mt-1" style={{ color: "var(--muted)" }}>{form.bio.length} / 1500</p>
            </div>
            <div>
              <Label>Photo</Label>
              <p className="text-xs mb-2" style={{ color: "var(--muted)" }}>
                A landscape photo works best (at least 1200 × 800 pixels). After choosing it you can drag and zoom to frame it.
              </p>
              {form.imageUrl ? (
                <div>
                  <div className="relative rounded-xl overflow-hidden border aspect-[3/2]" style={{ borderColor: "var(--border)" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={form.imageUrl} alt="Performer" className="w-full h-full object-cover" />
                    <button type="button" onClick={() => set("imageUrl", "")} title="Remove photo" className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/50 text-white hover:bg-black/70">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <label className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-purple-600 hover:text-purple-700 cursor-pointer">
                    <Upload className="w-4 h-4" /> {uploading ? "Uploading…" : "Replace photo"}
                    <input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={(e) => { choosePhoto(e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center gap-2 aspect-[3/2] max-h-56 w-full rounded-xl border-2 border-dashed cursor-pointer hover:border-purple-400 transition-colors" style={{ borderColor: "var(--border)" }}>
                  <Upload className="w-5 h-5" style={{ color: "var(--muted)" }} />
                  <span className="text-sm" style={{ color: "var(--muted)" }}>{uploading ? "Uploading…" : "Upload a photo (JPG or PNG)"}</span>
                  <input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={(e) => { choosePhoto(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
              )}
              {cropFile && <PhotoCropper file={cropFile} onCancel={() => setCropFile(null)} onDone={uploadPhoto} />}
            </div>
          </div>
        </Card>

        <Card>
          <h2 className="font-semibold mb-1" style={{ color: "var(--fg)" }}>What you perform</h2>
          <p className="text-xs mb-3" style={{ color: "var(--muted)" }}>Pick all that fit: music styles, comedy, magic, dance, hosting and more. Venues search and post gigs by these.</p>
          <StylePicker selected={form.genres} onToggle={toggleGenre} />
        </Card>

        <Card>
          <h2 className="font-semibold mb-4" style={{ color: "var(--fg)" }}>Booking details</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Home city</Label>
              <input value={form.city} onChange={(e) => set("city", e.target.value)} placeholder="Honolulu" className={inputCls} style={inputStyle} />
            </div>
            <div>
              <Label>State</Label>
              <input value={form.state} onChange={(e) => set("state", e.target.value)} placeholder="HI" maxLength={2} className={inputCls} style={inputStyle} />
            </div>
            <div>
              <Label>Will travel up to (miles)</Label>
              <input type="number" min={0} value={form.travelRadiusMiles} onChange={(e) => set("travelRadiusMiles", e.target.value)} placeholder="25" className={inputCls} style={inputStyle} />
            </div>
            <div>
              <Label>Group size</Label>
              <select value={form.groupSize} onChange={(e) => set("groupSize", e.target.value)} className={inputCls} style={inputStyle}>
                <option value="">Select…</option>
                {GROUP_SIZES.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div className="col-span-2">
              <Label>Set lengths offered</Label>
              <input value={form.setLengths} onChange={(e) => set("setLengths", e.target.value)} placeholder="45 min, 90 min, 2 × 60 min" className={inputCls} style={inputStyle} />
            </div>
            <div>
              <Label>Typical fee from ($)</Label>
              <input type="number" min={0} value={form.feeMin} onChange={(e) => set("feeMin", e.target.value)} placeholder="200" className={inputCls} style={inputStyle} />
            </div>
            <div>
              <Label>Typical fee up to ($)</Label>
              <input type="number" min={0} value={form.feeMax} onChange={(e) => set("feeMax", e.target.value)} placeholder="600" className={inputCls} style={inputStyle} />
            </div>
          </div>
          <p className="text-xs mt-3" style={{ color: "var(--muted)" }}>
            Fees are agreed in the portal and paid to you directly by the venue.
          </p>
        </Card>

        <Card>
          <h2 className="font-semibold mb-4" style={{ color: "var(--fg)" }}>Links</h2>
          <div className="space-y-3">
            {LINKS.map(({ key, label, placeholder }) => (
              <div key={key}>
                <Label>{label}</Label>
                <input type="url" value={form[key] as string} onChange={(e) => set(key, e.target.value)} placeholder={placeholder} className={inputCls} style={inputStyle} />
              </div>
            ))}
          </div>
        </Card>

        <button type="submit" disabled={saving} className={`${primaryBtn} w-full`}>
          <Save className="w-4 h-4" /> {saving ? "Saving…" : "Save profile"}
        </button>
      </form>
    </div>
  );
}

/** Grow the bio box to show the whole text, so nothing is hidden behind a scrollbar. */
function fitToText(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight + 2}px`;
}
