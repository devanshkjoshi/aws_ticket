"use client";

import React, { useEffect, useState, Suspense } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  ChevronRight,
  CreditCard,
  Smartphone,
  Building2,
  Wallet,
  AlertCircle,
  Loader2,
  Lock,
} from "lucide-react";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { Button } from "@/components/common/Button";
import { PaymentConfirmingOverlay } from "@/components/payment/PaymentConfirmingOverlay";

function PaymentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryOrderId = searchParams.get("orderId");

  const [orderData, setOrderData] = useState<any>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isConfirmingPayment, setIsConfirmingPayment] = useState(false);
  const [isVerificationSuccess, setIsVerificationSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    // Load order data from session storage
    const stored = sessionStorage.getItem("aws_sbg_order_data");
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        setOrderData(parsed);
      } catch {
        // ignore parse error
      }
    }
  }, [router]);

  const openRazorpayCheckout = () => {
    if (!orderData) {
      setErrorMessage("Order details missing. Please restart booking.");
      return;
    }

    if (typeof window === "undefined" || !(window as any).Razorpay) {
      setErrorMessage("Razorpay checkout SDK is loading. Please try again in a moment.");
      return;
    }

    setIsProcessing(true);
    setErrorMessage(null);

    const options = {
      key: orderData.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "",
      amount: Math.round(orderData.amount * 100),
      currency: orderData.currency || "INR",
      name: "AWS COMMUNITY DAY",
      description: "AWS Cloud & Builder Events 2026 Pass",
      image: "/assets/aws-sbg-logo.png",
      order_id: orderData.orderId,
      handler: async function (response: any) {
        try {
          setIsProcessing(false);
          setIsConfirmingPayment(true);
          // Re-verify strictly on the server
          const verifyRes = await fetch("/api/payment/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            }),
          });

          const verifyData = await verifyRes.json();

          if (verifyRes.ok && verifyData.success) {
            setIsVerificationSuccess(true);
            sessionStorage.removeItem("aws_sbg_order_data");
            // Brief 800ms pause to show 100% confirmed state before seamless redirect
            setTimeout(() => {
              window.location.href = `/payment-success?passId=${verifyData.passId}`;
            }, 800);
          } else {
            setIsConfirmingPayment(false);
            throw new Error(verifyData.error || "Server payment verification failed.");
          }
        } catch (err: any) {
          setIsConfirmingPayment(false);
          setIsProcessing(false);
          setErrorMessage(err.message || "Payment verification failed on server.");
        }
      },
      prefill: {
        name: orderData.attendee?.fullName || "",
        email: orderData.attendee?.email || "",
        contact: orderData.attendee?.mobileNumber || "",
      },
      notes: {
        bookingId: orderData.bookingId,
        enrollmentId: orderData.attendee?.enrollmentId || "",
      },
      theme: {
        color: "#FF9900",
        backdrop_color: "#0B1017",
      },
      modal: {
        ondismiss: function () {
          setIsProcessing(false);
        },
      },
    };

    try {
      const rzp = new (window as any).Razorpay(options);
      rzp.on("payment.failed", function (response: any) {
        setIsProcessing(false);
        setErrorMessage(
          response.error?.description || "Payment was rejected or cancelled by the bank."
        );
      });
      rzp.open();
    } catch (err: any) {
      setIsProcessing(false);
      setErrorMessage(err.message || "Failed to initialize Razorpay checkout.");
    }
  };

  const paymentMethods = [
    {
      title: "UPI",
      subtitle: "Pay using Google Pay, PhonePe, Paytm, BHIM",
      icon: Smartphone,
      accent: "text-semantic-success",
    },
    {
      title: "Cards",
      subtitle: "Visa, Mastercard, RuPay, Maestro",
      icon: CreditCard,
      accent: "text-accent-primary",
    },
    {
      title: "Net Banking",
      subtitle: "All major Indian banks",
      icon: Building2,
      accent: "text-accent-blue",
    },
    {
      title: "Wallet",
      subtitle: "Paytm, PhonePe, Amazon Pay, etc.",
      icon: Wallet,
      accent: "text-accent-secondary",
    },
  ];

  return (
    <main className="flex-1 max-w-md mx-auto px-4 py-8 sm:py-12 w-full">
      {/* Header */}
      <div className="text-center mb-6">
        <h1 className="text-2xl sm:text-3xl font-black font-display text-content-primary">
          Complete Payment
        </h1>
        <p className="text-xs text-content-secondary mt-1 flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-semantic-success" />
          <span>Secure payments powered by Razorpay</span>
        </p>
      </div>

      {/* Error Message */}
      {errorMessage && (
        <div className="mb-5 bg-semantic-danger-soft border border-semantic-danger/40 rounded-input p-3 flex items-start gap-2.5 text-xs text-semantic-danger">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Order Summary Card (Screen 5) */}
      <div className="bg-bg-surface border border-border-default rounded-card p-4 sm:p-5 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative w-12 h-12 rounded-input bg-bg-elevated p-1 flex-shrink-0 border border-border-subtle">
              <Image
                src="/assets/aws-sbg-logo.png"
                alt="AWS Community Day"
                fill
                sizes="48px"
                className="object-contain"
              />
            </div>
            <div>
              <h2 className="text-sm font-bold text-content-primary">AWS Community Day</h2>
              <p className="text-[11px] text-content-muted">
                AWS Cloud Events 2026 · {orderData?.passTypeName || "AWS All-Access Pass"}
              </p>
              <p className="text-[10px] font-mono text-content-secondary mt-0.5">
                Order #{orderData?.orderId?.slice(-8) || queryOrderId?.slice(-8) || "TCP26"}
              </p>
            </div>
          </div>
          <div className="text-right">
            <span className="text-xl font-black font-display text-content-primary">
              ₹{orderData?.amount || 499}
            </span>
          </div>
        </div>

        {orderData?.attendee && (
          <div className="mt-3.5 pt-3 border-t border-border-subtle flex flex-wrap items-center gap-2 text-[11px] text-content-secondary">
            <span className="font-semibold text-content-primary">{orderData.attendee.fullName}</span>
            <span>•</span>
            <span className="font-mono text-accent-primary">{orderData.attendee.enrollmentId}</span>
            {orderData.attendee.department && (
              <>
                <span>•</span>
                <span>{orderData.attendee.department}</span>
              </>
            )}
            {orderData.attendee.gender && (
              <>
                <span>•</span>
                <span>{orderData.attendee.gender}</span>
              </>
            )}
            {orderData.attendee.foodOption && (
              <>
                <span>•</span>
                <span className="px-2 py-0.5 rounded-full bg-accent-primary/10 border border-accent-primary/30 text-accent-secondary font-medium">
                  {orderData.attendee.foodOption === "Jain" ? "🍃 Jain Food" : "🍽️ Regular Food"}
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Payment Method Selector List (Screen 5) */}
      <div className="mb-6">
        <span className="text-xs font-semibold text-content-secondary block mb-2.5">
          Select a payment method
        </span>
        <div className="space-y-2.5">
          {paymentMethods.map((method) => {
            const Icon = method.icon;
            return (
              <button
                key={method.title}
                type="button"
                onClick={openRazorpayCheckout}
                disabled={isProcessing}
                className="w-full bg-bg-surface border border-border-default hover:border-accent-primary hover:bg-bg-elevated transition-all rounded-card p-3.5 flex items-center justify-between text-left group"
              >
                <div className="flex items-center gap-3.5">
                  <div className={`p-2.5 rounded-input bg-bg-elevated ${method.accent}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-content-primary group-hover:text-accent-primary transition-colors">
                      {method.title}
                    </h3>
                    <p className="text-[11px] text-content-muted">{method.subtitle}</p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-content-muted group-hover:translate-x-1 group-hover:text-accent-primary transition-all" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Pay CTA */}
      <Button
        size="lg"
        pill={true}
        loading={isProcessing}
        onClick={openRazorpayCheckout}
        className="w-full text-base font-extrabold"
      >
        Pay ₹{orderData?.amount || 499} Now
      </Button>

      {/* Secured by Razorpay Badge */}
      <div className="mt-8 flex items-center justify-center gap-2 text-xs text-content-muted">
        <Lock className="w-3.5 h-3.5 text-accent-primary" />
        <span>Secured by Razorpay · 256-Bit SSL Encryption</span>
      </div>

      {/* Full Screen Cosmic Payment Confirmation Animation */}
      {isConfirmingPayment && (
        <PaymentConfirmingOverlay
          amount={orderData?.amount}
          passTypeName={orderData?.passTypeName}
          orderId={orderData?.orderId}
          isSuccess={isVerificationSuccess}
        />
      )}
    </main>
  );
}

export default function PaymentPage() {
  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />
      <Suspense
        fallback={
          <div className="flex-1 flex items-center justify-center text-content-muted">
            <Loader2 className="w-8 h-8 animate-spin text-accent-primary" />
          </div>
        }
      >
        <PaymentContent />
      </Suspense>
      <Footer />
    </div>
  );
}
