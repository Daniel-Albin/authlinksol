"use client";
import { useEffect, useState } from "react";

const format = (iso: string, timeZone?: string) =>
  new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone });

/** Renders in UTC on the server, then switches to the viewer's own time zone. */
export function LocalTime({ iso }: { iso: string }) {
  const [text, setText] = useState(() => `${format(iso, "UTC")} UTC`);
  useEffect(() => setText(format(iso)), [iso]);
  return <time dateTime={iso}>{text}</time>;
}
