"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, CheckCircle2, AlertCircle, KeyRound, ArrowRight } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { Button } from "@/components/common/Button";

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") || "recovery";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [ready, setReady] = useState(false);
  const [verifying, setVerifying] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const supabase = createClient();

    (async () => {
      try {
        if (tokenHash && type === "recovery") {
          const { error: otpErr } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: "recovery",
          });
          if (otpErr) throw otpErr;
          setReady(true);
        } else {
          const { data } = await supabase.auth.getSession();
          if (data.session) {
            setReady(true);
          } else {
            setError("Invalid or expired password reset link. Please request a new one.");
          }
        }
      } catch (err: any) {
        setError(err.message || "Reset token has expired or already been used.");
      } finally {
        setVerifying(false);
      }
    })();
  }, [tokenHash, type]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setSaving(true);
      const supabase = createClient();
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) throw updateErr;
      setDone(true);
      setTimeout(() => {
        router.push("/portal");
        router.refresh();
      }, 1400);
    } catch (err: any) {
      setError(err.message || "Failed to update password.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="flex-1 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-border-default rounded-card-lg p-6 sm:p-8 shadow-card">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-accent-primary-soft text-[#B45309] flex items-center justify-center mx-auto mb-3">
            <KeyRound className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-black font-display text-content-primary">
            Set New Password
          </h1>
          <p className="text-xs text-content-secondary mt-1">
            Choose a strong password for your attendee account.
          </p>
        </div>

        {verifying ? (
          <p className="text-xs text-center text-content-muted py-6">Verifying reset link...</p>
        ) : done ? (
          <div className="p-4 rounded-card bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs text-center space-y-3">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <p className="font-bold">Password updated successfully! Redirecting to your portal...</p>
            <Button href="/portal" size="sm" pill={false}>
              Go to My Portal <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          </div>
        ) : !ready ? (
          <div className="space-y-4 text-center">
            {error && (
              <div className="p-3 rounded-input bg-semantic-danger-soft border border-semantic-danger/30 text-semantic-danger text-xs flex items-start gap-2 text-left">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            <Link
              href="/account/forgot-password"
              className="inline-block text-xs font-bold text-accent-secondary hover:underline"
            >
              Request a New Reset Link &rarr;
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-input bg-semantic-danger-soft border border-semantic-danger/30 text-semantic-danger text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-content-secondary mb-1.5">
                New Password (min 6 chars)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-content-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-white border border-border-default rounded-input pl-10 pr-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-content-secondary mb-1.5">
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-content-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full bg-white border border-border-default rounded-input pl-10 pr-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <Button type="submit" size="lg" loading={saving} pill={false} className="w-full">
              Update Password
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />
      <Suspense fallback={<div className="p-12 text-center text-xs">Loading...</div>}>
        <ResetPasswordContent />
      </Suspense>
      <Footer />
    </div>
  );
}
