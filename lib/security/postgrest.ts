/**
 * Strips PostgREST filter syntax metacharacters before interpolating values into `.or(...)`.
 */
export function sanitizePostgrestValue(input: string): string {
  return String(input || "")
    .replace(/[,()%*\\;"']/g, "")
    .trim();
}
