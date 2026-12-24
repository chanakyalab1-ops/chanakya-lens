"use client";
import { useCallback, useSyncExternalStore } from "react";
import { FOLLOW_KEY, parseFollows, toggleFollow } from "./follows";

const listeners = new Set<() => void>();
let cacheRaw: string | null | undefined;
let cacheVal: string[] = [];
const EMPTY: string[] = [];

function read(): string[] {
  try {
    const raw = window.localStorage.getItem(FOLLOW_KEY);
    if (raw !== cacheRaw) { cacheRaw = raw; cacheVal = parseFollows(raw); }
    return cacheVal;
  } catch {
    return EMPTY;
  }
}
function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => { listeners.delete(cb); window.removeEventListener("storage", cb); };
}

export function useFollows(): { follows: string[]; toggle: (slug: string) => void } {
  const follows = useSyncExternalStore(subscribe, read, () => EMPTY);
  const toggle = useCallback((slug: string) => {
    try { window.localStorage.setItem(FOLLOW_KEY, JSON.stringify(toggleFollow(read(), slug))); } catch {}
    listeners.forEach((l) => l());
  }, []);
  return { follows, toggle };
}
