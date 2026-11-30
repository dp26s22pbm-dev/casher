"use client";

import { useEffect, useRef } from "react";

const TRACKS = ["/audio/Automatic_radio.mp3"];

/** Plays a random track from a random point on page load. Browsers block sound until the visitor interacts, so it falls back to the first click, tap, or keypress. */
export default function BackgroundAudio() {
  const ref = useRef<HTMLAudioElement>(null);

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

  return <audio ref={ref} preload="metadata" />;
}
