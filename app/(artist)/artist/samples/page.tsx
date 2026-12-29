"use client";

import { useEffect, useState } from "react";
import { upload } from "@vercel/blob/client";
import { Trash2, Upload, Music } from "lucide-react";
import { MAX_SAMPLES_PER_ARTIST, MAX_SAMPLE_BYTES, SAMPLE_EXTENSIONS } from "@/lib/constants";
import { TypeStyleSelect } from "@/components/StylePicker";

const EXT_TYPES: Record<string, string> = {
  mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", aac: "audio/aac", aif: "audio/aiff", aiff: "audio/aiff",
  flac: "audio/flac", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", webm: "audio/webm", mp4: "audio/mp4",
};
import { PageHeader, Card, Label, Alert, Spinner, inputCls, inputStyle, primaryBtn } from "@/components/ui";
import { SamplePlayer } from "@/components/SamplePlayer";

type Sample = { id: string; title: string; genre: string | null; url: string };

export default function SamplesPage() {
  const [samples, setSamples] = useState<Sample[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState("");
  const [sampleType, setSampleType] = useState("");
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
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (ext === "m4p") {
      return setError("This is a copy-protected song bought from the iTunes Store (.m4p). It can't be played on the web, and only material you own the rights to can be uploaded. Upload your own recording as an MP3 or M4A instead.");
    }
    const looksLikeAudio = file.type.startsWith("audio/") || SAMPLE_EXTENSIONS.includes(ext);
    if (!looksLikeAudio) return setError("Choose an audio file (MP3, WAV, M4A, AIFF or FLAC).");
    if (file.size > MAX_SAMPLE_BYTES) return setError(`Files must be under ${MAX_SAMPLE_BYTES / 1024 / 1024} MB. Trim it to a short clip.`);

    setBusy(true);
    setError("");
    setProgress(0);
    try {
      // Some browsers report no type (or an odd one) for audio files, which the
      // upload service then rejects. Fall back to a type based on the extension.
      const contentType = file.type.startsWith("audio/") ? file.type : (EXT_TYPES[ext] ?? "audio/mpeg");
      const blob = await upload(`samples/${Date.now()}.${ext || "mp3"}`, file, {
        access: "public",
        contentType,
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
      console.error("Sample upload failed", err);
      setError(err instanceof Error && err.message ? `Upload failed: ${err.message}` : "Upload failed. Please try again.");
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
        title="Audio samples"
        subtitle={`Short audio clips venues can play before booking you: a song, a few minutes of your set, a comedy bit. Up to ${MAX_SAMPLES_PER_ARTIST} samples, ${MAX_SAMPLE_BYTES / 1024 / 1024} MB each.`}
      />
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
            <SamplePlayer url={s.url} />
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
            <div className="grid grid-cols-2 gap-3">
            <TypeStyleSelect
              type={sampleType}
              style={genre}
              onChange={({ type, style }) => { setSampleType(type); setGenre(style); }}
              anyLabel="Select…"
              selectCls={inputCls}
              selectStyle={inputStyle}
              labels={(t) => <Label>{t}</Label>}
            />
            </div>
            <div>
              <Label>Audio file *</Label>
              {/* The browser's own "Choose file" control was easy to miss, so the
                  real input is hidden and this large box opens the file picker. */}
              <label
                className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center cursor-pointer hover:border-purple-400 hover:bg-purple-50/40 transition-colors"
                style={{ borderColor: file ? "#a855f7" : "var(--border)" }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) { setFile(f); setError(""); } }}
              >
                <input
                  key={fileKey}
                  type="file"
                  accept=".mp3,.wav,.m4a,.aac,.aif,.aiff,.flac,.ogg,audio/mpeg,audio/wav,audio/x-m4a,audio/aac,audio/aiff,audio/flac,audio/ogg"
                  className="sr-only"
                  onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(""); }}
                />
                <Music className="w-7 h-7 text-purple-500" />
                {file ? (
                  <>
                    <span className="text-sm font-semibold" style={{ color: "var(--fg)" }}>{file.name}</span>
                    <span className="text-xs" style={{ color: "var(--muted)" }}>{(file.size / 1024 / 1024).toFixed(1)} MB · click to choose a different file</span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold text-purple-700 bg-purple-100">
                      <Upload className="w-4 h-4" /> Choose audio file
                    </span>
                    <span className="text-xs" style={{ color: "var(--muted)" }}>or drag it here · MP3, WAV, M4A, AIFF or FLAC, up to {MAX_SAMPLE_BYTES / 1024 / 1024} MB</span>
                  </>
                )}
              </label>
            </div>
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              Only upload material you own or have the rights to share, as you agreed when you signed up.
            </p>
            {/* Shown right by the button: at the top of the page it was off-screen
                and the button looked like it did nothing. */}
            {error && <Alert kind="error">{error}</Alert>}
            {!busy && (!title.trim() || !file) && (
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                {!title.trim() && !file ? "Add a title and choose an audio file to upload." : !title.trim() ? "Add a title to upload." : "Choose an audio file to upload."}
              </p>
            )}
            <button type="submit" disabled={busy} className={primaryBtn}>
              <Upload className="w-4 h-4" /> {busy ? `Uploading… ${progress}%` : "Upload sample"}
            </button>
          </form>
        </Card>
      )}
    </div>
  );
}
