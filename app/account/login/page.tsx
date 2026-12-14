"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Mail, Lock, ArrowRight, AlertCircle, UserCheck } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { Button } from "@/components/common/Button";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirect") || "/portal";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (signInError) {
        throw new Error(signInError.message);
      }

      router.push(redirectTo);
      router.refresh();
    } catch (err: any) {
      setError(err.message || "Invalid email or password.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="flex-1 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-border-default rounded-card-lg p-6 sm:p-8 shadow-card">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-accent-primary-soft text-[#B45309] flex items-center justify-center mx-auto mb-3">
            <UserCheck className="w-6 h-6" />
          </div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-accent-secondary block mb-1">
            AWS Student Builder Group · LJIET
          </span>
          <h1 className="text-2xl font-black font-display text-content-primary">
            Sign In to Attendee Portal
          </h1>
          <p className="text-xs text-content-secondary mt-1">
            Access your booked QR passes &amp; auto-fill details during event registration.
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-input bg-semantic-danger-soft border border-semantic-danger/30 text-semantic-danger text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-content-secondary mb-1.5">
              Email Address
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

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-content-secondary">
                Password
              </label>
              <Link
                href="/account/forgot-password"
                className="text-xs font-bold text-accent-secondary hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-content-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full bg-white border border-border-default rounded-input pl-10 pr-3.5 py-2.5 text-sm text-content-primary focus:outline-none focus:border-accent-primary"
              />
            </div>
          </div>

          <Button type="submit" size="lg" loading={isLoading} pill={false} className="w-full">
            <span>Sign In</span>
            <ArrowRight className="w-4 h-4 ml-1" />
          </Button>
        </form>

        <div className="mt-6 pt-5 border-t border-border-subtle text-center space-y-2 text-xs">
          <p className="text-content-secondary">
            New here?{" "}
            <Link
              href={`/account/register${redirectTo !== "/portal" ? `?redirect=${encodeURIComponent(redirectTo)}` : ""}`}
              className="font-bold text-accent-secondary hover:underline"
            >
              Create Attendee Account
            </Link>
          </p>
          <p>
            <Link href="/booking" className="text-content-muted hover:text-content-primary">
              Continue without account (Guest Checkout) &rarr;
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}

export default function AccountLoginPage() {
  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />
      <Suspense fallback={<div className="p-12 text-center text-xs">Loading...</div>}>
        <LoginFormContent />
      </Suspense>
      <Footer />
    </div>
  );
}
