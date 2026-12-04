"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A slowly blinking amber double chevron at the bottom of the glass whenever the active scroll area
 * (.auth-body on the sign-in form, otherwise .atm-content) has more below it. Reaching the bottom clears it.
 */
export default function ScrollHint() {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<number | null>(null);

  useEffect(() => {
    const screen = ref.current?.parentElement;
    if (!screen) return;
    let scroller: HTMLElement | null = null;
    let raf = 0;

    const measure = () => {
      raf = 0;
      if (!scroller) return setPos(null);
      const more = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > 4;
      if (!more) return setPos(null);
      const s = scroller.getBoundingClientRect();
      const p = screen.getBoundingClientRect();
      setPos(s.bottom - p.top);
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    const resizeObs = new ResizeObserver(schedule);

    const attach = () => {
      const next = (screen.querySelector(".auth-body") ?? screen.querySelector(".atm-content")) as HTMLElement | null;
      if (next === scroller) return schedule();
      scroller?.removeEventListener("scroll", schedule);
      resizeObs.disconnect();
      scroller = next;
      if (scroller) {
        scroller.addEventListener("scroll", schedule, { passive: true });
        resizeObs.observe(scroller);
        for (const c of Array.from(scroller.children)) resizeObs.observe(c);
      }
      schedule();
    };

    const mutObs = new MutationObserver(() => {
      // Children may have been added or swapped; re-attach and re-observe them.
      const cur = scroller;
      scroller = null;
      cur?.removeEventListener("scroll", schedule);
      resizeObs.disconnect();
      attach();
    });
    mutObs.observe(screen, { childList: true, subtree: true });
    window.addEventListener("resize", schedule);
    attach();

    return () => {
      mutObs.disconnect();
      resizeObs.disconnect();
      scroller?.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div
      ref={ref}
      className="scroll-hint"
      aria-hidden
      style={pos === null ? { display: "none" } : { top: pos }}
    >
      <svg viewBox="0 0 24 16" width="1.6em" height="1.07em" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square">
        <path d="M3 2l9 6 9-6" />
        <path d="M3 9l9 6 9-6" />
      </svg>
    </div>
  );
}
