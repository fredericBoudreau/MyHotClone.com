import { useSyncExternalStore } from "react";

export type MediaShot = { src: string; kind: "image" | "video" };

let current: MediaShot | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function openMedia(src: string, kind: "image" | "video" = "image") {
  current = { src, kind };
  emit();
}

export function closeMedia() {
  current = null;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useMedia() {
  return useSyncExternalStore(subscribe, () => current, () => current);
}
