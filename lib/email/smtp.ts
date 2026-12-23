import crypto from "crypto";
import nodemailer from "nodemailer";
import type {
  EmailProvider,
  PassEmailParams,
  CustomTemplatedEmailParams,
  ApprovalPaymentEmailParams,
  ApprovalRejectedEmailParams,
  EventReminderEmailParams,
  NewEventAnnouncementEmailParams,
  TestEmailParams,
  EmailResult,
} from "./types";
import {
  generatePassEmailHtml,
  generateApprovalPaymentEmailHtml,
  generateApprovalRejectedEmailHtml,
  generateEventReminderEmailHtml,
  generateNewEventAnnouncementEmailHtml,
  generatePasswordResetEmailHtml,
  generateTestEmailHtml,
} from "./templates";
import { htmlToPlainText } from "./template-engine";
import { getActiveEmailTheme } from "./theme-server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getOrLoadCache, invalidateCache } from "@/lib/cache/ttl-cache";
import { decryptSecret } from "@/lib/security/crypto";

const SMTP_CONFIG_CACHE_KEY = "smtp:transporter-config";
let pooledTransporter: { key: string; transporter: nodemailer.Transporter } | null = null;

export function invalidateSmtpCache(): void {
  invalidateCache(SMTP_CONFIG_CACHE_KEY);
  if (pooledTransporter) {
    try {
      pooledTransporter.transporter.close();
    } catch {}
    pooledTransporter = null;
  }
}

const DEFAULT_DISPLAY_NAME = "AWS Student Builder Group - LJIET";

/**
 * Prevents ALL-CAPS display names and legacy brand text that trigger spam heuristics.
 */
export function sanitizeDisplayName(rawName?: string | null): string {
  if (!rawName || /celestia/i.test(rawName)) return DEFAULT_DISPLAY_NAME;

  const cleaned = String(rawName)
    .replace(/[\[\]🎉✓★✨🔥]+/g, "")
    .trim();

  if (!cleaned) return DEFAULT_DISPLAY_NAME;
  if (cleaned === cleaned.toUpperCase() && /[A-Z]{4,}/.test(cleaned)) {
    return DEFAULT_DISPLAY_NAME;
  }
  return cleaned;
}

const CONSUMER_WEBMAIL_HOSTS = ["gmail", "googlemail", "outlook", "office365", "yahoo"];

export function isConsumerWebmailHost(host?: string | null): boolean {
  const hostLower = (host || "").trim().toLowerCase();
  return CONSUMER_WEBMAIL_HOSTS.some((token) => hostLower.includes(token));
}

/**
 * Ensures SPF/DKIM alignment for Gmail/consumer SMTP where arbitrary From addresses fail DMARC.
 */
export function buildAlignedFromHeader(params: {
  host: string;
  smtpUser: string;
  requestedFromEmail?: string | null;
  requestedFromName?: string | null;
  replyTo?: string | null;
}): { fromHeader: string; fromEmail: string; replyToEmail: string } {
  const userEmail = (params.smtpUser || "").trim();
  const reqEmail = (params.requestedFromEmail || "").trim();
  const isHostedPersonalSmtp = isConsumerWebmailHost(params.host);

  const fromEmail =
    isHostedPersonalSmtp && userEmail.includes("@")
      ? userEmail
      : reqEmail || userEmail;

  const displayName = sanitizeDisplayName(params.requestedFromName);
  const explicitReplyTo = (params.replyTo || "").trim();
  const safeReplyTo = explicitReplyTo || fromEmail;

  return {
    fromHeader: `"${displayName.replace(/"/g, "")}" <${fromEmail}>`,
    fromEmail,
    replyToEmail: safeReplyTo,
  };
}

export function buildSmtpMessageOptions(params: {
  from: string;
  fromEmail: string;
  host?: string;
  replyTo?: string;
  to: string;
  subject: string;
  html?: string;
  text?: string;
  attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>;
}) {
  const senderDomain = params.fromEmail.split("@")[1] || "ljiet.edu.in";
  const hasHtml = Boolean(params.html && params.html.trim());
  const cleanText =
    params.text && params.text.trim()
      ? params.text
      : hasHtml
        ? htmlToPlainText(params.html!)
        : "";
  const consumerSmtp = params.host ? isConsumerWebmailHost(params.host) : false;

  return {
    from: params.from,
    ...(params.replyTo && params.replyTo.toLowerCase() !== params.fromEmail.toLowerCase()
      ? { replyTo: params.replyTo }
      : {}),
    to: params.to,
    subject: params.subject.replace(/[\[\]🎉✓★✨🔥]+/g, "").trim(),
    text: cleanText,
    ...(hasHtml ? { html: params.html } : {}),
    // Let Gmail/Outlook assign its native DKIM-bound Message-ID instead of a synthetic one
    ...(consumerSmtp ? {} : { messageId: `<${crypto.randomUUID()}@${senderDomain}>` }),
    envelope: params.fromEmail
      ? {
          from: params.fromEmail,
          to: params.to,
        }
      : undefined,
    attachments: params.attachments?.map((a) => ({
      filename: a.filename,
      content: a.content,
      contentType: a.contentType || "application/pdf",
    })),
  };
}

export class SmtpEmailProvider implements EmailProvider {
  readonly name = "smtp-gmail";

  private async getTransporterConfig() {
    return getOrLoadCache(SMTP_CONFIG_CACHE_KEY, 30_000, async () => {
      try {
        const supabase = createAdminClient();
        const { data } = await supabase
          .from("email_settings")
          .select("host, port, secure, username, password_encrypted, from_email, from_name, reply_to")
          .eq("is_active", true)
          .limit(1)
          .maybeSingle();

        if (data && data.username && data.password_encrypted) {
          const host = String(data.host || "smtp.gmail.com").trim();
          const port = Number(data.port) || 587;
          const secure = port === 465 ? true : Boolean(data.secure);
          const trimmedUser = String(data.username || "").trim();
          const aligned = buildAlignedFromHeader({
            host,
            smtpUser: trimmedUser,
            requestedFromEmail: data.from_email,
            requestedFromName: data.from_name,
            replyTo: data.reply_to,
          });
          return {
            host,
            port,
            secure,
            user: trimmedUser,
            pass: decryptSecret(data.password_encrypted),
            from: aligned.fromHeader,
            fromEmail: aligned.fromEmail,
            replyTo: aligned.replyToEmail,
          };
        }
      } catch {
        // Fallback to env if DB fetch fails
      }

      const host = process.env.SMTP_HOST || "smtp.gmail.com";
      const port = parseInt(process.env.SMTP_PORT || "587", 10);
      const user = (process.env.SMTP_USER || "").trim();
      const pass = process.env.SMTP_PASSWORD || "";
      const rawFrom = (process.env.SMTP_FROM || "").trim();
      const matchNameEmail = rawFrom.match(/^(.*?)<([^>]+)>$/);
      const reqName = matchNameEmail ? matchNameEmail[1].trim() : rawFrom;
      const reqEmail = matchNameEmail ? matchNameEmail[2].trim() : user;
      const aligned = buildAlignedFromHeader({
        host,
        smtpUser: user,
        requestedFromEmail: reqEmail,
        requestedFromName: reqName,
        replyTo: reqEmail || user,
      });
      const secure = port === 465;

      return {
        host,
        port,
        secure,
        user,
        pass,
        from: aligned.fromHeader,
        fromEmail: aligned.fromEmail,
        replyTo: aligned.replyToEmail,
      };
    });
  }

  private async createTransporter() {
    const config = await this.getTransporterConfig();

    if (!config.user || !config.pass) {
      return { transporter: null, config, error: "SMTP credentials (user/password) not configured." };
    }

    const poolKey = `${config.host}:${config.port}:${config.secure}:${config.user}:${config.pass}`;
    if (pooledTransporter && pooledTransporter.key === poolKey) {
      return { transporter: pooledTransporter.transporter, config, error: null };
    }

    if (pooledTransporter) {
      try {
        pooledTransporter.transporter.close();
      } catch {}
    }

    const consumerSmtp = isConsumerWebmailHost(config.host);

    const transporter = nodemailer.createTransport({
      pool: true,
      // Consumer Gmail/Outlook relays flag 5-socket parallel bursts as automated spam
      maxConnections: consumerSmtp ? 1 : 5,
      maxMessages: 100,
      ...(consumerSmtp ? { rateDelta: 1000, rateLimit: 1 } : {}),
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 15000,
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: {
        user: config.user,
        pass: config.pass,
      },
      tls: {
        minVersion: "TLSv1.2",
      },
    });

    pooledTransporter = { key: poolKey, transporter };
    return { transporter, config, error: null };
  }

  private buildMessageOptions(
    config: Awaited<ReturnType<SmtpEmailProvider["getTransporterConfig"]>>,
    opts: {
      to: string;
      subject: string;
      html?: string;
      text?: string;
      attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>;
    }
  ) {
    return buildSmtpMessageOptions({
      from: config.from,
      fromEmail: config.fromEmail,
      host: config.host,
      replyTo: config.replyTo,
      ...opts,
    });
  }

  private resolveThemeMailBody(
    htmlContent: string,
    mailStyle: "designed" | "normal"
  ): { html?: string; text?: string } {
    if (mailStyle === "normal") {
      return { text: htmlToPlainText(htmlContent), html: undefined };
    }
    return { html: htmlContent };
  }

  async verifyConnection(): Promise<{ connected: boolean; error?: string }> {
    const { transporter, error } = await this.createTransporter();
    if (!transporter) {
      await this.updateStatus("DISCONNECTED", error || "SMTP credentials missing");
      return { connected: false, error: error || "SMTP credentials missing" };
    }

    try {
      await transporter.verify();
      await this.updateStatus("CONNECTED");
      return { connected: true };
    } catch (err: any) {
      await this.updateStatus("DISCONNECTED", err.message);
      return { connected: false, error: err.message || "Connection verification failed" };
    }
  }

  async sendPassEmail(params: PassEmailParams): Promise<EmailResult> {
    const { transporter, config, error } = await this.createTransporter();
    const evLabel = params.eventTitle || "AWS Student Builder Group Event";
    const subject = `Your Pass is Confirmed for ${evLabel} [#${params.passCode}]`;

    if (!transporter) {
      await this.logEmail(params.toEmail, subject, "FAILED", error || "SMTP not configured");
      await this.updateStatus("DISCONNECTED", error || "SMTP not configured");
      return { success: false, error: error || "SMTP not configured" };
    }

    const activeTheme = await getActiveEmailTheme();
    const htmlContent = generatePassEmailHtml({ ...params, theme: activeTheme });
    const bodyPayload = this.resolveThemeMailBody(htmlContent, activeTheme.mailStyle);
    const attachments: any[] = [];
    if (params.pdfBuffer) {
      attachments.push({
        filename: params.pdfFileName || `AWS-SBG-LJIET-${params.passCode}.pdf`,
        content: params.pdfBuffer,
        contentType: "application/pdf",
      });
    }

    try {
      const info = await transporter.sendMail(
        this.buildMessageOptions(config, {
          to: params.toEmail,
          subject,
          ...bodyPayload,
          attachments,
        })
      );

      const providerResponse = {
        messageId: info.messageId,
        accepted: info.accepted,
        rejected: info.rejected,
        response: info.response,
      };
      await this.logEmail(params.toEmail, subject, "SENT", undefined, {
        providerMessageId: info.messageId,
        providerResponse,
        deliveryStatus: "ACCEPTED",
      });
      await this.updateStatus("CONNECTED", undefined, true);
      return { success: true, messageId: info.messageId, providerResponse };
    } catch (err: any) {
      await this.logEmail(params.toEmail, subject, "FAILED", err.message);
      await this.updateStatus("DISCONNECTED", err.message);
      return { success: false, error: err.message };
    }
  }

  async sendTemplatedEmail(params: CustomTemplatedEmailParams): Promise<EmailResult> {
    const { transporter, config, error } = await this.createTransporter();
    const {
      toEmail,
      subject,
      text,
      html,
      bookingId,
      eventId,
      passId,
      emailJobId,
      attemptNumber = 1,
      attachments = [],
    } = params;

    if (!transporter) {
      await this.logEmail(toEmail, subject, "FAILED", error || "SMTP not configured", {
        bookingId,
        eventId,
        passId,
        emailJobId,
        attemptNumber,
        deliveryStatus: "FAILED",
      });
      await this.updateStatus("DISCONNECTED", error || "SMTP not configured");
      return { success: false, error: error || "SMTP not configured" };
    }

    try {
      const info = await transporter.sendMail(
        this.buildMessageOptions(config, {
          to: toEmail,
          subject,
          text,
          html,
          attachments,
        })
      );

      const providerResponse = {
        messageId: info.messageId,
        accepted: info.accepted,
        rejected: info.rejected,
        response: info.response,
        envelope: info.envelope,
      };

      await this.logEmail(toEmail, subject, "SENT", undefined, {
        bookingId,
        eventId,
        passId,
        emailJobId,
        providerMessageId: info.messageId,
        providerResponse,
        deliveryStatus: "ACCEPTED",
        attemptNumber,
      });
      void this.updateStatus("CONNECTED", undefined, true);
      return {
        success: true,
        messageId: info.messageId,
        providerResponse,
      };
    } catch (err: any) {
      const errMsg = err?.message || "SMTP send error";
      if (pooledTransporter && /socket|connection|timeout|closed|ECONN/i.test(errMsg)) {
        try {
          pooledTransporter.transporter.close();
        } catch {}
        pooledTransporter = null;
      }
      const providerResponse = {
        code: err?.code,
        responseCode: err?.responseCode,
        response: err?.response,
        command: err?.command,
      };
      await this.logEmail(toEmail, subject, "FAILED", errMsg, {
        bookingId,
        eventId,
        passId,
        emailJobId,
        providerResponse,
        deliveryStatus: "FAILED",
        attemptNumber,
      });
      void this.updateStatus("DISCONNECTED", errMsg);
      return {
        success: false,
        error: errMsg,
        providerResponse,
      };
    }
  }

  async sendApprovalPaymentEmail(params: ApprovalPaymentEmailParams): Promise<EmailResult> {
    const { transporter, config, error } = await this.createTransporter();
    const subject = `Approved! Complete Payment for ${params.eventTitle} [${params.enrollmentId}]`;

    if (!transporter) {
      await this.logEmail(params.toEmail, subject, "FAILED", error || "SMTP not configured");
      await this.updateStatus("DISCONNECTED", error || "SMTP not configured");
      return { success: false, error: error || "SMTP not configured" };
    }

    const activeTheme = await getActiveEmailTheme();
    const htmlContent = generateApprovalPaymentEmailHtml({ ...params, theme: activeTheme });
    const bodyPayload = this.resolveThemeMailBody(htmlContent, activeTheme.mailStyle);

    try {
      const info = await transporter.sendMail(
        this.buildMessageOptions(config, {
          to: params.toEmail,
          subject,
          ...bodyPayload,
        })
      );

      await this.logEmail(params.toEmail, subject, "SENT");
      await this.updateStatus("CONNECTED", undefined, true);
      return { success: true, messageId: info.messageId };
    } catch (err: any) {
      await this.logEmail(params.toEmail, subject, "FAILED", err.message);
      await this.updateStatus("DISCONNECTED", err.message);
      return { success: false, error: err.message };
    }
  }

  async sendApprovalRejectedEmail(params: ApprovalRejectedEmailParams): Promise<EmailResult> {
    const { transporter, config, error } = await this.createTransporter();
    const subject = `Registration Update for ${params.eventTitle} [${params.enrollmentId}]`;

    if (!transporter) {
      await this.logEmail(params.toEmail, subject, "FAILED", error || "SMTP not configured");
      await this.updateStatus("DISCONNECTED", error || "SMTP not configured");
      return { success: false, error: error || "SMTP not configured" };
    }

    const activeTheme = await getActiveEmailTheme();
    const htmlContent = generateApprovalRejectedEmailHtml({ ...params, theme: activeTheme });
    const bodyPayload = this.resolveThemeMailBody(htmlContent, activeTheme.mailStyle);

    try {
      const info = await transporter.sendMail(
        this.buildMessageOptions(config, {
          to: params.toEmail,
          subject,
          ...bodyPayload,
        })
      );

      await this.logEmail(params.toEmail, subject, "SENT");
      await this.updateStatus("CONNECTED", undefined, true);
      return { success: true, messageId: info.messageId };
    } catch (err: any) {
      await this.logEmail(params.toEmail, subject, "FAILED", err.message);
      await this.updateStatus("DISCONNECTED", err.message);
      return { success: false, error: err.message };
    }
  }

  async sendEventReminderEmail(params: EventReminderEmailParams): Promise<EmailResult> {
    const { transporter, config, error } = await this.createTransporter();
    const subject = `Reminder: ${params.eventTitle} [${params.passCode}]`;

    if (!transporter) {
      await this.logEmail(params.toEmail, subject, "FAILED", error || "SMTP not configured");
      await this.updateStatus("DISCONNECTED", error || "SMTP not configured");
      return { success: false, error: error || "SMTP not configured" };
    }

    const activeTheme = await getActiveEmailTheme();
    const htmlContent = generateEventReminderEmailHtml({ ...params, theme: activeTheme });
    const bodyPayload = this.resolveThemeMailBody(htmlContent, activeTheme.mailStyle);

    try {
      const info = await transporter.sendMail(
        this.buildMessageOptions(config, {
          to: params.toEmail,
          subject,
          ...bodyPayload,
        })
      );

      await this.logEmail(params.toEmail, subject, "SENT");
      await this.updateStatus("CONNECTED", undefined, true);
      return { success: true, messageId: info.messageId };
    } catch (err: any) {
      await this.logEmail(params.toEmail, subject, "FAILED", err.message);
      await this.updateStatus("DISCONNECTED", err.message);
      return { success: false, error: err.message };
    }
  }

  async sendNewEventAnnouncementEmail(params: NewEventAnnouncementEmailParams): Promise<EmailResult> {
    const { transporter, config, error } = await this.createTransporter();
    const subject = `New Event Alert: ${params.eventTitle} — AWS SBG LJIET`;

    if (!transporter) {
      await this.logEmail(params.toEmail, subject, "FAILED", error || "SMTP not configured");
      await this.updateStatus("DISCONNECTED", error || "SMTP not configured");
      return { success: false, error: error || "SMTP not configured" };
    }

    const activeTheme = await getActiveEmailTheme();
    const htmlContent = generateNewEventAnnouncementEmailHtml({ ...params, theme: activeTheme });
    const bodyPayload = this.resolveThemeMailBody(htmlContent, activeTheme.mailStyle);

    try {
      const info = await transporter.sendMail(
        this.buildMessageOptions(config, {
          to: params.toEmail,
          subject,
          ...bodyPayload,
        })
      );

      await this.logEmail(params.toEmail, subject, "SENT");
      await this.updateStatus("CONNECTED", undefined, true);
      return { success: true, messageId: info.messageId };
    } catch (err: any) {
      await this.logEmail(params.toEmail, subject, "FAILED", err.message);
      await this.updateStatus("DISCONNECTED", err.message);
      return { success: false, error: err.message };
    }
  }

  async sendPasswordResetEmail(toEmail: string, resetUrl: string): Promise<EmailResult> {
    const { transporter, config, error } = await this.createTransporter();
    const subject = "Reset Your AWS SBG LJIET Account Password";

    if (!transporter) {
      await this.logEmail(toEmail, subject, "FAILED", error || "SMTP not configured");
      return { success: false, error: error || "SMTP not configured" };
    }

    const htmlContent = generatePasswordResetEmailHtml(toEmail, resetUrl);

    try {
      const info = await transporter.sendMail(
        this.buildMessageOptions(config, {
          to: toEmail,
          subject,
          html: htmlContent,
        })
      );
      await this.logEmail(toEmail, subject, "SENT");
      return { success: true, messageId: info.messageId };
    } catch (err: any) {
      await this.logEmail(toEmail, subject, "FAILED", err.message);
      return { success: false, error: err.message };
    }
  }

  async sendTestEmail(params: TestEmailParams): Promise<EmailResult> {
    const { transporter, config, error } = await this.createTransporter();

    if (!transporter) {
      await this.updateStatus("DISCONNECTED", error || "SMTP credentials not configured.");
      return { success: false, error: error || "SMTP credentials not configured." };
    }

    const subject = "AWS Student Builder Group LJIET — Email Setup Check";
    const activeTheme = await getActiveEmailTheme();
    const htmlContent = generateTestEmailHtml(activeTheme);
    const bodyPayload = this.resolveThemeMailBody(htmlContent, activeTheme.mailStyle);

    try {
      const info = await transporter.sendMail(
        this.buildMessageOptions(config, {
          to: params.toEmail,
          subject,
          ...bodyPayload,
        })
      );

      await this.logEmail(params.toEmail, subject, "TEST");
      await this.updateStatus("CONNECTED");
      return { success: true, messageId: info.messageId };
    } catch (err: any) {
      await this.logEmail(params.toEmail, subject, "FAILED", err.message);
      await this.updateStatus("DISCONNECTED", err.message);
      return { success: false, error: err.message };
    }
  }

  private async updateStatus(status: "CONNECTED" | "DISCONNECTED", error?: string, incrementSent = false) {
    try {
      const supabase = createAdminClient();
      const { data: existing } = await supabase
        .from("email_settings")
        .select("id, total_sent")
        .limit(1)
        .maybeSingle();

      if (existing) {
        const updatePayload: any = {
          last_tested_at: new Date().toISOString(),
          last_status: status,
          last_error: error || null,
        };
        if (incrementSent) {
          updatePayload.total_sent = (existing.total_sent || 0) + 1;
        }
        await supabase.from("email_settings").update(updatePayload).eq("id", existing.id);
      }
    } catch {
      // Best effort status update
    }
  }

  private async logEmail(
    toEmail: string,
    subject: string,
    status: "SENT" | "DELIVERED" | "FAILED" | "TEST" | "BOUNCED",
    error?: string,
    meta?: {
      bookingId?: string | null;
      eventId?: string | null;
      passId?: string | null;
      emailJobId?: string | null;
      providerMessageId?: string | null;
      providerResponse?: Record<string, any> | null;
      deliveryStatus?: "ACCEPTED" | "DELIVERED" | "BOUNCED" | "FAILED";
      attemptNumber?: number;
    }
  ) {
    try {
      const supabase = createAdminClient();
      const { error: insertErr } = await supabase.from("email_logs").insert({
        booking_id: meta?.bookingId || null,
        event_id: meta?.eventId || null,
        pass_id: meta?.passId || null,
        email_job_id: meta?.emailJobId || null,
        recipient_email: toEmail,
        subject,
        status,
        error_message: error || null,
        provider_message_id: meta?.providerMessageId || null,
        provider_response: meta?.providerResponse || null,
        delivery_status: meta?.deliveryStatus || (status === "FAILED" ? "FAILED" : "ACCEPTED"),
        attempt_number: meta?.attemptNumber || 1,
      });
      if (insertErr) {
        await supabase.from("email_logs").insert({
          booking_id: meta?.bookingId || null,
          recipient_email: toEmail,
          subject,
          status: status === "DELIVERED" ? "SENT" : status === "BOUNCED" ? "FAILED" : status,
          error_message: error || null,
        });
      }
    } catch {
      // Best effort logging
    }
  }
}
