import type { PaymentProvider } from "./types";
import { RazorpayPaymentProvider } from "./razorpay";

export * from "./types";
export * from "./razorpay";

export function getPaymentProvider(providerName?: string): PaymentProvider {
  const provider = providerName || process.env.PAYMENT_PROVIDER || "razorpay";

  switch (provider.toLowerCase()) {
    case "razorpay":
      return new RazorpayPaymentProvider();
    default:
      return new RazorpayPaymentProvider();
  }
}
