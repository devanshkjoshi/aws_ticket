import type { EmailProvider } from "./types";
import { SmtpEmailProvider } from "./smtp";

export * from "./types";
export * from "./smtp";
export * from "./templates";

export function getEmailProvider(): EmailProvider {
  return new SmtpEmailProvider();
}
