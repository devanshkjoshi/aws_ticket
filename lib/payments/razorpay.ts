import crypto from "crypto";
import Razorpay from "razorpay";
import type {
  PaymentProvider,
  CreateOrderParams,
  PaymentOrderResult,
  VerifyPaymentParams,
  PaymentVerificationResult,
  WebhookEventResult,
} from "./types";

export class RazorpayPaymentProvider implements PaymentProvider {
  readonly name = "razorpay";
  private keyId: string;
  private keySecret: string;
  private webhookSecret: string;
  private client: Razorpay | null = null;

  constructor() {
    this.keyId = process.env.RAZORPAY_KEY_ID || "";
    this.keySecret = process.env.RAZORPAY_KEY_SECRET || "";
    this.webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || "";

    if (this.keyId && this.keySecret) {
      this.client = new Razorpay({
        key_id: this.keyId,
        key_secret: this.keySecret,
      });
    }
  }

  async createOrder(params: CreateOrderParams): Promise<PaymentOrderResult> {
    if (!this.client) {
      throw new Error(
        "Razorpay credentials missing: RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is not configured in environment variables."
      );
    }

    // Razorpay requires amount in paise (1 INR = 100 paise)
    const amountInPaise = Math.round(params.amount * 100);

    const order = await this.client.orders.create({
      amount: amountInPaise,
      currency: params.currency || "INR",
      receipt: params.receipt,
      notes: params.notes,
    });

    return {
      orderId: order.id,
      amount: params.amount,
      currency: order.currency || "INR",
      provider: this.name,
      keyId: this.keyId,
      rawPayload: order as any,
    };
  }

  async verifyPayment(params: VerifyPaymentParams): Promise<PaymentVerificationResult> {
    if (!this.keySecret) {
      throw new Error("RAZORPAY_KEY_SECRET is not configured.");
    }

    const { orderId, paymentId, signature } = params;

    // 1. Signature Verification via HMAC-SHA256
    const expectedSignature = crypto
      .createHmac("sha256", this.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    const expectedBuf = Buffer.from(expectedSignature, "utf-8");
    const sigBuf = Buffer.from(signature || "", "utf-8");

    const isSignatureValid =
      expectedBuf.length === sigBuf.length &&
      crypto.timingSafeEqual(expectedBuf, sigBuf);

    if (!isSignatureValid) {
      return {
        verified: false,
        orderId,
        paymentId,
        status: "FAILED",
        errorMessage: "Payment signature mismatch: Verification failed.",
      };
    }

    // 2. Query Razorpay API to confirm payment capture status and order match
    if (this.client) {
      try {
        const paymentDetails = await this.client.payments.fetch(paymentId);
        if (paymentDetails.order_id && paymentDetails.order_id !== orderId) {
          return {
            verified: false,
            orderId,
            paymentId,
            status: "FAILED",
            errorMessage: "Payment order ID mismatch.",
          };
        }

        const isCapturedOrAuthorized =
          paymentDetails.status === "captured" || paymentDetails.status === "authorized";

        if (!isCapturedOrAuthorized) {
          return {
            verified: false,
            orderId,
            paymentId,
            status: "FAILED",
            errorMessage: `Payment status is ${paymentDetails.status}, expected captured/authorized.`,
          };
        }

        return {
          verified: true,
          orderId,
          paymentId,
          status: "SUCCESS",
          amount: Number(paymentDetails.amount) / 100,
          currency: paymentDetails.currency,
          method: paymentDetails.method,
        };
      } catch (err: any) {
        return {
          verified: false,
          orderId,
          paymentId,
          status: "FAILED",
          errorMessage: `Failed to confirm payment status with Razorpay: ${err.message}`,
        };
      }
    }

    return {
      verified: true,
      orderId,
      paymentId,
      status: "SUCCESS",
    };
  }

  async parseWebhook(rawBody: string, signature: string): Promise<WebhookEventResult> {
    if (!this.webhookSecret) {
      throw new Error("RAZORPAY_WEBHOOK_SECRET is not configured.");
    }

    const expectedSignature = crypto
      .createHmac("sha256", this.webhookSecret)
      .update(rawBody)
      .digest("hex");

    const expectedBuf = Buffer.from(expectedSignature, "utf-8");
    const sigBuf = Buffer.from(signature || "", "utf-8");

    const isValid =
      expectedBuf.length === sigBuf.length &&
      crypto.timingSafeEqual(expectedBuf, sigBuf);

    if (!isValid) {
      return { isValid: false };
    }

    try {
      const event = JSON.parse(rawBody);
      const paymentEntity = event?.payload?.payment?.entity;
      const orderId = paymentEntity?.order_id;
      const paymentId = paymentEntity?.id;

      return {
        isValid: true,
        eventType: event.event,
        orderId,
        paymentId,
        status: event.event === "payment.captured" ? "SUCCESS" : "FAILED",
        rawEvent: event,
      };
    } catch {
      return { isValid: false };
    }
  }
}
