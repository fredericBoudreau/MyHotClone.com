export const ADMIN_LOGINS = [
  { login: "admin", email: "admin@kupidz.com" },
  { login: "admin1", email: "admin1@kupidz.com" },
] as const;

export function adminEmail(input: string) {
  const value = input.trim().toLowerCase();
  return ADMIN_LOGINS.find((admin) => admin.login === value || admin.email === value)?.email ?? input.trim().toLowerCase();
}
