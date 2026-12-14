"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Mail, ArrowLeft, KeyRound, CheckCircle2, AlertCircle } from "lucide-react";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { Button } from "@/components/common/Button";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSentMessage(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/account/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send reset link.");
      setSentMessage(data.message || "Reset link sent to your email!");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-white border border-border-default rounded-card-lg p-6 sm:p-8 shadow-card">
          <div className="text-center mb-6">
            <div className="w-12 h-12 rounded-2xl bg-accent-primary-soft text-[#B45309] flex items-center justify-center mx-auto mb-3">
              <KeyRound className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-black font-display text-content-primary">
              Forgot Password
            </h1>
            <p className="text-xs text-content-secondary mt-1">
              Enter your registered email address and we&apos;ll send you a secure reset link.
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-input bg-semantic-danger-soft border border-semantic-danger/30 text-semantic-danger text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {sentMessage ? (
            <div className="p-4 rounded-card bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs space-y-3 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <p className="font-bold">{sentMessage}</p>
              <Link href="/account/login" className="inline-block font-bold text-accent-secondary hover:underline">
                Return to Sign In &rarr;
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-content-secondary mb-1.5">
                  Registered Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-content-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-white border border-border-default rounded-input pl-10 pr-3.5 py-2.5 text-sm text-content-primary focus:outline-none focus:border-accent-primary"
                  />
                </div>
              </div>

              <Button type="submit" size="lg" loading={isLoading} pill={false} className="w-full">
                Send Reset Link
              </Button>
            </form>
          )}

          <div className="mt-6 pt-4 border-t border-border-subtle text-center">
            <Link
              href="/account/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-content-secondary hover:text-content-primary"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign In</span>
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
