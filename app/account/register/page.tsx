"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { User, Mail, Lock, Phone, CreditCard, ArrowRight, AlertCircle, UserPlus } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { Navbar } from "@/components/common/Navbar";
import { Footer } from "@/components/common/Footer";
import { Button } from "@/components/common/Button";
import { BranchSelect } from "@/components/booking/BranchSelect";
import { GENDER_OPTIONS } from "@/lib/validators";

function RegisterFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirect") || "/portal";

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    enrollmentId: "",
    department: "",
    mobileNumber: "",
    defaultGender: "Male",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/account/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create account.");
      }

      const supabase = createClient();
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: form.email.trim().toLowerCase(),
        password: form.password,
      });

      if (signInErr) {
        router.push("/account/login");
        return;
      }

      router.push(redirectTo);
      router.refresh();
    } catch (err: any) {
      setError(err.message || "Registration failed.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="flex-1 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg bg-white border border-border-default rounded-card-lg p-6 sm:p-8 shadow-card">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-accent-primary-soft text-[#B45309] flex items-center justify-center mx-auto mb-3">
            <UserPlus className="w-6 h-6" />
          </div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-accent-secondary block mb-1">
            AWS Student Builder Group · LJIET
          </span>
          <h1 className="text-2xl font-black font-display text-content-primary">
            Create Attendee Account
          </h1>
          <p className="text-xs text-content-secondary mt-1">
            Save your details once for 1-click booking and keep all your AWS event passes in one place.
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-input bg-semantic-danger-soft border border-semantic-danger/30 text-semantic-danger text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-content-secondary mb-1">
                Full Name *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-content-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="Riya Patel"
                  className="w-full bg-white border border-border-default rounded-input pl-10 pr-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-content-secondary mb-1">
                Email Address *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-content-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="riya@example.com"
                  className="w-full bg-white border border-border-default rounded-input pl-10 pr-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-content-secondary mb-1">
                Password (min 6 chars) *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-content-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Create password"
                  className="w-full bg-white border border-border-default rounded-input pl-10 pr-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-content-secondary mb-1">
                Enrollment / Roll No.
              </label>
              <div className="relative">
                <CreditCard className="w-4 h-4 text-content-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={form.enrollmentId}
                  onChange={(e) => setForm({ ...form, enrollmentId: e.target.value.toUpperCase() })}
                  placeholder="AWS-2026-01"
                  className="w-full bg-white border border-border-default rounded-input pl-10 pr-3.5 py-2.5 text-sm font-mono uppercase"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-content-secondary mb-1">
                Mobile Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-content-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={form.mobileNumber}
                  onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })}
                  placeholder="9876543210"
                  className="w-full bg-white border border-border-default rounded-input pl-10 pr-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
          </div>

          <BranchSelect
            value={form.department}
            onChange={(val) => setForm({ ...form, department: val })}
            required={false}
          />

          <div>
            <label className="block text-xs font-semibold text-content-secondary mb-1">
              Default Gender
            </label>
            <div className="grid grid-cols-3 gap-2">
              {GENDER_OPTIONS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setForm({ ...form, defaultGender: g })}
                  className={`py-2 rounded-input text-xs font-bold border ${
                    form.defaultGender === g
                      ? "bg-accent-primary-soft border-accent-primary text-content-primary"
                      : "bg-white border-border-default text-content-secondary"
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <Button type="submit" size="lg" loading={isLoading} pill={false} className="w-full">
            <span>Create Account &amp; Continue</span>
            <ArrowRight className="w-4 h-4 ml-1" />
          </Button>
        </form>

        <div className="mt-5 pt-4 border-t border-border-subtle text-center text-xs text-content-secondary">
          Already have an account?{" "}
          <Link
            href={`/account/login${redirectTo !== "/portal" ? `?redirect=${encodeURIComponent(redirectTo)}` : ""}`}
            className="font-bold text-accent-secondary hover:underline"
          >
            Sign In
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function AccountRegisterPage() {
  return (
    <div className="cosmic-bg min-h-screen flex flex-col justify-between">
      <Navbar />
      <Suspense fallback={<div className="p-12 text-center text-xs">Loading...</div>}>
        <RegisterFormContent />
      </Suspense>
      <Footer />
    </div>
  );
}
