import { timingSafeEqualStr } from "@/lib/security/webhook-auth";

export const ADMIN_COOKIE_NAME = "aws_sbg_admin_session";

export type AdminRole = "super_admin" | "organizer" | "scanner";

export interface AdminSession {
  adminId?: string | null;
  username: string;
  role: AdminRole;
  iat: number;
  exp: number;
}

export interface ScannerQuickLoginPayload {
  purpose: "scanner_quick_login";
  adminId?: string | null;
  username: string;
  role: "scanner";
  iat: number;
  exp: number;
}

let ephemeralNonProdSecret: string | null = null;

function getSecretKey(): string {
  const configured = process.env.ADMIN_SESSION_SECRET?.trim();
  if (configured) {
    return configured;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("ADMIN_SESSION_SECRET environment variable must be configured in production.");
  }

  // Generate an ephemeral per-process secret for local dev / unit tests when env is unset
  if (!ephemeralNonProdSecret) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    ephemeralNonProdSecret = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return ephemeralNonProdSecret;
}

async function importHmacKey(usage: "sign" | "verify") {
  const encoder = new TextEncoder();
  return await crypto.subtle.importKey(
    "raw",
    encoder.encode(getSecretKey()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    [usage]
  );
}

async function signHmacPayload(payload: object): Promise<string> {
  const payloadBase64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const key = await importHmacKey("sign");
  const signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payloadBase64)
  );
  const signatureBase64 = Buffer.from(signatureBuffer).toString("base64url");
  return `${payloadBase64}.${signatureBase64}`;
}

async function verifyHmacPayload<T extends { exp?: number }>(
  token: string | undefined | null
): Promise<T | null> {
  if (!token || typeof token !== "string" || !token.includes(".")) {
    return null;
  }
  try {
    const [payloadBase64, signatureBase64] = token.split(".");
    if (!payloadBase64 || !signatureBase64) return null;

    const key = await importHmacKey("verify");
    const signatureBytes = Buffer.from(signatureBase64, "base64url");
    const isValid = await crypto.subtle.verify(
      "HMAC",
      key,
      signatureBytes,
      new TextEncoder().encode(payloadBase64)
    );
    if (!isValid) return null;

    const payload: T = JSON.parse(Buffer.from(payloadBase64, "base64url").toString("utf-8"));
    if (!payload || !payload.exp || Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

// Cryptographic HMAC token with role payload using Web Crypto API
export async function signAdminSession(
  username: string,
  role: AdminRole,
  adminId?: string | null,
  ttlMs = 7 * 24 * 60 * 60 * 1000
): Promise<string> {
  const payload: AdminSession = {
    adminId: adminId || null,
    username,
    role,
    iat: Date.now(),
    exp: Date.now() + ttlMs,
  };
  return await signHmacPayload(payload);
}

export async function getAdminSession(token: string | undefined | null): Promise<AdminSession | null> {
  return await verifyHmacPayload<AdminSession>(token);
}

/**
 * Generates a signed, expiring quick-login token strictly locked to the `scanner` role.
 */
export async function signScannerQuickLoginToken(params: {
  username: string;
  adminId?: string | null;
  expiresInHours?: number;
}): Promise<{ token: string; expiresAtIso: string }> {
  const clampedHours = Math.min(168, Math.max(1, Math.round(Number(params.expiresInHours) || 24)));
  const exp = Date.now() + clampedHours * 60 * 60 * 1000;
  const payload: ScannerQuickLoginPayload = {
    purpose: "scanner_quick_login",
    adminId: params.adminId || null,
    username: params.username.trim(),
    role: "scanner",
    iat: Date.now(),
    exp,
  };
  return {
    token: await signHmacPayload(payload),
    expiresAtIso: new Date(exp).toISOString(),
  };
}

/**
 * Verifies a scanner quick-login token and ensures it cannot escalate privileges.
 */
export async function verifyScannerQuickLoginToken(
  token: string | undefined | null
): Promise<ScannerQuickLoginPayload | null> {
  const payload = await verifyHmacPayload<ScannerQuickLoginPayload>(token);
  if (
    !payload ||
    payload.purpose !== "scanner_quick_login" ||
    payload.role !== "scanner" ||
    !payload.username
  ) {
    return null;
  }
  return payload;
}

import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { verifyPassword, hashPassword } from "@/lib/admin/password";

export async function verifyAdminSession(token: string | undefined | null): Promise<boolean> {
  const session = await getAdminSession(token);
  return Boolean(session);
}

export async function validateCredentials(
  usernameInput: string,
  passwordInput: string
): Promise<{ adminId?: string | null; role: AdminRole; username: string } | null> {
  const cleanInput = usernameInput.trim().toLowerCase();
  const cleanPassword = passwordInput.trim();

  if (!cleanInput || !cleanPassword) return null;

  // 1. Check Supabase admin_users table (Database storage)
  if (isSupabaseConfigured()) {
    try {
      const supabase = createAdminClient();

      // Look up user by username OR email (separate parameterized queries avoid PostgREST filter injection)
      const { data: byUsername, error: err1 } = await supabase
        .from("admin_users")
        .select("id, username, email, password_hash, role, is_active")
        .ilike("username", cleanInput)
        .eq("is_active", true)
        .limit(1);

      let users = !err1 && byUsername && byUsername.length > 0 ? byUsername : null;
      if (!users) {
        const { data: byEmail, error: err2 } = await supabase
          .from("admin_users")
          .select("id, username, email, password_hash, role, is_active")
          .ilike("email", cleanInput)
          .eq("is_active", true)
          .limit(1);
        if (!err2 && byEmail && byEmail.length > 0) {
          users = byEmail;
        }
      }

      if (users && users.length > 0) {
        const user = users[0];
        if (user.password_hash) {
          const { valid, needsRehash } = await verifyPassword(cleanPassword, user.password_hash);
          if (valid) {
            // Automatically upgrade plaintext passwords entered manually in Supabase table editor
            if (needsRehash) {
              const newHash = await hashPassword(cleanPassword);
              await supabase
                .from("admin_users")
                .update({ password_hash: newHash, updated_at: new Date().toISOString() })
                .eq("id", user.id);
            }

            const effectiveRole: AdminRole =
              user.role === "scanner"
                ? "scanner"
                : user.role === "super_admin"
                  ? "super_admin"
                  : "organizer";
            const effectiveUsername = user.username || user.email || cleanInput;
            return { adminId: user.id || null, role: effectiveRole, username: effectiveUsername };
          }
        }
      }
    } catch {
      // Database table or column not yet migrated; fall back to explicitly configured env vars
    }
  }

  // 2. Fallback to explicitly configured Environment Variables only (no hardcoded default passwords)
  const organizerUser = (process.env.ADMIN_USERNAME || "").trim().toLowerCase();
  const organizerPass = (process.env.ADMIN_PASSWORD || "").trim();
  if (
    organizerUser &&
    organizerPass &&
    timingSafeEqualStr(cleanInput, organizerUser) &&
    timingSafeEqualStr(cleanPassword, organizerPass)
  ) {
    return { role: "organizer", username: cleanInput };
  }

  const scannerUser = (process.env.SCANNER_USERNAME || "").trim().toLowerCase();
  const scannerPass = (process.env.SCANNER_PASSWORD || "").trim();
  if (
    scannerUser &&
    scannerPass &&
    timingSafeEqualStr(cleanInput, scannerUser) &&
    timingSafeEqualStr(cleanPassword, scannerPass)
  ) {
    return { role: "scanner", username: cleanInput };
  }

  return null;
}
