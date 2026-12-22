"use client";

// The user's compare list: up to COMPARE_MAX ZIPs, kept in localStorage so it
// survives reloads and stays in sync across tabs. Backed by a tiny external
// store + useSyncExternalStore, so every component reading it (panel toggle,
// tray, compare view) re-renders together without a context provider.

import { useSyncExternalStore } from "react";

export const COMPARE_MAX = 3;
const KEY = "niq.compare";
const EMPTY: string[] = [];
const isZip = (z: unknown): z is string => typeof z === "string" && /^\d{5}$/.test(z);

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cached: string[] = EMPTY;

function read(): string[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    /* storage blocked (private mode, etc.) — treat as empty */
  }
  // Same raw string -> same array, so useSyncExternalStore sees a stable snapshot.
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cached = Array.isArray(parsed) ? Array.from(new Set(parsed.filter(isZip))).slice(0, COMPARE_MAX) : EMPTY;
  } catch {
    cached = EMPTY;
  }
  return cached;
}

function write(next: string[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore — the list just won't persist */
  }
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  // Another tab changed the list.
  const onStorage = (e: StorageEvent) => e.key === KEY && onChange();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** Replace the whole list (e.g. from a shared ?compare= link). */
export function setCompare(zips: string[]) {
  write(Array.from(new Set(zips.filter(isZip))).slice(0, COMPARE_MAX));
}

/** Add or remove a ZIP. Returns false if it couldn't be added because the list is full. */
export function toggleCompare(zip: string): boolean {
  const cur = read();
  if (cur.includes(zip)) {
    write(cur.filter((z) => z !== zip));
    return true;
  }
  if (cur.length >= COMPARE_MAX) return false;
  write([...cur, zip]);
  return true;
}

export function removeFromCompare(zip: string) {
  write(read().filter((z) => z !== zip));
}

export function clearCompare() {
  write([]);
}

export function useCompare(): string[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
