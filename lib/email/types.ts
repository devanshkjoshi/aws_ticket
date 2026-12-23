export interface PassEmailParams {
  toEmail: string;
  attendeeName: string;
  enrollmentId: string;
  passCode: string;
  passType: string;
  eventTitle?: string;
  passUrl?: string;
  eventDate: string;
  eventTime: string;
  venueName: string;
  pdfBuffer?: Buffer;
  pdfFileName?: string;
}

export interface TestEmailParams {
  toEmail: string;
}

export interface ApprovalPaymentEmailParams {
  toEmail: string;
  attendeeName: string;
  enrollmentId: string;
  eventTitle: string;
  passType: string;
  amount: number;
  paymentUrl: string;
  eventDate: string;
  eventTime: string;
  venueName: string;
}

export interface ApprovalRejectedEmailParams {
  toEmail: string;
  attendeeName: string;
  enrollmentId: string;
  eventTitle: string;
  passType: string;
  reason?: string;
  eventsUrl?: string;
}

export interface EventReminderEmailParams {
  toEmail: string;
  attendeeName: string;
  enrollmentId: string;
  eventTitle: string;
  passCode: string;
  passType: string;
  eventDate: string;
  eventTime: string;
  venueName: string;
  passUrl: string;
  customNote?: string;
}

export interface NewEventAnnouncementEmailParams {
  toEmail: string;
  recipientName: string;
  eventTitle: string;
  eventCategory: string;
  eventDate: string;
  eventTime: string;
  venueName: string;
  priceLabel: string;
  offerBadge?: string;
  eventUrl: string;
  bookingUrl: string;
  customNote?: string;
}

export interface CustomTemplatedEmailParams {
  toEmail: string;
  subject: string;
  text: string;
  html?: string;
  bookingId?: string | null;
  eventId?: string | null;
  passId?: string | null;
  emailJobId?: string | null;
  attemptNumber?: number;
  attachments?: Array<{
    filename: string;
    content: Buffer;
    contentType?: string;
  }>;
}

export interface EmailResult {
  success: boolean;
  messageId?: string;
  providerResponse?: Record<string, any>;
  error?: string;
}

export interface EmailProvider {
  readonly name: string;
  sendPassEmail(params: PassEmailParams): Promise<EmailResult>;
  sendTemplatedEmail(params: CustomTemplatedEmailParams): Promise<EmailResult>;
  sendApprovalPaymentEmail(params: ApprovalPaymentEmailParams): Promise<EmailResult>;
  sendApprovalRejectedEmail(params: ApprovalRejectedEmailParams): Promise<EmailResult>;
  sendEventReminderEmail(params: EventReminderEmailParams): Promise<EmailResult>;
  sendNewEventAnnouncementEmail(params: NewEventAnnouncementEmailParams): Promise<EmailResult>;
  sendPasswordResetEmail(toEmail: string, resetUrl: string): Promise<EmailResult>;
  sendTestEmail(params: TestEmailParams): Promise<EmailResult>;
  verifyConnection(): Promise<{ connected: boolean; error?: string }>;
}
