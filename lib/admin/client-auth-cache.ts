"use client";

export interface CachedAdminIdentity {
  role: "super_admin" | "organizer" | "scanner" | null;
  username: string;
}

let cachedPromise: Promise<CachedAdminIdentity> | null = null;
let cachedIdentity: CachedAdminIdentity | null = null;

export function getCachedAdminIdentity(): Promise<CachedAdminIdentity> {
  if (cachedIdentity?.role) {
    return Promise.resolve(cachedIdentity);
  }
  if (!cachedPromise) {
    cachedPromise = fetch("/api/admin/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const identity: CachedAdminIdentity = {
          role: data?.role || null,
          username: data?.username || "",
        };
        if (identity.role) {
          cachedIdentity = identity;
        } else {
          cachedPromise = null;
        }
        return identity;
      })
      .catch(() => {
        cachedPromise = null;
        return { role: null, username: "" };
      });
  }
  return cachedPromise;
}

export function clearCachedAdminIdentity(): void {
  cachedPromise = null;
  cachedIdentity = null;
}
