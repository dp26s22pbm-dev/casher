"use client";
import { useEffect, useState } from "react";

// Rendered in the browser so deadlines show in the viewer's own timezone.
export default function LocalTime({ iso, dateOnly = false }: { iso: string; dateOnly?: boolean }) {
  const [text, setText] = useState("");
  useEffect(() => {
    setText(new Date(iso).toLocaleString(undefined, dateOnly ? { dateStyle: "medium" } : { dateStyle: "medium", timeStyle: "short" }));
  }, [iso, dateOnly]);
  return <time dateTime={iso}>{text}</time>;
}
