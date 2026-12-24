"use client";

import { useEffect, useState } from "react";
import { upload } from "@vercel/blob/client";
import { Trash2, Upload } from "lucide-react";
import { MUSIC_GENRES, MAX_SAMPLES_PER_ARTIST, MAX_SAMPLE_BYTES } from "@/lib/constants";
import { PageHeader, Card, Label, Alert, Spinner, inputCls, inputStyle, primaryBtn } from "@/components/ui";

type Sample = { id: string; title: string; genre: string | null; url: string };

export default function SamplesPage() {
  const [samples, setSamples] = useState<Sample[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [fileKey, setFileKey] = useState(0); // bump to reset the file picker

  async function load() {
    const res = await fetch("/api/artist/samples");
    if (res.ok) setSamples(await res.json());
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  const full = samples.length >= MAX_SAMPLES_PER_ARTIST;

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !title.trim()) return setError("Add a title and choose an audio file.");
    if (!file.type.startsWith("audio/")) return setError("Choose an audio file (MP3, WAV or M4A).");
    if (file.size > MAX_SAMPLE_BYTES) return setError(`Files must be under ${MAX_SAMPLE_BYTES / 1024 / 1024} MB. Trim it to a short clip.`);

    setBusy(true);
    setError("");
    setProgress(0);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "mp3";
      const blob = await upload(`samples/${Date.now()}.${ext}`, file, {
        access: "public",
        handleUploadUrl: "/api/artist/samples/upload",
        onUploadProgress: ({ percentage }) => setProgress(Math.round(percentage)),
      });
      const res = await fetch("/api/artist/samples", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, genre, url: blob.url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSamples((s) => [...s, data]);
      setTitle("");
      setGenre("");
      setFile(null);
      setFileKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed. Please try again.");
    }
    setBusy(false);
  }

  async function remove(id: string) {
    if (!confirm("Delete this sample?")) return;
    const res = await fetch(`/api/artist/samples?id=${id}`, { method: "DELETE" });
    if (res.ok) setSamples((s) => s.filter((x) => x.id !== id));
  }

  if (loading) return <Spinner />;

  return (
    <div className="p-8 max-w-2xl mx-auto">
      <PageHeader
        title="Music samples"
        subtitle={`Short clips venues can play before booking you. Up to ${MAX_SAMPLES_PER_ARTIST} samples, ${MAX_SAMPLE_BYTES / 1024 / 1024} MB each.`}
      />
      {error && <Alert kind="error">{error}</Alert>}

      {samples.length === 0 ? (
        <Card><p className="text-sm" style={{ color: "var(--muted)" }}>No samples yet. Venues are much more likely to book an act they can hear, so add your best 1–3 minutes first.</p></Card>
      ) : (
        samples.map((s) => (
          <Card key={s.id}>
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="min-w-0">
                <p className="font-semibold truncate" style={{ color: "var(--fg)" }}>{s.title}</p>
                {s.genre && <p className="text-xs" style={{ color: "var(--muted)" }}>{s.genre}</p>}
              </div>
              <button onClick={() => remove(s.id)} title="Delete sample" className="p-2 rounded-lg border border-red-200 text-red-500 hover:bg-red-50">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <audio controls preload="none" src={s.url} className="w-full" />
          </Card>
        ))
      )}

      {!full && (
        <Card>
          <h2 className="font-semibold mb-4" style={{ color: "var(--fg)" }}>Add a sample</h2>
          <form onSubmit={handleUpload} className="space-y-4">
            <div>
              <Label>Title *</Label>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Live at the Blue Note (excerpt)" className={inputCls} style={inputStyle} />
            </div>
            <div>
              <Label>Genre</Label>
              <select value={genre} onChange={(e) => setGenre(e.target.value)} className={inputCls} style={inputStyle}>
                <option value="">Select…</option>
                {MUSIC_GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div>
              <Label>Audio file *</Label>
              <input key={fileKey} type="file" accept="audio/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm" style={{ color: "var(--fg)" }} />
            </div>
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              Only upload music you own or have the rights to share, as you agreed when you signed up.
            </p>
            <button type="submit" disabled={busy} className={primaryBtn}>
              <Upload className="w-4 h-4" /> {busy ? `Uploading… ${progress}%` : "Upload sample"}
            </button>
          </form>
        </Card>
      )}
    </div>
  );
}
