export type CertificateFieldType =
  | "attendee_name"
  | "event_name"
  | "event_date"
  | "pass_category"
  | "ticket_id"
  | "registration_id"
  | "department"
  | "college_institution"
  | "custom_text";

export type CertificateFontFamily =
  | "bold"
  | "regular"
  | "black"
  | "serif-bold"
  | "serif-italic";

export interface CertificateTextElement {
  id: string;
  fieldType: CertificateFieldType;
  label: string;
  customText?: string;
  xPercent: number;
  yPercent: number;
  fontSizePercent: number;
  fontFamily: CertificateFontFamily;
  color: string;
  align: "left" | "center" | "right";
  uppercase?: boolean;
  maxWidthPercent?: number;
}

export interface CertificateTemplateConfig {
  eventId: string;
  backgroundDataUrl: string;
  canvasWidth: number;
  canvasHeight: number;
  elements: CertificateTextElement[];
  emailSubject: string;
  emailBody: string;
}

export interface CertificateRecipientData {
  attendeeName: string;
  eventName: string;
  eventDate: string;
  passCategory: string;
  ticketId: string;
  registrationId: string;
  department?: string;
  collegeInstitution?: string;
}

export const CERTIFICATE_FIELD_PALETTE: Array<{
  fieldType: CertificateFieldType;
  label: string;
  sampleValue: string;
  defaultFontFamily: CertificateFontFamily;
  defaultFontSizePercent: number;
  defaultColor: string;
}> = [
  {
    fieldType: "attendee_name",
    label: "Attendee Name",
    sampleValue: "Devansh Joshi",
    defaultFontFamily: "serif-bold",
    defaultFontSizePercent: 4.0,
    defaultColor: "#0F172A",
  },
  {
    fieldType: "event_name",
    label: "Event Name",
    sampleValue: "Netflix N Build — Serverless Streaming on AWS",
    defaultFontFamily: "bold",
    defaultFontSizePercent: 2.0,
    defaultColor: "#1E293B",
  },
  {
    fieldType: "event_date",
    label: "Event Date",
    sampleValue: "27 Dec 2026",
    defaultFontFamily: "regular",
    defaultFontSizePercent: 1.6,
    defaultColor: "#475569",
  },
  {
    fieldType: "pass_category",
    label: "Pass Category",
    sampleValue: "Workshop Pass",
    defaultFontFamily: "bold",
    defaultFontSizePercent: 1.5,
    defaultColor: "#B45309",
  },
  {
    fieldType: "ticket_id",
    label: "Ticket ID",
    sampleValue: "AWS26-L7P8C2",
    defaultFontFamily: "bold",
    defaultFontSizePercent: 1.4,
    defaultColor: "#334155",
  },
  {
    fieldType: "registration_id",
    label: "Registration ID",
    sampleValue: "REG26-ESWP7W",
    defaultFontFamily: "regular",
    defaultFontSizePercent: 1.3,
    defaultColor: "#475569",
  },
  {
    fieldType: "department",
    label: "Department / Branch",
    sampleValue: "Computer Engineering",
    defaultFontFamily: "regular",
    defaultFontSizePercent: 1.5,
    defaultColor: "#334155",
  },
  {
    fieldType: "college_institution",
    label: "College / Institution",
    sampleValue: "LJIET, Ahmedabad",
    defaultFontFamily: "regular",
    defaultFontSizePercent: 1.5,
    defaultColor: "#334155",
  },
  {
    fieldType: "custom_text",
    label: "Custom Static Text",
    sampleValue: "AWS Student Builder Group · LJIET Chapter",
    defaultFontFamily: "bold",
    defaultFontSizePercent: 1.6,
    defaultColor: "#0F172A",
  },
];

export const DEFAULT_CERTIFICATE_ELEMENTS: CertificateTextElement[] = [
  {
    id: "el-attendee-name",
    fieldType: "attendee_name",
    label: "Attendee Name",
    xPercent: 50,
    yPercent: 48,
    fontSizePercent: 4.2,
    fontFamily: "serif-bold",
    color: "#0F172A",
    align: "center",
    uppercase: false,
    maxWidthPercent: 80,
  },
  {
    id: "el-ticket-id",
    fieldType: "ticket_id",
    label: "Ticket ID",
    xPercent: 50,
    yPercent: 84,
    fontSizePercent: 1.4,
    fontFamily: "bold",
    color: "#475569",
    align: "center",
    uppercase: true,
    maxWidthPercent: 50,
  },
];

export function createDefaultCertificateTemplate(eventId = "DEFAULT"): CertificateTemplateConfig {
  return {
    eventId,
    backgroundDataUrl: "",
    canvasWidth: 1600,
    canvasHeight: 1131,
    elements: DEFAULT_CERTIFICATE_ELEMENTS,
    emailSubject: "Your Certificate of Participation – {{event_name}}",
    emailBody: [
      "Hello {{attendee_name}},",
      "",
      "Thank you for attending {{event_name}} with AWS Student Builder Group – LJIET!",
      "",
      "Your personalized Certificate of Participation is attached to this email as a PDF.",
      "",
      "Ticket ID: {{ticket_id}}",
      "",
      "Keep building on AWS!",
      "AWS Student Builder Group – LJIET",
    ].join("\n"),
  };
}

export function resolveCertificateFieldText(
  el: CertificateTextElement,
  recipient: CertificateRecipientData
): string {
  let raw = "";
  switch (el.fieldType) {
    case "attendee_name":
      raw = recipient.attendeeName;
      break;
    case "event_name":
      raw = recipient.eventName;
      break;
    case "event_date":
      raw = recipient.eventDate;
      break;
    case "pass_category":
      raw = recipient.passCategory;
      break;
    case "ticket_id":
      raw = recipient.ticketId;
      break;
    case "registration_id":
      raw = recipient.registrationId;
      break;
    case "department":
      raw = recipient.department || "";
      break;
    case "college_institution":
      raw = recipient.collegeInstitution || "";
      break;
    case "custom_text":
      raw = el.customText || el.label || "";
      break;
    default:
      raw = "";
  }
  const trimmed = String(raw || "").trim();
  return el.uppercase ? trimmed.toUpperCase() : trimmed;
}
