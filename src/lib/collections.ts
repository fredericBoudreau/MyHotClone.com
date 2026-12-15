import { useEffect, useSyncExternalStore } from "react";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export type SavedShot = {
  id: string;
  url: string;
  kind: "image" | "video";
  caption: string;
  author: string;
};

export type Board = {
  id: string;
  name: string;
  postIds: string[];
};

type Library = {
  posts: Record<string, SavedShot>;
  boards: Board[];
  likes: string[];
  history: string[];
};

const listeners = new Set<() => void>();
let userKey = "local";
let library = fresh();

function fresh(): Library {
  return { posts: {}, boards: [{ id: "saved", name: "Saved", postIds: [] }], likes: [], history: [] };
}

function storageKey() {
  return `kupidz-boards:${userKey}`;
}

function read(): Library {
  try {
    const raw = window.localStorage.getItem(storageKey());
    if (!raw) return fresh();
    const parsed = JSON.parse(raw) as Library;
    const boards = Array.isArray(parsed.boards) ? parsed.boards : [];
    if (!boards.some((board) => board.id === "saved")) boards.unshift({ id: "saved", name: "Saved", postIds: [] });
    return { posts: parsed.posts ?? {}, boards, likes: parsed.likes ?? [], history: parsed.history ?? [] };
  } catch {
    return fresh();
  }
}

function emit() {
  try {
    window.localStorage.setItem(storageKey(), JSON.stringify(library));
  } catch {
    /* ignore a full store */
  }
  listeners.forEach((listener) => listener());
}

export function subscribeBoards(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getBoards() {
  return library;
}

export function setBoardsUser(id: string | null) {
  const next = id || "local";
  if (next === userKey) return;
  userKey = next;
  library = typeof window === "undefined" ? fresh() : read();
  listeners.forEach((listener) => listener());
}

function remember(post: SavedShot) {
  library = { ...library, posts: { ...library.posts, [post.id]: post } };
}

export function inBoard(boardId: string, postId: string) {
  return library.boards.find((board) => board.id === boardId)?.postIds.includes(postId) ?? false;
}

export function addToBoard(boardId: string, post: SavedShot) {
  remember(post);
  library = {
    ...library,
    boards: library.boards.map((board) =>
      board.id === boardId && !board.postIds.includes(post.id) ? { ...board, postIds: [post.id, ...board.postIds] } : board,
    ),
  };
  emit();
}

export function removeFromBoard(boardId: string, postId: string) {
  library = {
    ...library,
    boards: library.boards.map((board) => (board.id === boardId ? { ...board, postIds: board.postIds.filter((id) => id !== postId) } : board)),
  };
  emit();
}

export function toggleBoard(boardId: string, post: SavedShot) {
  if (inBoard(boardId, post.id)) removeFromBoard(boardId, post.id);
  else addToBoard(boardId, post);
}

export function createBoard(name: string) {
  const title = name.trim();
  if (!title) return "";
  const id = `board-${Date.now()}`;
  library = { ...library, boards: [...library.boards, { id, name: title, postIds: [] }] };
  emit();
  return id;
}

export function recordHistory(post: SavedShot) {
  remember(post);
  library = { ...library, history: [post.id, ...library.history.filter((id) => id !== post.id)].slice(0, 60) };
  emit();
}

export function toggleLike(post: SavedShot) {
  remember(post);
  const on = library.likes.includes(post.id);
  library = { ...library, likes: on ? library.likes.filter((id) => id !== post.id) : [post.id, ...library.likes] };
  emit();
  return !on;
}

export function shotsFor(ids: string[]) {
  return ids.map((id) => library.posts[id]).filter(Boolean);
}

export function useLibrary() {
  const { user } = useCurrentUserState();
  const snapshot = useSyncExternalStore(subscribeBoards, getBoards, getBoards);
  useEffect(() => {
    setBoardsUser(user?.id ?? null);
  }, [user?.id]);
  return snapshot;
}

if (typeof window !== "undefined") library = read();
