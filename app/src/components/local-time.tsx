"use client";
import { useSyncExternalStore } from "react";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Built by hand, not with Intl: Node and the browser ship different ICU data (one puts a narrow
 * no-break space before "AM"), and any difference in the first render breaks hydration.
 */
function utcText(iso: string, short: boolean): string {
  const d = new Date(iso);
  const h = d.getUTCHours();
  const time = `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  const date = `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
  return short ? `${date}, ${time} UTC` : `${date}, ${d.getUTCFullYear()}, ${time} UTC`;
}

const localOptions = {
  long: { dateStyle: "medium", timeStyle: "short" },
  short: { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

const noSubscribe = () => () => {};

/** Shows UTC in the server render and during hydration, then the viewer's own time zone. */
export function LocalTime({ iso, short = false }: { iso: string; short?: boolean }) {
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  const text = hydrated ? new Date(iso).toLocaleString("en-US", localOptions[short ? "short" : "long"]) : utcText(iso, short);
  return <time dateTime={iso}>{text}</time>;
}
