"use client";

import { useSyncExternalStore } from "react";

const updatedAt = process.env.NEXT_PUBLIC_SITE_UPDATED_AT;

export function LastUpdated() {
  const isClient = useSyncExternalStore(() => () => {}, () => true, () => false);
  if (!isClient || !updatedAt) return null;

    const date = new Date(updatedAt);
    if (Number.isNaN(date.getTime())) return null;
    const day = date.getDate();
    const suffix = day % 100 >= 11 && day % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[day % 10] ?? "th");
    const display = {
      date: `${date.toLocaleString("en-US", { month: "long" })} ${day}${suffix}, ${date.getFullYear()}`,
      time: date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit", timeZoneName: "short" }),
    };
  return <p className="last-updated">Last updated on<br /><time dateTime={updatedAt}>{display.date}<br />{display.time}</time></p>;
}
