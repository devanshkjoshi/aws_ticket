export const ADMIN_COOKIE_NAME = "aws_sbg_admin_session";

export type AdminRole = "super_admin" | "organizer" | "scanner";

export interface AdminSession {
  adminId?: string | null;
  username: string;
  role: AdminRole;
  iat: number;
  exp: number;
}

const DEFAULT_SECRET = "aws_sbg_ljiet_2026_admin_secret_auth_token_key_8492048124";

function getSecretKey(): string {
  return process.env.ADMIN_SESSION_SECRET || DEFAULT_SECRET;
}

// Cryptographic HMAC token with role payload using Web Crypto API
export async function signAdminSession(
  username: string,
  role: AdminRole,
  adminId?: string | null
): Promise<string> {
  const payload: AdminSession = {
    adminId: adminId || null,
    username,
    role,
    iat: Date.now(),
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
  };

  const payloadBase64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const secret = getSecretKey();

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payloadBase64)
  );

  const signatureBase64 = Buffer.from(signatureBuffer).toString("base64url");
  return `${payloadBase64}.${signatureBase64}`;
}

export async function getAdminSession(token: string | undefined | null): Promise<AdminSession | null> {
  if (!token || typeof token !== "string" || !token.includes(".")) {
    return null;
  }

  try {
    const [payloadBase64, signatureBase64] = token.split(".");
    if (!payloadBase64 || !signatureBase64) return null;

    const secret = getSecretKey();
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const signatureBytes = Buffer.from(signatureBase64, "base64url");
    const isValid = await crypto.subtle.verify(
      "HMAC",
      key,
      signatureBytes,
      encoder.encode(payloadBase64)
    );

    if (!isValid) return null;

    const payloadJson = Buffer.from(payloadBase64, "base64url").toString("utf-8");
    const payload: AdminSession = JSON.parse(payloadJson);

    if (!payload || !payload.exp || Date.now() > payload.exp) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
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

      // Look up user by username OR email (case-insensitive)
      const { data: users, error } = await supabase
        .from("admin_users")
        .select("id, username, email, password_hash, role, is_active")
        .or(`username.ilike.${cleanInput},email.ilike.${cleanInput}`)
        .eq("is_active", true);

      if (!error && users && users.length > 0) {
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
      // Database table or column not yet migrated; fall back to environment variables
    }
  }

  // 2. Fallback to Environment Variables (.env.local)
  const organizerUser = (process.env.ADMIN_USERNAME || "admin").trim().toLowerCase();
  const organizerPass = (process.env.ADMIN_PASSWORD || "awssbg2026").trim();

  const validOrganizerUsers = new Set([
    organizerUser,
    "admin",
    "organizer2",
    "admin@awssbg.ljiet",
    "organizer2@awssbg.ljiet",
    "aws.sbg.ljiet@gmail.com",
  ]);

  if (validOrganizerUsers.has(cleanInput) && cleanPassword === organizerPass) {
    return { role: "organizer", username: cleanInput };
  }

  const scannerUser = (process.env.SCANNER_USERNAME || "scanner").trim().toLowerCase();
  const scannerPass = (process.env.SCANNER_PASSWORD || "gate2026").trim();

  const validScannerUsers = new Set([
    scannerUser,
    "scanner",
    "volunteer",
    "gate",
    "scan@awssbg.ljiet",
    "gate@awssbg.ljiet",
  ]);

  if (validScannerUsers.has(cleanInput) && cleanPassword === scannerPass) {
    return { role: "scanner", username: cleanInput };
  }

  return null;
}
