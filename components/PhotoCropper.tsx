"use client";

import { useCallback, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { ZoomIn, ZoomOut, X } from "lucide-react";

/** Profile and listing photos are shown at this shape everywhere in the portal. */
export const PHOTO_ASPECT = 3 / 2;

/**
 * Frame a photo before it's uploaded: drag to move it, zoom with the slider,
 * and see exactly the area that will be shown. Returns a JPEG of that area.
 */
export function PhotoCropper({
  file, onCancel, onDone, aspect = PHOTO_ASPECT, output, seenBy = "venues",
}: {
  file: File;
  onCancel: () => void;
  onDone: (cropped: Blob) => void;
  aspect?: number;
  /** Exact output size in pixels (e.g. what the app expects); otherwise up to 1500 wide. */
  output?: { width: number; height: number };
  /** Who sees the photo, for the help text. */
  seenBy?: string;
}) {
  const [src] = useState(() => URL.createObjectURL(file));
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const onCropComplete = useCallback((_: Area, px: Area) => setArea(px), []);

  async function save() {
    if (!area) return;
    setBusy(true);
    setError("");
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("unreadable"));
        el.src = src;
      });
      // Exact size if asked for, otherwise at most 1500 wide, keeping the chosen framing
      const scale = Math.min(1, 1500 / area.width);
      const canvas = document.createElement("canvas");
      canvas.width = output?.width ?? Math.round(area.width * scale);
      canvas.height = output?.height ?? Math.round(area.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
      if (!blob) throw new Error("encode failed");
      URL.revokeObjectURL(src);
      onDone(blob);
    } catch {
      setError("Couldn't read that photo. Try a JPG or PNG.");
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden" style={{ background: "var(--card)" }}>
        <div className="flex items-center justify-between px-5 py-3 border-b" style={{ borderColor: "var(--border)" }}>
          <p className="font-semibold" style={{ color: "var(--fg)" }}>Position your photo</p>
          <button type="button" onClick={() => { URL.revokeObjectURL(src); onCancel(); }} className="p-1 rounded-lg hover:bg-gray-100" aria-label="Cancel">
            <X className="w-4 h-4" style={{ color: "var(--muted)" }} />
          </button>
        </div>
        <div className="relative w-full bg-black" style={{ height: 340 }}>
          <Cropper
            image={src}
            crop={crop}
            zoom={zoom}
            minZoom={1}
            maxZoom={4}
            aspect={aspect}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={onCropComplete}
            showGrid
            objectFit="contain"
            style={{ cropAreaStyle: { boxShadow: "0 0 0 9999em rgba(0, 0, 0, 0.6)", border: "2px solid rgba(255,255,255,0.9)" } }}
          />
        </div>
        <div className="px-5 py-4 space-y-3">
          <div className="flex items-center gap-3">
            <ZoomOut className="w-4 h-4 flex-shrink-0" style={{ color: "var(--muted)" }} />
            <input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="flex-1 accent-purple-600" aria-label="Zoom" />
            <ZoomIn className="w-4 h-4 flex-shrink-0" style={{ color: "var(--muted)" }} />
          </div>
          <p className="text-xs" style={{ color: "var(--muted)" }}>Drag the photo to move it and use the slider to zoom. The area inside the white frame is exactly what {seenBy} will see.</p>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { URL.revokeObjectURL(src); onCancel(); }} className="px-4 py-2 rounded-xl text-sm font-medium border" style={{ borderColor: "var(--border)", color: "var(--fg)" }}>Cancel</button>
            <button type="button" onClick={save} disabled={busy || !area} className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-fuchsia-500 hover:opacity-90 disabled:opacity-60">
              {busy ? "Saving…" : "Use this photo"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
