"use client";

import React, { useState, Suspense } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { User, Lock, Eye, EyeOff, AlertCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/common/Button";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectPath = searchParams.get("redirect") || "/admin";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(() =>
    searchParams.get("error") === "link_expired"
      ? "This volunteer quick-login link or QR has expired or was deactivated. Ask an organizer for a fresh link or sign in below."
      : null
  );

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Invalid organizer credentials.");
      }

      // Determine destination based on role
      const destination = data.role === "scanner" 
        ? "/admin/scanner" 
        : (searchParams.get("redirect") || data.redirectTo || "/admin");

      // Hard navigate to ensure cookies and middleware refresh immediately
      window.location.href = destination;
    } catch (err: any) {
      setErrorMessage(err.message || "Invalid username or password.");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-sm bg-bg-surface/90 backdrop-blur-xl border border-border-subtle rounded-[24px] p-6 sm:p-8 shadow-elevated text-center relative overflow-hidden">
      {/* Glowing Official Logo */}
      <div className="relative w-24 h-24 mx-auto mb-3 select-none rounded-full overflow-hidden border border-border-default bg-black shadow-glow">
        <Image
          src="/assets/aws-sbg-logo.png"
          alt="AWS STUDENT BUILDER GROUP"
          fill
          sizes="96px"
          priority
          className="object-cover"
        />
      </div>

      <h1 className="text-lg font-black font-display tracking-wider text-content-primary uppercase">
        AWS STUDENT BUILDER GROUP
      </h1>
      <p className="text-xs text-accent-secondary font-semibold uppercase tracking-widest mt-0.5 mb-6">
        Organizers &amp; Gate Scanner Portal
      </p>

      {/* Error Message */}
      {errorMessage && (
        <div className="mb-4 bg-semantic-danger/10 border border-semantic-danger/30 rounded-input p-3 flex items-start gap-2 text-left text-xs text-semantic-danger">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Form Stack */}
      <form onSubmit={handleLogin} className="space-y-4 text-left">
        <div>
          <label className="block text-[11px] font-semibold text-content-secondary mb-1">
            Username or Email
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-content-muted">
              <User className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin or scanner"
              autoComplete="username"
              required
              className="w-full bg-bg-elevated border border-border-default rounded-input pl-10 pr-3.5 py-3 text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-content-secondary mb-1">
            Password
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-content-muted">
              <Lock className="w-4 h-4" />
            </div>
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              autoComplete="current-password"
              required
              className="w-full bg-bg-elevated border border-border-default rounded-input pl-10 pr-10 py-3 text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-content-muted hover:text-content-primary"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="pt-2">
          <Button
            type="submit"
            size="lg"
            pill={true}
            loading={isSubmitting}
            className="w-full text-sm font-bold"
          >
            Sign In to Portal
          </Button>
        </div>
      </form>

      {/* Security note & Role hints */}
      <div className="mt-6 pt-4 border-t border-border-subtle flex flex-col items-center justify-center gap-1.5 text-[11px] text-content-muted">
        <div className="flex items-center gap-1.5 text-content-secondary">
          <ShieldCheck className="w-3.5 h-3.5 text-semantic-success" />
          <span>Role-Based Secure Access</span>
        </div>
        <p className="text-[10px] text-content-muted">
          Organizers have full access • Gate volunteers access QR scanner
        </p>
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <div className="cosmic-bg min-h-screen flex flex-col items-center justify-center p-4 relative">
      <div className="fixed top-4 right-4 z-50">
        <ThemeToggle />
      </div>
      <Suspense fallback={<div className="text-xs text-content-muted">Loading organizer portal...</div>}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
