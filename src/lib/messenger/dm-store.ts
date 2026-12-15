import { useSyncExternalStore } from "react";
import type { DmInboxItem, DmMessage } from "@/lib/auth/dm";
import { useMessenger } from "./store";

export type DmPeer = { id: string; name: string; username: string; image: string | null };

let inbox: DmInboxItem[] = [];
let active: DmPeer | null = null;
let thread: DmMessage[] = [];
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function publishInbox(rows: DmInboxItem[]) {
  inbox = rows;
  emit();
}

export function publishThread(rows: DmMessage[]) {
  thread = rows;
  emit();
}

export function openDm(peer: DmPeer) {
  active = peer;
  thread = [];
  emit();
  const state = useMessenger.getState();
  state.setCreating(false);
  state.select(null);
  state.setViewing(null);
  state.setNav("chats");
}

export function closeDm() {
  if (!active && thread.length === 0) return;
  active = null;
  thread = [];
  emit();
}

export function useDmInbox() {
  return useSyncExternalStore(subscribe, () => inbox, () => inbox);
}

export function useDmActive() {
  return useSyncExternalStore(subscribe, () => active, () => active);
}

export function useDmThread() {
  return useSyncExternalStore(subscribe, () => thread, () => thread);
}
