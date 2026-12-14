import bcrypt from "bcryptjs";

const SALT_ROUNDS = 10;

/**
 * Generates a standard bcrypt hash ($2b$) for storing in database.
 */
export async function hashPassword(password: string): Promise<string> {
  const cleanPassword = password.trim();
  return await bcrypt.hash(cleanPassword, SALT_ROUNDS);
}

/**
 * Verifies a plain-text password against a stored database hash.
 * Supports standard bcrypt ($2a$, $2b$, $2y$) as well as plaintext fallback
 * for admin users manually entered in the Supabase Table Editor.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<{ valid: boolean; needsRehash: boolean }> {
  if (!password || !storedHash) {
    return { valid: false, needsRehash: false };
  }

  const cleanPassword = password.trim();
  const cleanHash = storedHash.trim();

  // 1. If stored as standard bcrypt hash
  if (cleanHash.startsWith("$2a$") || cleanHash.startsWith("$2b$") || cleanHash.startsWith("$2y$")) {
    try {
      const match = await bcrypt.compare(cleanPassword, cleanHash);
      return { valid: match, needsRehash: false };
    } catch {
      return { valid: false, needsRehash: false };
    }
  }

  // 2. Fallback for plaintext passwords entered manually into Supabase table
  if (cleanPassword === cleanHash) {
    return { valid: true, needsRehash: true };
  }

  return { valid: false, needsRehash: false };
}
