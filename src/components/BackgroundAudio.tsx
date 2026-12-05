"use client";

import { useEffect, useRef, useState } from "react";
import { AUDIO_TRACKS as TRACKS, DOORBELL_SOUND } from "@/lib/audio-tracks";
import { nextTrackIndex } from "@/lib/next-track";

const MUTE_KEY = "casher:muted";

/** Music volume (0 to 1). Phone and tablet speakers and headphones sound louder than a laptop at the same level, so touch devices get a lower one. */
const MUSIC_VOLUME_DESKTOP = 0.3;
const MUSIC_VOLUME_TOUCH = 0.1;

/** Turned off for now. Set to true to bring back the random doorbell. */
const DOORBELL_ENABLED = false;

/** The doorbell rings at random, between these many milliseconds after the last ring (or after load). */
const DOORBELL_MIN_MS = 20_000;
const DOORBELL_MAX_MS = 70_000;
/** Doorbell volume relative to the music volume. */
const DOORBELL_BOOST = 1.5;

/** True on phones and tablets (the primary input is a finger), false on a mouse-and-keyboard computer. */
function isTouchDevice() {
  return typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
}

function musicVolume() {
  return isTouchDevice() ? MUSIC_VOLUME_TOUCH : MUSIC_VOLUME_DESKTOP;
}

/** The Web Audio nodes the audio element is routed through, so volume works on iPhones (they ignore audio.volume). */
type Graph = { ctx: AudioContext; music: GainNode; bell: GainNode };

function applyGains(graph: Graph | null, muted: boolean) {
  if (!graph) return;
  graph.music.gain.value = muted ? 0 : musicVolume();
  graph.bell.gain.value = muted ? 0 : Math.min(1, musicVolume() * DOORBELL_BOOST);
}

/** The two boombox speakers in the 1493x2000 photo: centre x, centre y, radius (photo pixels). */
const SPEAKERS = [
  { cx: 295, cy: 628, r: 72 },
  { cx: 25, cy: 628, r: 72 },
];

/**
 * Starts a random track from the beginning on page load, then moves to a random other song from public/audio each time one ends.
 * Muting silences it. It also makes the boombox speakers (or, on phones where the screen covers them, a corner icon) a mute toggle.
 * While the music is playing and not muted, the boombox's tuner display gets a dim glow.
 * Browsers block sound until the visitor interacts, so it falls back to the first click, tap, or keypress.
 * Render inside .atm-stage so the speaker buttons share the photo's coordinate system.
 */
export default function BackgroundAudio() {
  const ref = useRef<HTMLAudioElement>(null);
  const bellRef = useRef<HTMLAudioElement>(null);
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

  // Route the element through a gain node. Safari on iPhone ignores audio.volume, but it honours Web Audio gain.
  useEffect(() => {
    const music = ref.current;
    const bell = bellRef.current;
    if (!music || !bell) return;

    // React may re-run this effect right after cleaning up (Strict Mode); an element can only be wrapped once.
    clearTimeout(closeTimerRef.current);
    if (!graphRef.current) {
      const Ctor: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) {
        return;
      }
      try {
        // Keep playing when the iPhone's silent switch is on, the way an <audio> element does.
        const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
        if (session) session.type = "playback";
        const ctx = new Ctor();
        const musicGain = ctx.createGain();
        const bellGain = ctx.createGain();
        ctx.createMediaElementSource(music).connect(musicGain).connect(ctx.destination);
        ctx.createMediaElementSource(bell).connect(bellGain).connect(ctx.destination);
        graphRef.current = { ctx, music: musicGain, bell: bellGain };
        applyGains(graphRef.current, mutedRef.current);
      } catch (e) {
        graphRef.current = null;
      }
    }
    const graph = graphRef.current;
    if (!graph) return;

    // A context starts suspended until the visitor interacts. iOS (Safari and Chrome) can also suspend or "interrupt" it
    // later, e.g. around a page navigation, so the listeners stay for the life of the page and every tap or key press
    // wakes the context and the music again.
    const events = ["click", "keydown", "touchstart"] as const;
    function resume() {
      if (graph!.ctx.state !== "running") graph!.ctx.resume().catch(() => {});
      const music = ref.current;
      if (music && music.paused && music.src) music.play().catch(() => {});
    }
    events.forEach((e) => document.addEventListener(e, resume));
    // Wake the context as soon as the browser suspends it, and when the tab comes back to the foreground.
    const onState = () => { if (graph!.ctx.state !== "running" && graph!.ctx.state !== "closed") resume(); };
    graph.ctx.addEventListener("statechange", onState);
    document.addEventListener("visibilitychange", onState);
    resume();

    return () => {
      events.forEach((e) => document.removeEventListener(e, resume));
      graph.ctx.removeEventListener("statechange", onState);
      document.removeEventListener("visibilitychange", onState);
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
    if (bellRef.current) bellRef.current.muted = muted;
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

    if (!graphRef.current) audio.volume = musicVolume();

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
    // The sound is only ever muted, never paused, so a pause is the browser's doing (iOS does this); start it again.
    // If the browser refuses without a tap, the listeners above retry on the next tap.
    const onPause = () => {
      setPlaying(false);
      if (!audio.ended) audio.play().catch(() => events.forEach((e) => document.addEventListener(e, tryPlay)));
    };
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

  // Ring the doorbell at random intervals while the music is playing and not muted.
  useEffect(() => {
    const bell = bellRef.current;
    if (!bell || !DOORBELL_ENABLED) return;
    bell.src = DOORBELL_SOUND;
    if (!graphRef.current) bell.volume = Math.min(1, musicVolume() * DOORBELL_BOOST);
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        const music = ref.current;
        if (music && !music.paused && !mutedRef.current) {
          bell.currentTime = 0;
          bell.play().catch(() => {});
        }
        schedule();
      }, DOORBELL_MIN_MS + Math.random() * (DOORBELL_MAX_MS - DOORBELL_MIN_MS));
    };
    schedule();
    return () => {
      clearTimeout(timer);
      bell.pause();
    };
  }, []);

  function toggle() {
    const audio = ref.current;
    // If the browser blocked autoplay, the first press should start the sound rather than mute it.
    if (audio && audio.paused) {
      setMuted(false);
      audio.muted = false;
      applyGains(graphRef.current, false);
      graphRef.current?.ctx.resume().catch(() => {});
      audio.play().catch(() => {});
      return;
    }
    setMuted((m) => !m);
  }

  return (
    <>
      <audio ref={ref} preload="metadata" />
      <audio ref={bellRef} preload="auto" />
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
