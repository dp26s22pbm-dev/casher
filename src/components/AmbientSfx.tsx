"use client";

import { useEffect, useRef } from "react";
import { nextDoorVariant, nextEvent, nextWait, registerGap, walkGap, type SfxEvent } from "@/lib/sfx-schedule";
import { playDoorChime, playRegisterClose, playRegisterOpen } from "@/lib/sfx-synth";

/** Effects sit under the music so they read as room sounds, not alerts. */
const MASTER_LEVEL = 0.5;

/**
 * Plays bodega sounds (the door bell, the cash register opening and closing) at random moments over the music.
 * Renders nothing. Sounds are skipped while muted, or while the browser still blocks audio before the first interaction.
 */
export default function AmbientSfx({ muted }: { muted: boolean }) {
  const mutedRef = useRef(muted);
  const masterRef = useRef<GainNode | null>(null);

  useEffect(() => {
    mutedRef.current = muted;
    if (masterRef.current) masterRef.current.gain.value = muted ? 0 : MASTER_LEVEL;
  }, [muted]);

  useEffect(() => {
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;

    const ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = mutedRef.current ? 0 : MASTER_LEVEL;
    master.connect(ctx.destination);
    masterRef.current = master;

    const events = ["click", "keydown", "touchstart"] as const;
    const removeListeners = () => events.forEach((e) => document.removeEventListener(e, resume));
    function resume() {
      ctx.resume().then(removeListeners).catch(() => {});
    }
    events.forEach((e) => document.addEventListener(e, resume));

    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (fn: () => void, ms: number) => {
      const id = setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
    };

    let lastEvent: SfxEvent | null = null;
    let lastDoor: number | null = null;
    /** Don't start a new event while a register sequence is still waiting to close its drawer. */
    let busy = false;

    const door = () => {
      lastDoor = nextDoorVariant(lastDoor);
      playDoorChime(ctx, master, lastDoor);
    };
    const register = () => {
      busy = true;
      playRegisterOpen(ctx, master);
      later(() => {
        playRegisterClose(ctx, master);
        busy = false;
      }, registerGap());
    };

    const tick = () => {
      later(tick, nextWait());
      if (busy || mutedRef.current || ctx.state !== "running") return;
      const event = nextEvent(lastEvent);
      lastEvent = event;
      if (event === "door") door();
      else if (event === "register") register();
      else {
        door();
        busy = true;
        later(register, walkGap());
      }
    };
    later(tick, nextWait());

    return () => {
      timers.forEach(clearTimeout);
      timers.clear();
      removeListeners();
      masterRef.current = null;
      ctx.close().catch(() => {});
    };
  }, []);

  return null;
}
