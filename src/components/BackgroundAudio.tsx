"use client";

import { useEffect, useRef, useState } from "react";
import { AUDIO_TRACKS as TRACKS } from "@/lib/audio-tracks";
import { nextTrackIndex } from "@/lib/next-track";

const MUTE_KEY = "casher:muted";

/** The looping store ambience (public/sfx), played under the music. It is not part of the song playlist. */
const AMBIENCE = "/sfx/store-ambience.mp3";

/** Volumes (0 to 1). The music and the store ambience are set separately. */
const MUSIC_VOLUME = 0.18;
const AMBIENCE_VOLUME = 0.5;

/** The Web Audio nodes the two audio elements are routed through, so volume works on iPhones (they ignore audio.volume). */
type Graph = { ctx: AudioContext; music: GainNode; ambience: GainNode };

function applyGains(graph: Graph | null, muted: boolean) {
  if (!graph) return;
  graph.music.gain.value = muted ? 0 : MUSIC_VOLUME;
  graph.ambience.gain.value = muted ? 0 : AMBIENCE_VOLUME;
}

/** The two boombox speakers in the 1493x2000 photo: centre x, centre y, radius (photo pixels). */
const SPEAKERS = [
  { cx: 295, cy: 628, r: 72 },
  { cx: 25, cy: 628, r: 72 },
];

/**
 * Starts a random track from the beginning on page load, then moves to a random other song from public/audio each time one ends.
 * A recording of a convenience store (public/sfx) loops underneath the whole time. Muting silences both. It also makes the boombox speakers (or, on phones where the screen covers them, a corner icon) a mute toggle.
 * While the music is playing and not muted, the boombox's tuner display gets a dim glow.
 * Browsers block sound until the visitor interacts, so it falls back to the first click, tap, or keypress.
 * Render inside .atm-stage so the speaker buttons share the photo's coordinate system.
 */
export default function BackgroundAudio() {
  const ref = useRef<HTMLAudioElement>(null);
  const ambienceRef = useRef<HTMLAudioElement>(null);
  const graphRef = useRef<Graph | null>(null);
  const mutedRef = useRef(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [muted, setMuted] = useState(false);
  // True while the music element is actually playing (autoplay may be blocked until the first interaction).
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(MUTE_KEY) === "1") setMuted(true);
    } catch {}
  }, []);

  // Route both elements through gain nodes. Safari on iPhone ignores audio.volume, but it honours Web Audio gain.
  useEffect(() => {
    const music = ref.current;
    const ambience = ambienceRef.current;
    if (!music || !ambience) return;

    // React may re-run this effect right after cleaning up (Strict Mode); an element can only be wrapped once.
    clearTimeout(closeTimerRef.current);
    if (!graphRef.current) {
      const Ctor: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try {
        // Keep playing when the iPhone's silent switch is on, the way an <audio> element does.
        const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
        if (session) session.type = "playback";
        const ctx = new Ctor();
        const musicGain = ctx.createGain();
        const ambienceGain = ctx.createGain();
        ctx.createMediaElementSource(music).connect(musicGain).connect(ctx.destination);
        ctx.createMediaElementSource(ambience).connect(ambienceGain).connect(ctx.destination);
        graphRef.current = { ctx, music: musicGain, ambience: ambienceGain };
        applyGains(graphRef.current, mutedRef.current);
      } catch {
        graphRef.current = null;
      }
    }
    const graph = graphRef.current;
    if (!graph) return;

    // A context starts suspended until the visitor interacts.
    const events = ["click", "keydown", "touchstart"] as const;
    const removeListeners = () => events.forEach((e) => document.removeEventListener(e, resume));
    function resume() {
      graph!.ctx.resume().then(() => graph!.ctx.state === "running" && removeListeners()).catch(() => {});
    }
    events.forEach((e) => document.addEventListener(e, resume));
    resume();

    return () => {
      removeListeners();
      closeTimerRef.current = setTimeout(() => {
        graph.ctx.close().catch(() => {});
        if (graphRef.current === graph) graphRef.current = null;
      }, 0);
    };
  }, []);

  useEffect(() => {
    mutedRef.current = muted;
    applyGains(graphRef.current, muted);
    if (ref.current) ref.current.muted = muted;
    if (ambienceRef.current) ambienceRef.current.muted = muted;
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

    if (TRACKS.length === 0) return;

    if (!graphRef.current) audio.volume = MUSIC_VOLUME;

    let index = Math.floor(Math.random() * TRACKS.length);
    let failures = 0;
    audio.src = TRACKS[index];
    audio.loop = TRACKS.length === 1;

    // When a track ends, move to a random other song.
    const next = () => {
      index = nextTrackIndex(index, TRACKS.length);
      audio.src = TRACKS[index];
      audio.play().catch(() => events.forEach((e) => document.addEventListener(e, tryPlay)));
    };
    const onEnded = () => {
      failures = 0;
      next();
    };
    // A file that won't load is skipped, unless every file has failed in a row.
    const onError = () => {
      if (++failures < TRACKS.length) next();
    };
    const onPlaying = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("pause", onPause);

    audio.play().catch(() => events.forEach((e) => document.addEventListener(e, tryPlay)));

    return () => {
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("pause", onPause);
      removeListeners();
      audio.pause();
    };
  }, []);

  // The store ambience loops for as long as the page is open.
  useEffect(() => {
    const ambience = ambienceRef.current;
    if (!ambience) return;

    const events = ["click", "keydown", "touchstart"] as const;
    const removeListeners = () => events.forEach((e) => document.removeEventListener(e, tryPlay));
    function tryPlay() {
      ambience!.play().then(removeListeners).catch(() => {});
    }

    ambience.src = AMBIENCE;
    ambience.loop = true;
    if (!graphRef.current) ambience.volume = AMBIENCE_VOLUME;
    ambience.play().catch(() => events.forEach((e) => document.addEventListener(e, tryPlay)));

    return () => {
      removeListeners();
      ambience.pause();
    };
  }, []);

  function toggle() {
    const audio = ref.current;
    const ambience = ambienceRef.current;
    // If the browser blocked autoplay, the first press should start the sound rather than mute it.
    if ((audio && audio.paused) || (ambience && ambience.paused)) {
      setMuted(false);
      if (audio) audio.muted = false;
      if (ambience) ambience.muted = false;
      applyGains(graphRef.current, false);
      graphRef.current?.ctx.resume().catch(() => {});
      audio?.play().catch(() => {});
      ambience?.play().catch(() => {});
      return;
    }
    setMuted((m) => !m);
  }

  return (
    <>
      <audio ref={ref} preload="metadata" />
      <audio ref={ambienceRef} preload="auto" />
      <div className="atm-radio-glow" data-on={playing && !muted} aria-hidden />
      <button
        type="button"
        className="atm-mute-icon"
        data-muted={muted}
        aria-label={muted ? "Turn sound on" : "Mute sound"}
        aria-pressed={muted}
        onClick={toggle}
      >
        <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M9 18V6l10-2v12" />
          <circle cx="6.5" cy="18" r="2.5" fill="currentColor" />
          <circle cx="16.5" cy="16" r="2.5" fill="currentColor" />
          {muted && <path d="M3 21 21 3" stroke="rgba(255, 90, 90, 0.95)" />}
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
