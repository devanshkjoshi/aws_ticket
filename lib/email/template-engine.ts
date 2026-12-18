import {
  mergeEmailTheme,
  type EmailStyleMode,
  type EmailTemplateMailMode,
  type EmailThemeConfig,
} from "./theme";

export interface EmailTemplateVariables {
  event_name: string;
  attendee_name: string;
  registration_id: string;
  ticket_id: string;
  pass_category?: string;
  event_date?: string;
  event_time?: string;
  event_venue?: string;
  payment_amount?: string;
  upi_transaction_id?: string;
  pass_url?: string;
  feedback_url?: string;
  certificate_url?: string;
  rejection_reason?: string;
  clarification_note?: string;
}

export const DEFAULT_TICKET_CONFIRMATION_TEMPLATE = {
  template_key: "TICKET_CONFIRMED" as const,
  name: "Default Ticket Confirmation",
  subject: "Your Registration is Confirmed – {{event_name}}",
  body_text: [
    "Hello {{attendee_name}},",
    "",
    "Your payment has been successfully verified!",
    "",
    "Your registration for {{event_name}} is confirmed.",
    "",
    "Your digital event ticket is attached to this email.",
    "",
    "Registration ID: {{registration_id}}",
    "",
    "Ticket ID: {{ticket_id}}",
    "",
    "Please carry your digital ticket for entry verification.",
    "",
    "Regards,",
    "AWS Student Builder Group – LJIET",
  ].join("\n"),
};

export const DEFAULT_PAYMENT_REJECTED_TEMPLATE = {
  template_key: "PAYMENT_REJECTED" as const,
  name: "Default Payment Rejected Notice",
  subject: "Registration Payment Update – {{event_name}}",
  body_text: [
    "Hello {{attendee_name}},",
    "",
    "We reviewed your registration ({{registration_id}}) for {{event_name}}, and we could not verify your payment reference ({{upi_transaction_id}}).",
    "",
    "Reason: {{rejection_reason}}",
    "",
    "If you believe this is an error, please reply to this email with your payment screenshot.",
    "",
    "Regards,",
    "AWS Student Builder Group – LJIET",
  ].join("\n"),
};

export const DEFAULT_CLARIFICATION_TEMPLATE = {
  template_key: "CLARIFICATION_REQUEST" as const,
  name: "Default Payment Clarification Request",
  subject: "Action Required: Payment Clarification – {{event_name}}",
  body_text: [
    "Hello {{attendee_name}},",
    "",
    "We need a quick clarification regarding your payment for {{event_name}} (Registration ID: {{registration_id}}).",
    "",
    "Organizer Note: {{clarification_note}}",
    "",
    "Please reply to this email with your updated UPI transaction reference or screenshot so we can confirm your ticket.",
    "",
    "Regards,",
    "AWS Student Builder Group – LJIET",
  ].join("\n"),
};

export const AVAILABLE_TEMPLATE_VARIABLES = [
  "{{event_name}}",
  "{{attendee_name}}",
  "{{registration_id}}",
  "{{ticket_id}}",
  "{{pass_category}}",
  "{{event_date}}",
  "{{event_time}}",
  "{{event_venue}}",
  "{{payment_amount}}",
  "{{upi_transaction_id}}",
  "{{pass_url}}",
  "{{feedback_url}}",
  "{{certificate_url}}",
  "{{rejection_reason}}",
  "{{clarification_note}}",
] as const;

export function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function interpolateString(template: string, vars: EmailTemplateVariables, htmlEscape: boolean): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const val = (vars as any)[key];
    const resolved = val === undefined || val === null ? "" : String(val);
    return htmlEscape ? escapeHtml(resolved) : resolved;
  });
}

export function htmlToPlainText(html: string): string {
  return String(html || "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<\/(p|div|tr|h[1-6]|li|br\s*\/?)>/gi, "\n")
    .replace(/<td[^>]*>/gi, " ")
    .replace(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, "$2 ($1)")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&rarr;/gi, "->")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function sanitizeCssColor(color: string | undefined, fallback: string): string {
  const v = String(color || "").trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v) ? v : fallback;
}

/**
 * Validates and resolves an image URL for email rendering (supports https://, http://,
 * cid:, site-relative /assets/... paths resolved against baseAppUrl, and safe raster data URIs).
 */
export function resolveEmailImageUrl(url: string | undefined, baseAppUrl?: string): string {
  const clean = String(url || "").trim();
  if (!clean) return "";
  if (/^cid:[a-zA-Z0-9_.@+-]+$/i.test(clean)) return clean;
  if (/^https?:\/\//i.test(clean)) return clean;
  if (/^data:image\/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(clean)) {
    return clean;
  }
  if (clean.startsWith("/") && !clean.startsWith("//")) {
    const origin = (baseAppUrl || "").trim().replace(/\/+$/, "");
    return origin ? `${origin}${clean}` : clean;
  }
  return "";
}

const MAIL_STYLE_MARKER_RE = /^\s*<!--mail-style:(designed|normal)-->\s*/i;

/**
 * Reads any per-template mail style override stored at the start of bodyHtml
 * and returns the clean HTML without the hidden marker comment.
 */
export function extractTemplateMailMode(bodyHtml?: string | null): {
  mailMode: EmailTemplateMailMode;
  cleanBodyHtml: string;
} {
  const raw = String(bodyHtml || "");
  const match = raw.match(MAIL_STYLE_MARKER_RE);
  if (!match) {
    return { mailMode: "inherit", cleanBodyHtml: raw };
  }
  const mode = match[1].toLowerCase() === "normal" ? "normal" : "designed";
  return {
    mailMode: mode,
    cleanBodyHtml: raw.replace(MAIL_STYLE_MARKER_RE, ""),
  };
}

/**
 * Prepends (or removes) the per-template mail style marker safely so templates can choose
 * Inherit Global Theme, Designed Card Mail, or Normal Text Mail without extra DB columns.
 */
export function applyTemplateMailMode(bodyHtml: string, mailMode: EmailTemplateMailMode): string {
  const { cleanBodyHtml } = extractTemplateMailMode(bodyHtml);
  if (mailMode === "inherit") return cleanBodyHtml;
  return `<!--mail-style:${mailMode}-->${cleanBodyHtml}`;
}

/**
 * Strips executable markup (scripts, iframes, SVG, event handlers, javascript: URIs)
 * while preserving email-safe formatting tags, inline styles, links, and images.
 */
export function sanitizeEmailHtml(rawHtml: string, baseAppUrl?: string): string {
  let html = String(rawHtml || "");
  if (!html.trim()) return "";

  html = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/<object[\s\S]*?<\/object>/gi, "")
    .replace(/<embed[\s\S]*?>/gi, "")
    .replace(/<svg[\s\S]*?<\/svg>/gi, "")
    .replace(/<form[\s\S]*?<\/form>/gi, "");

  // Remove inline event handlers (onclick=..., onerror=..., onload=..., etc.)
  html = html.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  // Neutralize javascript: / vbscript: / data:text/html in href & src
  html = html.replace(
    /\s(href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
    (_m, attr: string, dqVal?: string, sqVal?: string) => {
      const val = (dqVal ?? sqVal ?? "").trim();
      if (attr.toLowerCase() === "src") {
        const safeSrc = resolveEmailImageUrl(val, baseAppUrl);
        return safeSrc ? ` src="${escapeHtml(safeSrc)}"` : ` src=""`;
      }
      if (/^(https?:\/\/|mailto:|tel:|#)/i.test(val) || val.startsWith("/")) {
        const resolvedHref =
          val.startsWith("/") && !val.startsWith("//") && baseAppUrl
            ? `${baseAppUrl.replace(/\/+$/, "")}${val}`
            : val;
        return ` href="${escapeHtml(resolvedHref)}"`;
      }
      return ` href="#"`;
    }
  );

  // Strip CSS expression() / url(javascript:...) inside inline style attributes
  html = html.replace(/style\s*=\s*"([^"]*)"/gi, (_m, styleVal: string) => {
    const cleaned = styleVal
      .replace(/expression\s*\([^)]*\)/gi, "")
      .replace(/url\s*\(\s*['"]?\s*javascript:[^)]*\)/gi, "");
    return `style="${cleaned}"`;
  });

  return html;
}

/**
 * Converts plain-text lines (separated by blank lines) into rich HTML paragraphs
 * so users switching into the Rich Text Editor keep their existing message structure.
 */
export function plainTextToRichHtml(plainText: string): string {
  const clean = String(plainText || "").trim();
  if (!clean) return "<p></p>";
  return clean
    .split(/\n{2,}/)
    .map((block) => {
      const escaped = block
        .split("\n")
        .map((line) => escapeHtml(line))
        .join("<br />");
      return `<p style="margin:0 0 12px 0;">${escaped}</p>`;
    })
    .join("");
}

export function wrapTransactionalEmailHtml(params: {
  title: string;
  eyebrow?: string;
  heading: string;
  subheading?: string;
  badgeText?: string;
  badgeStyle?: "success" | "info" | "warning" | "danger";
  bodyHtml: string;
  theme?: Partial<EmailThemeConfig> | null;
  baseAppUrl?: string;
}): string {
  const t = mergeEmailTheme(params.theme);
  const bodyClr = sanitizeCssColor(t.bodyTextColor, "#334155");

  if (t.mailStyle === "normal") {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light">
  <title>${escapeHtml(params.title)}</title>
</head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background-color:#FFFFFF;color:${bodyClr};margin:0;padding:16px 20px;-webkit-font-smoothing:antialiased;">
  <div style="max-width:600px;font-size:14px;line-height:1.65;color:${bodyClr};">
    ${params.bodyHtml}
  </div>
</body>
</html>`;
  }

  const outerBg = sanitizeCssColor(t.outerBackgroundColor, "#F1F5F9");
  const cardBg = sanitizeCssColor(t.cardBackgroundColor, "#FFFFFF");
  const cardBorder = sanitizeCssColor(t.cardBorderColor, "#E2E8F0");
  const headerBg = sanitizeCssColor(t.headerBackgroundColor, "#0F172A");
  const headerText = sanitizeCssColor(t.headerTextColor, "#FFFFFF");
  const accent = sanitizeCssColor(t.accentColor, "#FF9900");
  const eyebrowClr = sanitizeCssColor(t.eyebrowColor, "#FF9900");
  const footerBg = sanitizeCssColor(t.footerBgColor, "#F8FAFC");
  const mutedClr = sanitizeCssColor(t.mutedTextColor, "#64748B");

  const badgeColors = {
    success: "background:#ECFDF5;border:1px solid #A7F3D0;color:#065F46;",
    info: "background:#EFF6FF;border:1px solid #BFDBFE;color:#1E40AF;",
    warning: "background:#FFFBEB;border:1px solid #FDE68A;color:#92400E;",
    danger: "background:#FEF2F2;border:1px solid #FECACA;color:#991B1B;",
  };
  const badgeStyle = params.badgeStyle || "success";
  const resolvedEyebrow = params.eyebrow || t.eyebrowText;
  const badgeLabel = params.badgeText || (t.showStatusBadge ? t.defaultBadgeText : "");
  const resolvedLogoUrl = t.showHeaderLogo
    ? resolveEmailImageUrl(t.headerLogoUrl, params.baseAppUrl)
    : "";
  const clampedLogoHeight = Math.min(96, Math.max(20, Number(t.headerLogoHeight || 40)));
  const headerLogoHtml = resolvedLogoUrl
    ? `<div style="margin:0 0 12px 0;${t.headerStyle === "banner" ? "text-align:center;" : "text-align:left;"}"><img src="${escapeHtml(resolvedLogoUrl)}" alt="${escapeHtml(resolvedEyebrow || "Event Logo")}" style="max-height:${clampedLogoHeight}px;height:${clampedLogoHeight}px;width:auto;max-width:240px;display:inline-block;border:0;outline:none;text-decoration:none;border-radius:6px;" /></div>`
    : "";

  const headerSection =
    t.headerStyle === "banner"
      ? `
          <tr>
            <td style="background:${headerBg};padding:24px 26px 22px 26px;text-align:center;border-bottom:3px solid ${accent};">
              ${headerLogoHtml}
              <div style="font-size:11px;letter-spacing:1.6px;text-transform:uppercase;color:${eyebrowClr};font-weight:800;margin-bottom:8px;">
                ${escapeHtml(resolvedEyebrow)}
              </div>
              <h1 style="margin:0;font-size:20px;line-height:1.35;font-weight:800;color:${headerText};">
                ${escapeHtml(params.heading)}
              </h1>
              ${
                params.subheading
                  ? `<p style="margin:6px 0 0 0;font-size:12px;color:${mutedClr};">${escapeHtml(params.subheading)}</p>`
                  : ""
              }
            </td>
          </tr>`
      : `
          <tr>
            <td style="background:${cardBg};padding:22px 24px 16px 24px;border-top:3px solid ${accent};border-bottom:1px solid #F1F5F9;">
              ${headerLogoHtml}
              <div style="font-size:12px;color:${eyebrowClr};font-weight:700;margin-bottom:4px;">
                ${escapeHtml(resolvedEyebrow)}
              </div>
              <h1 style="margin:0;font-size:19px;line-height:1.35;font-weight:700;color:${headerText};">
                ${escapeHtml(params.heading)}
              </h1>
              ${
                params.subheading
                  ? `<p style="margin:4px 0 0 0;font-size:12px;color:${mutedClr};">${escapeHtml(params.subheading)}</p>`
                  : ""
              }
            </td>
          </tr>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light">
  <title>${escapeHtml(params.title)}</title>
</head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background-color:${outerBg};color:${bodyClr};margin:0;padding:24px 12px;-webkit-font-smoothing:antialiased;">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:580px;background:${cardBg};border:1px solid ${cardBorder};border-radius:16px;overflow:hidden;">
          ${headerSection}
          <tr>
            <td style="padding:24px 26px;">
              ${
                t.showStatusBadge && badgeLabel
                  ? `<div style="margin-bottom:16px;"><span style="display:inline-block;${badgeColors[badgeStyle]}font-size:11px;font-weight:800;letter-spacing:0.6px;text-transform:uppercase;padding:5px 12px;border-radius:999px;">${escapeHtml(badgeLabel)}</span></div>`
                  : ""
              }
              ${params.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background:${footerBg};border-top:1px solid ${cardBorder};padding:16px 24px;text-align:center;">
              <p style="margin:0 0 3px 0;font-size:12px;font-weight:700;color:#1E293B;">
                ${escapeHtml(t.footerTitle)}
              </p>
              <p style="margin:0;font-size:11px;color:${mutedClr};">
                ${escapeHtml(t.footerSubtitle)}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderEmailTemplate(params: {
  subject: string;
  bodyText: string;
  bodyHtml?: string | null;
  variables: EmailTemplateVariables;
  badgeText?: string;
  badgeStyle?: "success" | "info" | "warning" | "danger";
  ctaUrl?: string;
  ctaLabel?: string;
  theme?: Partial<EmailThemeConfig> | null;
  mailStyleOverride?: EmailTemplateMailMode;
  baseAppUrl?: string;
}): { subject: string; text: string; html: string } {
  const {
    subject,
    bodyText,
    bodyHtml,
    variables,
    badgeText,
    badgeStyle = "success",
    ctaUrl,
    ctaLabel,
    theme,
    mailStyleOverride,
    baseAppUrl,
  } = params;

  const { mailMode: embeddedMailMode, cleanBodyHtml } = extractTemplateMailMode(bodyHtml);
  const resolvedMode: EmailStyleMode =
    mailStyleOverride && mailStyleOverride !== "inherit"
      ? mailStyleOverride
      : embeddedMailMode !== "inherit"
        ? embeddedMailMode
        : mergeEmailTheme(theme).mailStyle;

  const t = mergeEmailTheme({ ...theme, mailStyle: resolvedMode });
  const bodyClr = sanitizeCssColor(t.bodyTextColor, "#334155");
  const mutedClr = sanitizeCssColor(t.mutedTextColor, "#64748B");
  const accent = sanitizeCssColor(t.accentColor, "#FF9900");
  const ticketBg = sanitizeCssColor(t.ticketBoxBgColor, "#0F172A");
  const ticketText = sanitizeCssColor(t.ticketBoxTextColor, "#FFFFFF");
  const ctaBg = sanitizeCssColor(t.ctaBgColor, "#FF9900");
  const ctaClr = sanitizeCssColor(t.ctaTextColor, "#0F172A");

  const renderedSubject = interpolateString(subject, variables, false).trim();
  const renderedText = interpolateString(bodyText, variables, false);

  const isNormalMode = resolvedMode === "normal";
  const resolvedCtaUrl = ctaUrl || variables.pass_url;
  const resolvedCtaLabel = ctaLabel || t.ctaLabel;

  const hasCleanBodyHtml = Boolean(cleanBodyHtml && cleanBodyHtml.trim());
  const interpolatedBodyForCheck = hasCleanBodyHtml
    ? interpolateString(cleanBodyHtml, variables, false)
    : renderedText;

  const ticketBoxHtml =
    t.showTicketBox && variables.ticket_id
      ? isNormalMode
        ? interpolatedBodyForCheck.includes(variables.ticket_id)
          ? ""
          : `<p style="font-size:14px;line-height:1.65;color:${bodyClr};margin:14px 0 0 0;"><strong>${escapeHtml(t.ticketBoxLabel)}:</strong> ${escapeHtml(variables.ticket_id)}${variables.registration_id ? ` (Reg ID: ${escapeHtml(variables.registration_id)})` : ""}</p>`
        : t.ticketBoxStyle === "dark-card"
          ? `
    <div style="background:${ticketBg};color:${ticketText};border-radius:12px;padding:18px 20px;margin:18px 0;text-align:center;">
      <div style="font-size:10px;letter-spacing:1.6px;text-transform:uppercase;color:${accent};font-weight:800;margin-bottom:6px;">
        ${escapeHtml(t.ticketBoxLabel)}
      </div>
      <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:21px;font-weight:800;letter-spacing:2px;color:${ticketText};">
        ${escapeHtml(variables.ticket_id)}
      </div>
      <div style="font-size:11px;color:#CBD5E1;margin-top:6px;">
        Reg ID: ${escapeHtml(variables.registration_id)}
      </div>
    </div>`
          : `
    <div style="background:${ticketBg};border:1px solid #CBD5E1;border-radius:10px;padding:14px 16px;margin:16px 0;">
      <div style="font-size:11px;color:${mutedClr};font-weight:600;margin-bottom:4px;">
        ${escapeHtml(t.ticketBoxLabel)}
      </div>
      <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:18px;font-weight:800;letter-spacing:1px;color:${ticketText};">
        ${escapeHtml(variables.ticket_id)}
      </div>
      <div style="font-size:12px;color:${bodyClr};margin-top:4px;">
        Registration ID: ${escapeHtml(variables.registration_id)}
      </div>
    </div>`
      : "";

  const ctaHtml =
    t.showCtaButton && resolvedCtaUrl
      ? isNormalMode
        ? interpolatedBodyForCheck.includes(resolvedCtaUrl)
          ? ""
          : `<p style="font-size:14px;line-height:1.65;color:${bodyClr};margin:10px 0 0 0;">${escapeHtml(resolvedCtaLabel)}: <a href="${escapeHtml(resolvedCtaUrl)}" style="color:#0972D3;text-decoration:underline;">${escapeHtml(resolvedCtaUrl)}</a></p>`
        : `
    <div style="text-align:center;margin:20px 0 8px 0;">
      <a href="${escapeHtml(resolvedCtaUrl)}" style="display:inline-block;background:${ctaBg};color:${ctaClr};text-decoration:none;font-weight:800;font-size:13px;padding:12px 24px;border-radius:10px;">
        ${escapeHtml(resolvedCtaLabel)}
      </a>
    </div>`
      : "";

  if (hasCleanBodyHtml) {
    const interpolatedCustom = sanitizeEmailHtml(
      interpolateString(cleanBodyHtml, variables, true),
      baseAppUrl
    );
    if (/^\s*(<!doctype|<html)/i.test(interpolatedCustom)) {
      return {
        subject: renderedSubject,
        text: renderedText,
        html: interpolatedCustom,
      };
    }
    const richBodyContainer = `<div style="font-size:14px;line-height:1.65;color:${bodyClr};">${interpolatedCustom}</div>`;
    const htmlWrapped = wrapTransactionalEmailHtml({
      title: renderedSubject,
      heading: variables.event_name || "AWS Student Builder Group Event",
      badgeText,
      badgeStyle,
      bodyHtml: `${richBodyContainer}\n${ticketBoxHtml}\n${ctaHtml}`,
      theme: t,
      baseAppUrl,
    });
    return {
      subject: renderedSubject,
      text: renderedText,
      html: htmlWrapped,
    };
  }

  // Build crisp responsive HTML email wrapping the rendered plain-text template
  const paragraphs = renderedText
    .split(/\n{2,}/)
    .map((block) => {
      const escapedLines = block
        .split("\n")
        .map((line) => escapeHtml(line))
        .join("<br />");
      return `<p style="font-size:14px;line-height:1.65;color:${bodyClr};margin:0 0 14px 0;">${escapedLines}</p>`;
    })
    .join("\n");

  const html = wrapTransactionalEmailHtml({
    title: renderedSubject,
    heading: variables.event_name || "AWS Student Builder Group Event",
    badgeText,
    badgeStyle,
    bodyHtml: `${paragraphs}\n${ticketBoxHtml}\n${ctaHtml}`,
    theme: t,
    baseAppUrl,
  });

  return { subject: renderedSubject, text: renderedText, html };
}

function sanitizeActionHttpUrl(rawUrl?: string): string {
  const clean = String(rawUrl || "").trim();
  return /^https?:\/\//i.test(clean) ? clean : "";
}

/**
 * Renders an Attendance-Based Post-Event Mailer email (Certificates & Feedback)
 * with properly placed Feedback Form button/link and optional Certificate link/attachment note
 * across both Designed Card Mail and Normal Text Mail modes.
 */
export function renderPostEventEmail(params: {
  subject: string;
  bodyText: string;
  variables: EmailTemplateVariables;
  feedbackUrl?: string;
  certificateUrl?: string;
  hasPdfAttachment?: boolean;
  badgeText?: string;
  badgeStyle?: "success" | "info" | "warning" | "danger";
  theme?: Partial<EmailThemeConfig> | null;
  mailStyleOverride?: EmailTemplateMailMode;
  baseAppUrl?: string;
}): { subject: string; text: string; html: string } {
  const {
    subject,
    bodyText,
    variables,
    feedbackUrl,
    certificateUrl,
    hasPdfAttachment = false,
    badgeText,
    badgeStyle = "info",
    theme,
    mailStyleOverride = "inherit",
    baseAppUrl,
  } = params;

  const cleanFeedback = sanitizeActionHttpUrl(feedbackUrl || variables.feedback_url);
  const cleanCert = sanitizeActionHttpUrl(certificateUrl || variables.certificate_url);
  const resolvedMode: EmailStyleMode =
    mailStyleOverride && mailStyleOverride !== "inherit"
      ? mailStyleOverride
      : mergeEmailTheme(theme).mailStyle;

  const t = mergeEmailTheme({
    ...theme,
    mailStyle: resolvedMode,
    showTicketBox: false,
    showCtaButton: false,
  });
  const bodyClr = sanitizeCssColor(t.bodyTextColor, "#334155");
  const ctaBg = sanitizeCssColor(t.ctaBgColor, "#FF9900");
  const ctaClr = sanitizeCssColor(t.ctaTextColor, "#0F172A");

  const renderedSubject = interpolateString(subject, variables, false).trim();
  const baseText = interpolateString(bodyText, variables, false).trim();

  // Convert body paragraphs with inline linkified feedback/certificate URLs if present
  const paragraphsHtml = baseText
    .split(/\n{2,}/)
    .filter(Boolean)
    .map((block) => {
      const escapedLines = block
        .split("\n")
        .map((line) => escapeHtml(line))
        .join("<br />");
      return `<p style="font-size:14px;line-height:1.65;color:${bodyClr};margin:0 0 14px 0;">${escapedLines}</p>`;
    })
    .join("\n");

  const extraBlocks: string[] = [];
  const textExtras: string[] = [];

  if (resolvedMode === "normal") {
    if (cleanFeedback && !baseText.includes(cleanFeedback)) {
      extraBlocks.push(
        `<p style="font-size:14px;line-height:1.65;color:${bodyClr};margin:14px 0 0 0;"><strong>Feedback Form:</strong> <a href="${escapeHtml(cleanFeedback)}" style="color:#0972D3;text-decoration:underline;">${escapeHtml(cleanFeedback)}</a></p>`
      );
    }
    if (cleanCert && !baseText.includes(cleanCert)) {
      extraBlocks.push(
        `<p style="font-size:14px;line-height:1.65;color:${bodyClr};margin:8px 0 0 0;"><strong>Participation Certificate:</strong> <a href="${escapeHtml(cleanCert)}" style="color:#0972D3;text-decoration:underline;">${escapeHtml(cleanCert)}</a></p>`
      );
    }
    if (hasPdfAttachment) {
      extraBlocks.push(
        `<p style="font-size:13px;line-height:1.5;color:#475569;margin:12px 0 0 0;"><em>Note: Your personalized PDF Certificate is attached to this email.</em></p>`
      );
    }
  } else {
    if (cleanFeedback) {
      extraBlocks.push(`
    <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:16px 18px;margin:18px 0 12px 0;text-align:center;">
      <div style="font-size:12px;font-weight:700;color:#0F172A;margin-bottom:10px;">
        Share Your Event Feedback
      </div>
      <a href="${escapeHtml(cleanFeedback)}" style="display:inline-block;background:${ctaBg};color:${ctaClr};text-decoration:none;font-weight:800;font-size:13px;padding:12px 24px;border-radius:10px;">
        Submit Quick Feedback &rarr;
      </a>
      <div style="font-size:11px;color:#64748B;margin-top:8px;word-break:break-all;">
        Direct link: <a href="${escapeHtml(cleanFeedback)}" style="color:#0972D3;text-decoration:underline;">${escapeHtml(cleanFeedback)}</a>
      </div>
    </div>`);
    }
    if (cleanCert) {
      extraBlocks.push(`
    <div style="text-align:center;margin:14px 0 8px 0;">
      <a href="${escapeHtml(cleanCert)}" style="display:inline-block;background:#0F172A;color:#FFFFFF;text-decoration:none;font-weight:800;font-size:13px;padding:12px 24px;border-radius:10px;">
        Access Participation Certificate &rarr;
      </a>
    </div>`);
    }
    if (hasPdfAttachment) {
      extraBlocks.push(`
    <div style="background:#ECFDF5;border:1px solid #A7F3D0;border-radius:10px;padding:10px 14px;margin:14px 0 4px 0;font-size:12px;color:#065F46;text-align:center;font-weight:600;">
      Your personalized PDF Certificate is attached to this email.
    </div>`);
    }
  }

  if (cleanFeedback && !baseText.includes(cleanFeedback)) {
    textExtras.push(`Feedback Form: ${cleanFeedback}`);
  }
  if (cleanCert && !baseText.includes(cleanCert)) {
    textExtras.push(`Participation Certificate: ${cleanCert}`);
  }
  if (hasPdfAttachment) {
    textExtras.push("Note: Your personalized PDF Certificate is attached to this email.");
  }

  const finalText = textExtras.length > 0 ? `${baseText}\n\n${textExtras.join("\n")}` : baseText;
  const html = wrapTransactionalEmailHtml({
    title: renderedSubject,
    heading: variables.event_name || "AWS Student Builder Group Event",
    badgeText,
    badgeStyle,
    bodyHtml: `${paragraphsHtml}\n${extraBlocks.join("\n")}`,
    theme: t,
    baseAppUrl,
  });

  return { subject: renderedSubject, text: finalText, html };
}
