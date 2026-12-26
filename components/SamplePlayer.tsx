"use client";

import { useState } from "react";

/**
 * Plays a performer's music sample. If the browser can't play the file (an
 * AIFF in Chrome, say), it says so instead of showing a dead player.
 */
export function SamplePlayer({ url, compact = false }: { url: string; compact?: boolean }) {
  const [failed, setFailed] = useState(false);
  const ext = url.split("?")[0].split(".").pop()?.toUpperCase() ?? "";

  if (failed) {
    return (
      <p className="text-xs rounded-lg px-3 py-2 bg-amber-50 text-amber-800">
        This browser can&apos;t play this {ext ? `${ext} ` : ""}file.{" "}
        <a href={url} target="_blank" rel="noreferrer" className="underline font-medium">Open it directly</a>
        {" "}or upload it as an MP3 so every browser can play it.
      </p>
    );
  }

  return (
    <audio
      controls
      preload="metadata"
      src={url}
      onError={() => setFailed(true)}
      className={compact ? "w-full h-9" : "w-full"}
    />
  );
}
