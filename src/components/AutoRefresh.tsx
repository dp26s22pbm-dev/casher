"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

const MAX_TIMEOUT = 2_000_000_000; // setTimeout overflows past ~24.8 days
const RETRY_MS = 5_000;

/**
 * The dashboard settles missed goals when it loads, so an open page goes stale
 * when a deadline passes. This reloads the server data just after the next
 * deadline, retries every few seconds while a passed goal is still active
 * (clock skew), and reloads when the tab becomes visible again.
 */
export default function AutoRefresh({ deadlines }: { deadlines: string[] }) {
  const router = useRouter();
  const key = deadlines.join(",");

  useEffect(() => {
    if (!key) return;
    const next = Math.min(...key.split(",").map((d) => new Date(d).getTime()));
    const delay = Math.min(Math.max(next - Date.now() + 1_500, RETRY_MS), MAX_TIMEOUT);
    const id = setTimeout(() => router.refresh(), delay);
    return () => clearTimeout(id);
  }, [key, router]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);

  return null;
}
