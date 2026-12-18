import type {
  PassEmailParams,
  ApprovalPaymentEmailParams,
  ApprovalRejectedEmailParams,
  EventReminderEmailParams,
  NewEventAnnouncementEmailParams,
} from "./types";
import { wrapTransactionalEmailHtml } from "./template-engine";
import type { EmailThemeConfig } from "./theme";

function wrapEmailShell(params: {
  title: string;
  eyebrow?: string;
  heading: string;
  subheading?: string;
  badgeText: string;
  badgeStyle: "success" | "info" | "warning" | "danger";
  bodyHtml: string;
  theme?: Partial<EmailThemeConfig> | null;
}): string {
  return wrapTransactionalEmailHtml(params);
}

export function generatePassEmailHtml(
  params: PassEmailParams & { theme?: Partial<EmailThemeConfig> | null }
): string {
  const {
    attendeeName,
    enrollmentId,
    passCode,
    passType,
    eventTitle = "AWS Student Builder Group Event",
    passUrl,
    eventDate,
    eventTime,
    venueName,
  } = params;

  const bodyHtml = `
    <p style="font-size:16px;font-weight:700;color:#0F172A;margin:0 0 8px 0;">
      Hi ${attendeeName},
    </p>
    <p style="font-size:14px;line-height:1.6;color:#475569;margin:0 0 18px 0;">
      Your registration for <strong>${eventTitle}</strong> is confirmed! Your official printable PDF ticket with your single-entry QR code is attached to this email.
    </p>

    <div style="background:#161E2D;color:#FFFFFF;border-radius:12px;padding:14px 16px;text-align:center;margin-bottom:18px;">
      <div style="font-size:10px;text-transform:uppercase;letter-spacing:1.6px;color:#FF9900;font-weight:700;margin-bottom:4px;">
        Official Booking ID
      </div>
      <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:20px;font-weight:800;letter-spacing:2px;color:#FFFFFF;">
        #${passCode}
      </div>
    </div>

    <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:16px;margin-bottom:20px;">
      <table width="100%" cellpadding="6" cellspacing="0" style="font-size:13px;">
        <tr><td style="color:#64748B;">Event</td><td style="text-align:right;font-weight:700;color:#0F172A;">${eventTitle}</td></tr>
        <tr><td style="color:#64748B;">Attendee</td><td style="text-align:right;font-weight:700;color:#0F172A;">${attendeeName}</td></tr>
        <tr><td style="color:#64748B;">Attendee ID</td><td style="text-align:right;font-weight:700;color:#0F172A;">${enrollmentId}</td></tr>
        <tr><td style="color:#64748B;">Pass Tier</td><td style="text-align:right;font-weight:700;color:#0F172A;">${passType}</td></tr>
        <tr><td style="color:#64748B;">Date &amp; Time</td><td style="text-align:right;font-weight:700;color:#0F172A;">${eventDate} · ${eventTime}</td></tr>
        <tr><td style="color:#64748B;">Venue</td><td style="text-align:right;font-weight:700;color:#0F172A;">${venueName}</td></tr>
      </table>
    </div>

    ${
      passUrl
        ? `
    <div style="text-align:center;margin:20px 0;">
      <a href="${passUrl}" style="display:inline-block;background:#FF9900;color:#16191F;text-decoration:none;font-weight:800;font-size:14px;padding:13px 26px;border-radius:10px;">
        View Digital QR Ticket &rarr;
      </a>
    </div>`
        : ""
    }

    <div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:12px;padding:14px 16px;font-size:12px;color:#78350F;line-height:1.6;">
      <strong style="display:block;margin-bottom:4px;color:#92400E;">Check-In Instructions:</strong>
      • Keep your QR pass ready (on phone or printed PDF) for single-entry verification.<br>
      • Carry a valid college or government photo ID.<br>
      • Please arrive 15 minutes before your track starts.
    </div>
  `;

  return wrapEmailShell({
    title: `Pass Confirmed — ${eventTitle}`,
    heading: eventTitle,
    subheading: "Official Event Registration & QR Pass",
    badgeText: "✓ Ticket Confirmed",
    badgeStyle: "success",
    bodyHtml,
    theme: params.theme,
  });
}

export function generateApprovalPaymentEmailHtml(
  params: ApprovalPaymentEmailParams & { theme?: Partial<EmailThemeConfig> | null }
): string {
  const {
    attendeeName,
    enrollmentId,
    eventTitle,
    passType,
    amount,
    paymentUrl,
    eventDate,
    eventTime,
    venueName,
  } = params;

  const bodyHtml = `
    <p style="font-size:16px;font-weight:700;color:#0F172A;margin:0 0 8px 0;">
      Hi ${attendeeName},
    </p>
    <p style="font-size:14px;line-height:1.6;color:#475569;margin:0 0 18px 0;">
      Great news! Our organizing team has reviewed and approved your application for <strong>${eventTitle}</strong>. Complete your payment using the link below to unlock your official QR ticket and PDF pass.
    </p>

    <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:16px;margin-bottom:20px;">
      <table width="100%" cellpadding="6" cellspacing="0" style="font-size:13px;">
        <tr><td style="color:#64748B;">Event</td><td style="text-align:right;font-weight:700;color:#0F172A;">${eventTitle}</td></tr>
        <tr><td style="color:#64748B;">Attendee ID</td><td style="text-align:right;font-weight:700;color:#0F172A;">${enrollmentId}</td></tr>
        <tr><td style="color:#64748B;">Pass Tier</td><td style="text-align:right;font-weight:700;color:#0F172A;">${passType}</td></tr>
        <tr><td style="color:#64748B;">Date &amp; Time</td><td style="text-align:right;font-weight:700;color:#0F172A;">${eventDate} · ${eventTime}</td></tr>
        <tr><td style="color:#64748B;">Venue</td><td style="text-align:right;font-weight:700;color:#0F172A;">${venueName}</td></tr>
        <tr>
          <td style="color:#64748B;border-top:1px solid #E2E8F0;padding-top:10px;font-weight:700;">Amount Payable</td>
          <td style="text-align:right;font-weight:900;font-size:16px;color:#0F172A;border-top:1px solid #E2E8F0;padding-top:10px;">INR ${Number(amount).toFixed(2)}</td>
        </tr>
      </table>
    </div>

    <div style="text-align:center;margin:22px 0;">
      <a href="${paymentUrl}" style="display:inline-block;background:#FF9900;color:#16191F;text-decoration:none;font-weight:800;font-size:14px;padding:14px 28px;border-radius:10px;">
        Complete Payment &amp; Unlock Ticket &rarr;
      </a>
    </div>

    <p style="font-size:12px;color:#64748B;word-break:break-all;margin:0;">
      If the button does not open, copy this link into your browser:<br />
      <a href="${paymentUrl}" style="color:#0972D3;">${paymentUrl}</a>
    </p>
  `;

  return wrapEmailShell({
    title: `Registration Approved — ${eventTitle}`,
    heading: "Registration Approved!",
    subheading: eventTitle,
    badgeText: "✓ Approved · Payment Pending",
    badgeStyle: "info",
    bodyHtml,
    theme: params.theme,
  });
}

export function generateApprovalRejectedEmailHtml(
  params: ApprovalRejectedEmailParams & { theme?: Partial<EmailThemeConfig> | null }
): string {
  const {
    attendeeName,
    enrollmentId,
    eventTitle,
    passType,
    reason,
    eventsUrl = "https://aws-sbg-ljiet.vercel.app",
  } = params;

  const bodyHtml = `
    <p style="font-size:16px;font-weight:700;color:#0F172A;margin:0 0 8px 0;">
      Hi ${attendeeName},
    </p>
    <p style="font-size:14px;line-height:1.6;color:#475569;margin:0 0 18px 0;">
      Thank you for applying for <strong>${eventTitle}</strong> (${passType}). After reviewing current seat capacity and eligibility, we are unable to approve your registration request at this time.
    </p>

    <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:16px;margin-bottom:18px;">
      <table width="100%" cellpadding="6" cellspacing="0" style="font-size:13px;">
        <tr><td style="color:#64748B;">Event</td><td style="text-align:right;font-weight:700;color:#0F172A;">${eventTitle}</td></tr>
        <tr><td style="color:#64748B;">Attendee ID</td><td style="text-align:right;font-weight:700;color:#0F172A;">${enrollmentId}</td></tr>
        <tr><td style="color:#64748B;">Pass Tier</td><td style="text-align:right;font-weight:700;color:#0F172A;">${passType}</td></tr>
      </table>
    </div>

    ${
      reason
        ? `
    <div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:12px;padding:14px 16px;margin-bottom:20px;font-size:13px;color:#7F1D1D;">
      <strong style="display:block;margin-bottom:4px;">Note from Organizers:</strong>
      ${reason}
    </div>`
        : ""
    }

    <p style="font-size:13px;line-height:1.6;color:#475569;margin:0 0 18px 0;">
      No payment was collected for this application. You are welcome to explore our other upcoming AWS Student Builder Group sessions below.
    </p>

    <div style="text-align:center;margin:20px 0;">
      <a href="${eventsUrl}" style="display:inline-block;background:#161E2D;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:13px;padding:12px 24px;border-radius:10px;">
        Browse Other AWS Events &rarr;
      </a>
    </div>
  `;

  return wrapEmailShell({
    title: `Registration Update — ${eventTitle}`,
    heading: "Registration Status Update",
    subheading: eventTitle,
    badgeText: "Application Not Approved",
    badgeStyle: "danger",
    bodyHtml,
    theme: params.theme,
  });
}

export function generatePasswordResetEmailHtml(toEmail: string, resetUrl: string): string {
  const bodyHtml = `
    <p style="font-size:14px;line-height:1.6;color:#475569;margin:0 0 18px 0;">
      We received a request to reset the password for your attendee account (<strong>${toEmail}</strong>). Click the button below to choose a new password:
    </p>
    <div style="text-align:center;margin:22px 0;">
      <a href="${resetUrl}" style="display:inline-block;background:#FF9900;color:#16191F;text-decoration:none;font-weight:800;font-size:14px;padding:14px 28px;border-radius:10px;">
        Set New Password &rarr;
      </a>
    </div>
    <p style="font-size:12px;color:#64748B;word-break:break-all;margin:0 0 12px 0;">
      If the button does not work, copy this link into your browser:<br />
      <a href="${resetUrl}" style="color:#0972D3;">${resetUrl}</a>
    </p>
    <p style="font-size:11px;color:#94A3B8;margin:0;">
      If you did not request a password reset, you can safely ignore this email.
    </p>
  `;

  return wrapEmailShell({
    title: "Reset Your AWS SBG LJIET Password",
    heading: "Password Reset Request",
    subheading: "Attendee Account Security",
    badgeText: "Security Action Required",
    badgeStyle: "warning",
    bodyHtml,
  });
}

export function generateTestEmailHtml(): string {
  const bodyHtml = `
    <p style="font-size:14px;line-height:1.6;color:#475569;margin:0 0 14px 0;">
      Your organizer SMTP email integration for <strong>AWS Student Builder Group (LJIET Chapter)</strong> is live and delivering properly.
    </p>
    <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:12px 14px;font-size:12px;color:#475569;">
      Timestamp: <strong>${new Date().toISOString()}</strong>
    </div>
  `;

  return wrapEmailShell({
    title: "AWS SBG LJIET — SMTP Test Successful",
    heading: "SMTP Connection Verified",
    subheading: "Email Delivery Diagnostic",
    badgeText: "✓ Connected",
    badgeStyle: "success",
    bodyHtml,
  });
}

export function generateEventReminderEmailHtml(
  params: EventReminderEmailParams & { theme?: Partial<EmailThemeConfig> | null }
): string {
  const {
    attendeeName,
    enrollmentId,
    eventTitle,
    passCode,
    passType,
    eventDate,
    eventTime,
    venueName,
    passUrl,
    customNote,
  } = params;

  const bodyHtml = `
    <p style="font-size:14px;line-height:1.6;color:#475569;margin:0 0 16px 0;">
      Hi <strong>${attendeeName}</strong>, this is a friendly reminder for your upcoming event with <strong>AWS Student Builder Group (LJIET Chapter)</strong>. Keep your QR code handy at the entry gate!
    </p>

    ${customNote ? `
      <div style="background:#FFF8EB;border:1px solid #FDE68A;border-left:4px solid #FF9900;border-radius:10px;padding:12px 14px;margin-bottom:16px;font-size:13px;color:#92400E;">
        <strong style="display:block;margin-bottom:4px;">Organizer Note</strong>
        ${customNote}
      </div>
    ` : ""}

    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;margin-bottom:18px;">
      <tr>
        <td style="padding:16px 18px;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#64748B;letter-spacing:0.5px;">Pass Code &amp; Holder</div>
          <div style="font-family:ui-monospace,monospace;font-size:16px;font-weight:900;color:#161E2D;margin-top:4px;">#${passCode} · ${passType}</div>
          <div style="font-size:12px;color:#475569;margin-top:2px;">ID: ${enrollmentId}</div>
          <div style="border-top:1px dashed #CBD5E1;margin:12px 0;"></div>
          <div style="font-size:13px;color:#334155;line-height:1.6;">
            <strong>Date:</strong> ${eventDate}<br />
            <strong>Time:</strong> ${eventTime}<br />
            <strong>Venue:</strong> ${venueName}
          </div>
        </td>
      </tr>
    </table>

    <div style="text-align:center;margin:20px 0;">
      <a href="${passUrl}" style="display:inline-block;background:#FF9900;color:#16191F;text-decoration:none;font-weight:800;font-size:14px;padding:13px 26px;border-radius:10px;">
        Open Digital QR Pass &rarr;
      </a>
    </div>
  `;

  return wrapEmailShell({
    title: `Event Reminder: ${eventTitle}`,
    heading: `See You Soon at ${eventTitle}`,
    subheading: "Upcoming Event Reminder",
    badgeText: "Reminder · QR Ready",
    badgeStyle: "info",
    bodyHtml,
    theme: params.theme,
  });
}

export function generateNewEventAnnouncementEmailHtml(
  params: NewEventAnnouncementEmailParams & { theme?: Partial<EmailThemeConfig> | null }
): string {
  const {
    recipientName,
    eventTitle,
    eventCategory,
    eventDate,
    eventTime,
    venueName,
    priceLabel,
    offerBadge,
    eventUrl,
    bookingUrl,
    customNote,
  } = params;

  const bodyHtml = `
    <p style="font-size:14px;line-height:1.6;color:#475569;margin:0 0 16px 0;">
      Hi <strong>${recipientName}</strong>, as a valued past attendee of <strong>AWS Student Builder Group (LJIET)</strong>, we&apos;re excited to invite you to our upcoming session!
    </p>

    ${customNote ? `
      <div style="background:#FFF8EB;border:1px solid #FDE68A;border-left:4px solid #FF9900;border-radius:10px;padding:12px 14px;margin-bottom:16px;font-size:13px;color:#92400E;">
        ${customNote}
      </div>
    ` : ""}

    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;margin-bottom:18px;">
      <tr>
        <td style="padding:18px;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#0972D3;letter-spacing:0.6px;">${eventCategory}</div>
          <div style="font-size:18px;font-weight:900;color:#161E2D;margin-top:4px;">${eventTitle}</div>
          ${offerBadge ? `<div style="display:inline-block;margin-top:6px;padding:3px 10px;border-radius:999px;background:#ECFDF5;border:1px solid #A7F3D0;color:#065F46;font-size:11px;font-weight:800;">${offerBadge}</div>` : ""}
          <div style="border-top:1px solid #E2E8F0;margin:12px 0;"></div>
          <div style="font-size:13px;color:#334155;line-height:1.65;">
            <strong>Date:</strong> ${eventDate}<br />
            <strong>Time:</strong> ${eventTime}<br />
            <strong>Venue:</strong> ${venueName}<br />
            <strong>Passes:</strong> <span style="font-weight:800;color:#161E2D;">${priceLabel}</span>
          </div>
        </td>
      </tr>
    </table>

    <div style="text-align:center;margin:20px 0;">
      <a href="${bookingUrl}" style="display:inline-block;background:#FF9900;color:#16191F;text-decoration:none;font-weight:800;font-size:14px;padding:13px 26px;border-radius:10px;margin-right:8px;">
        Reserve Your Pass &rarr;
      </a>
      <a href="${eventUrl}" style="display:inline-block;background:#161E2D;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:13px;padding:13px 20px;border-radius:10px;">
        View Details
      </a>
    </div>
  `;

  return wrapEmailShell({
    title: `New Event: ${eventTitle}`,
    heading: `You&apos;re Invited: ${eventTitle}`,
    subheading: "New AWS SBG Session Announced",
    badgeText: offerBadge || "Registrations Open",
    badgeStyle: "warning",
    bodyHtml,
    theme: params.theme,
  });
}
