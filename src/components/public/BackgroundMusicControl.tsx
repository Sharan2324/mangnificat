"use client";

import { useId, useRef, useState } from "react";

export interface PublicMusicConfig {
  configured: boolean;
  audioUrl: string | null;
  title: string | null;
  artist: string | null;
  caption: string | null;
}

export function BackgroundMusicControl({
  config,
}: {
  config: PublicMusicConfig;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const volumeId = useId();
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.5);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function togglePlayback() {
    if (!config.configured || !config.audioUrl || !audioRef.current) {
      return;
    }
    setErrorMsg(null);
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      try {
        audioRef.current.volume = volume;
        await audioRef.current.play();
        setPlaying(true);
      } catch {
        setErrorMsg("Audio playback could not start cleanly on this browser.");
        setPlaying(false);
      }
    }
  }

  function handleVolumeChange(next: number) {
    setVolume(next);
    if (audioRef.current) {
      audioRef.current.volume = next;
    }
  }

  return (
    <aside
      aria-label="Festival background music"
      className="storybook-sans rounded-xl border border-[#C89D54] bg-[#FFF8EB] px-4 py-3 text-sm text-[#1E1B18] shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-[#7F1D1D]">
            Festival Audio Corner
            {config.title ? ` — ${config.title}` : ""}
          </p>
          <p className="text-xs text-[#57534E]">
            {config.configured && config.audioUrl
              ? `${config.artist ? `${config.artist} · ` : ""}Optional music (never autoplayed).`
              : "No audio track configured yet by Admin (optional platform setting: site.background_music). Playback stays off by default."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!config.configured || !config.audioUrl}
            onClick={() => void togglePlayback()}
            className="inline-flex min-h-11 items-center rounded-md border border-[#9B1C1C] bg-[#9B1C1C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7F1D1D] disabled:cursor-not-allowed disabled:border-[#A8A29E] disabled:bg-[#E7E5E4] disabled:text-[#44403C]"
          >
            {playing ? "Pause background music" : "Play background music"}
          </button>

          <div className="flex items-center gap-2">
            <label
              htmlFor={volumeId}
              className="text-xs font-medium text-[#44403C]"
            >
              Volume
            </label>
            <input
              id={volumeId}
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              disabled={!config.configured || !config.audioUrl}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              className="min-h-11 w-24 accent-[#9B1C1C]"
            />
          </div>
        </div>
      </div>

      {config.configured && config.audioUrl && (
        <audio
          ref={audioRef}
          src={config.audioUrl}
          preload="none"
          loop
          onEnded={() => setPlaying(false)}
          className="sr-only"
        />
      )}

      {errorMsg && (
        <p role="alert" className="mt-2 text-xs font-medium text-[#9B1C1C]">
          {errorMsg}
        </p>
      )}
    </aside>
  );
}
