"use client";

import React, { useState } from "react";
import { Loader2, ShieldCheck, AlertCircle, CheckCircle2 } from "lucide-react";
import { PaymentConfirmingOverlay } from "@/components/payment/PaymentConfirmingOverlay";

declare global {
  interface Window {
    Razorpay: any;
  }
}

interface RazorpayCheckoutButtonProps {
  amountInPaise: number;
  currency?: string;
  receipt?: string;
  name?: string;
  description?: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  onSuccess?: (verifyData: any) => void;
  onError?: (error: string) => void;
  buttonText?: string;
  className?: string;
  disabled?: boolean;
}

export function RazorpayCheckoutButton({
  amountInPaise,
  currency = "INR",
  receipt,
  name = "AWS COMMUNITY DAY",
  description = "Official Pass Checkout",
  prefill,
  notes,
  onSuccess,
  onError,
  buttonText,
  className = "",
  disabled = false,
}: RazorpayCheckoutButtonProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [isConfirmingPayment, setIsConfirmingPayment] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  // Helper to dynamically load the Razorpay checkout script if not present
  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if (typeof window === "undefined") {
        resolve(false);
        return;
      }
      if (window.Razorpay) {
        resolve(true);
        return;
      }

      const existingScript = document.querySelector(
        'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
      );
      if (existingScript) {
        existingScript.addEventListener("load", () => resolve(true));
        existingScript.addEventListener("error", () => resolve(false));
        return;
      }

      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleCheckout = async () => {
    setIsLoading(true);
    setStatusMessage(null);

    try {
      // 1. Ensure Razorpay checkout script is loaded
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded || !window.Razorpay) {
        throw new Error("Unable to load Razorpay checkout SDK. Please check your connection.");
      }

      // 2. Call backend order creation endpoint
      const orderRes = await fetch("/api/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amountInPaise,
          currency,
          receipt: receipt || `rcpt_${Date.now()}`,
          notes,
        }),
      });

      const orderData = await orderRes.json();

      if (!orderRes.ok || !orderData.order_id) {
        throw new Error(orderData.error || "Failed to create order on server.");
      }

      // 3. Configure Razorpay Standard Checkout options
      const keyId =
        orderData.key_id || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";

      const options = {
        key: keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name,
        description,
        image: "/assets/aws-sbg-logo.png",
        order_id: orderData.order_id,
        prefill: {
          name: prefill?.name || "",
          email: prefill?.email || "",
          contact: prefill?.contact || "",
        },
        notes: {
          receipt: orderData.receipt,
          ...notes,
        },
        theme: {
          color: "#FF9900",
          backdrop_color: "#0B1017",
        },
        handler: async function (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) {
          try {
            setIsLoading(false);
            setIsConfirmingPayment(true);
            setStatusMessage({
              type: "info",
              text: "Verifying payment signature with server...",
            });

            // STEP 3: Send verification payload to backend
            const verifyRes = await fetch("/api/verify-payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                order_id: response.razorpay_order_id,
                payment_id: response.razorpay_payment_id,
                signature: response.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json();

            if (verifyRes.ok && verifyData.success) {
              setIsSuccess(true);
              setStatusMessage({
                type: "success",
                text: `Payment verified successfully! ID: ${response.razorpay_payment_id}`,
              });
              setTimeout(() => {
                setIsLoading(false);
                setIsConfirmingPayment(false);
                if (onSuccess) {
                  onSuccess({
                    ...verifyData,
                    payment_id: response.razorpay_payment_id,
                    order_id: response.razorpay_order_id,
                  });
                }
              }, 700);
            } else {
              setIsLoading(false);
              setIsConfirmingPayment(false);
              throw new Error(verifyData.error || "Payment signature verification failed.");
            }
          } catch (verifyErr: any) {
            setIsLoading(false);
            setIsConfirmingPayment(false);
            const errorMsg = verifyErr.message || "Payment verification failed on server.";
            setStatusMessage({
              type: "error",
              text: errorMsg,
            });
            if (onError) onError(errorMsg);
          }
        },
        modal: {
          ondismiss: function () {
            setIsLoading(false);
            setStatusMessage({
              type: "info",
              text: "Payment window was dismissed or cancelled.",
            });
          },
        },
      };

      const rzpInstance = new window.Razorpay(options);

      // Handle payment failure event
      rzpInstance.on("payment.failed", function (response: any) {
        setIsLoading(false);
        const failMessage =
          response.error?.description ||
          response.error?.reason ||
          "Payment transaction failed or was rejected.";
        setStatusMessage({
          type: "error",
          text: `Payment Failed: ${failMessage}`,
        });
        if (onError) onError(failMessage);
      });

      rzpInstance.open();
    } catch (err: any) {
      setIsLoading(false);
      const errMsg = err.message || "An unexpected error occurred.";
      setStatusMessage({
        type: "error",
        text: errMsg,
      });
      if (onError) onError(errMsg);
    }
  };

  const displayAmount = (amountInPaise / 100).toFixed(amountInPaise % 100 === 0 ? 0 : 2);

  return (
    <div className="w-full space-y-3">
      <button
        type="button"
        id="rzp-checkout-button"
        onClick={handleCheckout}
        disabled={disabled || isLoading}
        className={`w-full py-3.5 px-6 rounded-full font-bold text-white shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-aws-gradient hover:opacity-90 active:scale-[0.98] ${className}`}
      >
        {isLoading ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Processing...</span>
          </>
        ) : (
          <>
            <ShieldCheck className="w-5 h-5 text-semantic-success" />
            <span>{buttonText || `Pay ₹${displayAmount} with Razorpay`}</span>
          </>
        )}
      </button>

      {statusMessage && (
        <div
          className={`p-3 rounded-lg text-xs flex items-start gap-2.5 transition-all animate-fadeIn ${
            statusMessage.type === "success"
              ? "bg-semantic-success-soft border border-semantic-success/40 text-semantic-success"
              : statusMessage.type === "error"
              ? "bg-semantic-danger-soft border border-semantic-danger/40 text-semantic-danger"
              : "bg-bg-elevated border border-border-default text-content-secondary"
          }`}
        >
          {statusMessage.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          )}
          <span className="leading-relaxed">{statusMessage.text}</span>
        </div>
      )}

      {/* Full Screen Cosmic Payment Confirmation Animation */}
      {isConfirmingPayment && (
        <PaymentConfirmingOverlay
          amount={amountInPaise / 100}
          passTypeName={description || name}
          isSuccess={isSuccess}
        />
      )}
    </div>
  );
}
