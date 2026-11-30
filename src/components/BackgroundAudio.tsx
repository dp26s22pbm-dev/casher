"use client";

import { useEffect, useRef, useState } from "react";

const TRACKS = ["/audio/Automatic_radio.mp3"];
const MUTE_KEY = "casher:muted";

/** The two boombox speakers in the 1493x2000 photo: centre x, centre y, radius (photo pixels). */
const SPEAKERS = [
  { cx: 295, cy: 628, r: 72 },
  { cx: 25, cy: 628, r: 72 },
];

/**
 * Plays a random track from a random point on page load, and makes the boombox speakers (or, on phones where the screen covers them, a corner icon) a mute toggle.
 * Browsers block sound until the visitor interacts, so it falls back to the first click, tap, or keypress.
 * Render inside .atm-stage so the speaker buttons share the photo's coordinate system.
 */
export default function BackgroundAudio() {
  const ref = useRef<HTMLAudioElement>(null);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(MUTE_KEY) === "1") setMuted(true);
    } catch {}
  }, []);

  useEffect(() => {
    if (ref.current) ref.current.muted = muted;
    try {
      localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    } catch {}
  }, [muted]);

  useEffect(() => {
    const audio = ref.current;
    if (!audio) return;

    const events = ["click", "keydown", "touchstart"] as const;
    const removeListeners = () => events.forEach((e) => document.removeEventListener(e, tryPlay));
    function tryPlay() {
      audio!.play().then(removeListeners).catch(() => {});
    }

    audio.src = TRACKS[Math.floor(Math.random() * TRACKS.length)];
    audio.loop = true;

    const onReady = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = Math.random() * Math.max(audio.duration - 10, 0);
      }
      audio.play().catch(() => events.forEach((e) => document.addEventListener(e, tryPlay)));
    };

    if (audio.readyState >= 1) onReady();
    else audio.addEventListener("loadedmetadata", onReady, { once: true });

    return () => {
      audio.removeEventListener("loadedmetadata", onReady);
      removeListeners();
      audio.pause();
    };
  }, []);

  function toggle() {
    const audio = ref.current;
    // If the browser blocked autoplay, the first press should start the music rather than mute it.
    if (audio && audio.paused) {
      setMuted(false);
      audio.muted = false;
      audio.play().catch(() => {});
      return;
    }
    setMuted((m) => !m);
  }

  return (
    <>
      <audio ref={ref} preload="metadata" />
      <button
        type="button"
        className="atm-mute-icon"
        data-muted={muted}
        aria-label={muted ? "Turn sound on" : "Mute sound"}
        aria-pressed={muted}
        onClick={toggle}
      >
        <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" />
          {muted ? (
            <path d="m16 9 5 6m0-6-5 6" />
          ) : (
            <>
              <path d="M15.5 8.5a5 5 0 0 1 0 7" />
              <path d="M18.5 5.5a9 9 0 0 1 0 13" />
            </>
          )}
        </svg>
      </button>
      {SPEAKERS.map((s, i) => (
        <button
          key={i}
          type="button"
          className="atm-speaker"
          data-muted={muted}
          aria-label={muted ? "Turn sound on" : "Mute sound"}
          aria-pressed={muted}
          title={muted ? "Sound off (click to turn on)" : "Sound on (click to mute)"}
          onClick={toggle}
          style={{
            left: `calc(50% + ${s.cx - s.r - 772.5} * var(--u))`,
            top: `calc(50% + ${s.cy - s.r - 820} * var(--u))`,
            width: `calc(${s.r * 2} * var(--u))`,
            height: `calc(${s.r * 2} * var(--u))`,
          }}
        />
      ))}
    </>
  );
}
