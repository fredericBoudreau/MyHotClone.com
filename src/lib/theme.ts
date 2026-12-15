const KEY = "kupidz-theme";

export type Theme = "light" | "dark";

const listeners = new Set<() => void>();

export function getTheme(): Theme {
  if (typeof window === "undefined") return "light";
  const saved = window.localStorage.getItem(KEY);
  if (saved === "dark" || saved === "light") return saved;
  const match = document.cookie.match(/(?:^|; )kupidz-theme=(light|dark)/);
  return match?.[1] === "light" ? "light" : "dark";
}

export function applyTheme(theme: Theme) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", theme === "dark");
}

let hold: Theme | null = null;

export function setTheme(theme: Theme) {
  hold = theme;
  window.localStorage.setItem(KEY, theme);
  document.cookie = `kupidz-theme=${theme}; path=/; max-age=31536000; samesite=lax`;
  applyTheme(theme);
  listeners.forEach((listener) => listener());
}

export function acceptServerTheme(theme: Theme | null) {
  if (theme !== "dark" && theme !== "light") return;
  if (hold && hold !== theme) return;
  hold = null;
  if (getTheme() !== theme) setTheme(theme);
}

export type AppColor = "orange" | "red" | "blue" | "green";

const COLOR_KEY = "kupidz-app";

export function getAppColor(): AppColor {
  if (typeof window === "undefined") return "orange";
  const saved = window.localStorage.getItem(COLOR_KEY);
  if (saved === "red" || saved === "blue" || saved === "green" || saved === "orange") return saved;
  return "orange";
}

export function applyAppColor(color: AppColor) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.app = color;
}

export function setAppColor(color: AppColor) {
  window.localStorage.setItem(COLOR_KEY, color);
  applyAppColor(color);
  listeners.forEach((listener) => listener());
}

export function subscribeTheme(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

if (typeof window !== "undefined") {
  applyTheme(getTheme());
  applyAppColor(getAppColor());
}
