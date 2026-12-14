export interface CreateOrderParams {
  amount: number; // in INR (not paise; the provider converts to lowest denomination)
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}

export interface PaymentOrderResult {
  orderId: string;
  amount: number; // in INR
  currency: string;
  provider: string;
  keyId?: string;
  rawPayload?: Record<string, any>;
}

export interface VerifyPaymentParams {
  orderId: string;
  paymentId: string;
  signature: string;
}

export interface PaymentVerificationResult {
  verified: boolean;
  orderId: string;
  paymentId: string;
  status: "SUCCESS" | "FAILED";
  amount?: number;
  currency?: string;
  method?: string;
  errorMessage?: string;
}

export interface WebhookEventResult {
  isValid: boolean;
  eventType?: string;
  orderId?: string;
  paymentId?: string;
  status?: "SUCCESS" | "FAILED";
  rawEvent?: any;
}

export interface PaymentProvider {
  readonly name: string;
  createOrder(params: CreateOrderParams): Promise<PaymentOrderResult>;
  verifyPayment(params: VerifyPaymentParams): Promise<PaymentVerificationResult>;
  parseWebhook(rawBody: string, signature: string): Promise<WebhookEventResult>;
}
