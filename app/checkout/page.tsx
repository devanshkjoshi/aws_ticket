"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  ShieldCheck,
  CreditCard,
  Lock,
  Sparkles,
  Ticket,
  CheckCircle2,
  Receipt,
} from "lucide-react";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { RazorpayCheckoutButton } from "@/components/checkout/RazorpayCheckoutButton";
import { validateIndianMobileNumber } from "@/lib/validators";

export default function CheckoutPage() {
  const [selectedPass, setSelectedPass] = useState({
    name: "AWS All-Access Builder Pass",
    amountPaise: 49900,
    priceInRupees: 499,
  });

  const [prefill, setPrefill] = useState({
    name: "Alex Mercer",
    email: "alex.mercer@example.com",
    contact: "9876543210",
  });

  const [paymentSuccess, setPaymentSuccess] = useState<any>(null);

  const passes = [
    {
      name: "Test Amount (Min 100 paise)",
      amountPaise: 100,
      priceInRupees: 1,
      tag: "Test Run",
      description: "Minimum Razorpay order (₹1 / 100 paise) for sandbox verification",
    },
    {
      name: "AWS All-Access Builder Pass",
      amountPaise: 49900,
      priceInRupees: 499,
      tag: "Most Popular",
      description: "Full access to AWS Keynotes, Bedrock & Lambda Labs, EKS & AWS GameDay",
    },
    {
      name: "AWS VIP Architect Pass",
      amountPaise: 99900,
      priceInRupees: 999,
      tag: "VIP Access",
      description: "Priority workshop seating, speaker lounge, AWS swag kit & lunch",
    },
  ];

  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />

      <main className="flex-1 max-w-xl mx-auto px-4 py-8 sm:py-12 w-full">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent-primary/10 border border-accent-primary/30 text-accent-primary text-xs font-semibold mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Razorpay Standard Checkout</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black font-display text-content-primary">
            Checkout Pass
          </h1>
          <p className="text-sm text-content-secondary mt-1.5 max-w-sm mx-auto">
            Secure, 256-bit encrypted checkout powered by Razorpay Standard Gateway.
          </p>
        </div>

        {paymentSuccess ? (
          /* Payment Success Card */
          <div className="bg-bg-surface border border-semantic-success/40 rounded-card p-6 text-center space-y-4 shadow-xl">
            <div className="w-16 h-16 rounded-full bg-semantic-success/20 border border-semantic-success flex items-center justify-center mx-auto text-semantic-success">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div>
              <h2 className="text-xl font-bold text-content-primary">Payment Verified Successfully!</h2>
              <p className="text-xs text-content-secondary mt-1">
                Your payment signature has been cryptographically validated on the server.
              </p>
            </div>

            <div className="bg-bg-elevated border border-border-default rounded-lg p-4 text-left text-xs space-y-2 font-mono">
              <div className="flex justify-between text-content-secondary">
                <span>Order ID:</span>
                <span className="text-content-primary font-bold">{paymentSuccess.order_id}</span>
              </div>
              <div className="flex justify-between text-content-secondary">
                <span>Payment ID:</span>
                <span className="text-semantic-success font-bold">{paymentSuccess.payment_id}</span>
              </div>
              <div className="flex justify-between text-content-secondary">
                <span>Status:</span>
                <span className="text-semantic-success font-bold">SUCCESS · CONFIRMED</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPaymentSuccess(null)}
              className="px-6 py-2.5 rounded-full text-xs font-semibold bg-bg-elevated hover:bg-bg-soft text-content-primary transition-all cursor-pointer"
            >
              Make Another Test Payment
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Pass Selection */}
            <div className="space-y-3">
              <label className="text-xs font-semibold text-content-secondary block">
                Select Pass / Amount:
              </label>
              <div className="grid gap-3">
                {passes.map((pass) => (
                  <button
                    key={pass.name}
                    type="button"
                    onClick={() => setSelectedPass(pass)}
                    className={`w-full text-left p-4 rounded-card border transition-all flex items-center justify-between cursor-pointer ${
                      selectedPass.name === pass.name
                        ? "bg-bg-elevated border-accent-primary ring-1 ring-accent-primary"
                        : "bg-bg-surface border-border-default hover:border-border-subtle"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-content-primary">{pass.name}</span>
                        {pass.tag && (
                          <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-accent-primary/20 text-accent-primary border border-accent-primary/30">
                            {pass.tag}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-content-muted">{pass.description}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-lg font-black font-display text-content-primary">
                        ₹{pass.priceInRupees}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Prefill Customer Details */}
            <div className="bg-bg-surface border border-border-default rounded-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-content-secondary">
                <Receipt className="w-4 h-4 text-accent-primary" />
                <span>Customer Contact (Prefill)</span>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] text-content-muted block mb-1">Full Name</label>
                  <input
                    type="text"
                    value={prefill.name}
                    onChange={(e) => setPrefill({ ...prefill, name: e.target.value })}
                    className="w-full bg-bg-elevated border border-border-subtle rounded-md px-2.5 py-1.5 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-content-muted block mb-1">Email</label>
                  <input
                    type="email"
                    value={prefill.email}
                    onChange={(e) => setPrefill({ ...prefill, email: e.target.value })}
                    className="w-full bg-bg-elevated border border-border-subtle rounded-md px-2.5 py-1.5 text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-content-muted block mb-1">Mobile</label>
                  <input
                    type="tel"
                    value={prefill.contact}
                    onChange={(e) => setPrefill({ ...prefill, contact: e.target.value })}
                    maxLength={15}
                    placeholder="98765 43210"
                    className={`w-full bg-bg-elevated border rounded-md px-2.5 py-1.5 text-xs text-content-primary focus:outline-none ${
                      prefill.contact && !validateIndianMobileNumber(prefill.contact).isValid
                        ? "border-semantic-danger focus:border-semantic-danger"
                        : "border-border-subtle focus:border-accent-primary"
                    }`}
                  />
                  {prefill.contact && !validateIndianMobileNumber(prefill.contact).isValid && (
                    <span className="text-[10px] text-semantic-danger mt-1 block">
                      Must be 10 digits starting with 6, 7, 8, or 9
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Order Summary & Pay Button */}
            <div className="bg-bg-surface border border-border-default rounded-card p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
                <div className="flex items-center gap-3">
                  <div className="relative w-10 h-10 rounded-lg bg-bg-elevated border border-border-subtle p-1 flex-shrink-0">
                    <Image
                      src="/assets/aws-sbg-logo.png"
                      alt="AWS Community Day"
                      fill
                      sizes="40px"
                      className="object-contain"
                    />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-content-primary">{selectedPass.name}</h3>
                    <p className="text-[11px] text-content-muted">Amount: {selectedPass.amountPaise} paise</p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xl font-black font-display text-content-primary">
                    ₹{selectedPass.priceInRupees}
                  </span>
                </div>
              </div>

              {/* Razorpay Standard Checkout Component */}
              <RazorpayCheckoutButton
                amountInPaise={selectedPass.amountPaise}
                currency="INR"
                name="AWS COMMUNITY DAY"
                description={selectedPass.name}
                prefill={prefill}
                buttonText={`Pay ₹${selectedPass.priceInRupees} Now`}
                onSuccess={(data) => setPaymentSuccess(data)}
              />

              <div className="flex items-center justify-center gap-2 pt-2 text-[11px] text-content-muted">
                <Lock className="w-3.5 h-3.5 text-accent-primary" />
                <span>Protected by Razorpay 256-Bit SSL Encryption</span>
              </div>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
