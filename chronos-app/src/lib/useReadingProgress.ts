"use client";

import { useMemo, useSyncExternalStore } from "react";

type SavedProgress = { completed: string[]; updatedAt: string };
const storageKey = "chronos:reading-progress:v1";
const emptyProgress = JSON.stringify({ completed: [], updatedAt: "" });

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("chronos:progress", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("chronos:progress", callback);
  };
}

function getSnapshot() {
  try { return localStorage.getItem(storageKey) ?? emptyProgress; }
  catch { return emptyProgress; }
}
const getServerSnapshot = () => emptyProgress;

export function useReadingProgress() {
  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const saved = useMemo(() => {
    try {
      const parsed = JSON.parse(raw) as Partial<SavedProgress>;
      if (Array.isArray(parsed.completed) && parsed.completed.every((item) => typeof item === "string")) {
        return { completed: parsed.completed, updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "" };
      }
    } catch { /* Progresul ramane disponibil in sesiunea curenta. */ }
    return { completed: [], updatedAt: "" };
  }, [raw]);

  const completed = useMemo(() => new Set(saved.completed), [saved.completed]);
  function toggle(key: string) {
    const next = new Set(saved.completed);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    const value = { completed: [...next], updatedAt: new Date().toISOString() };
    try {
      localStorage.setItem(storageKey, JSON.stringify(value));
      window.dispatchEvent(new Event("chronos:progress"));
    } catch { /* Spatiul de stocare poate fi indisponibil. */ }
  }

  return { completed, toggle };
}
