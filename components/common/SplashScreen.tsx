"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";

export const SplashScreen: React.FC = () => {
  const [shouldRender, setShouldRender] = useState(true);
  const [isFadingOut, setIsFadingOut] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function initializeApp() {
      const startTime = Date.now();
      try {
        const fetchPromise = fetch("/api/event/config", { cache: "no-store" })
          .then((res) => (res.ok ? res.json() : null))
          .catch(() => null);

        const docPromise =
          typeof document !== "undefined" && document.readyState !== "complete"
            ? new Promise((resolve) => {
                window.addEventListener("load", resolve, { once: true });
                setTimeout(resolve, 1200);
              })
            : Promise.resolve();

        await Promise.all([fetchPromise, docPromise]);

        const elapsed = Date.now() - startTime;
        const minDisplayTime = 650;
        if (elapsed < minDisplayTime) {
          await new Promise((resolve) => setTimeout(resolve, minDisplayTime - elapsed));
        }

        if (isMounted) {
          setIsFadingOut(true);
          setTimeout(() => {
            if (isMounted) {
              setShouldRender(false);
            }
          }, 550);
        }
      } catch {
        if (isMounted) {
          setIsFadingOut(true);
          setTimeout(() => setShouldRender(false), 550);
        }
      }
    }

    initializeApp();

    return () => {
      isMounted = false;
    };
  }, []);

  if (!shouldRender) return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[99999] bg-[#161E2D] flex flex-col items-center justify-center select-none overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isFadingOut
          ? "opacity-0 scale-[1.03] pointer-events-none filter blur-[2px]"
          : "opacity-100 scale-100 pointer-events-auto"
      }`}
    >
      <div className="absolute w-72 h-72 sm:w-96 sm:h-96 rounded-full bg-accent-primary/20 blur-[100px] pointer-events-none -translate-y-6" />

      <div className="relative flex flex-col items-center z-10 px-6">
        <div className="relative w-28 h-28 sm:w-32 sm:h-32 mb-6 flex items-center justify-center rounded-full overflow-hidden border border-white/20 shadow-[0_0_30px_rgba(255,153,0,0.35)] bg-black">
          <Image
            src="/assets/aws-sbg-logo.png"
            alt="AWS Student Builder Group"
            width={128}
            height={128}
            priority
            className="object-cover"
          />
        </div>

        <div className="text-center space-y-1.5">
          <h1 className="text-xs sm:text-sm font-display font-extrabold tracking-[0.28em] text-white uppercase">
            AWS STUDENT BUILDER GROUP
          </h1>
          <p className="text-[10px] tracking-[0.24em] text-[#FF9900] uppercase font-semibold">
            LJIET CHAPTER · AHMEDABAD
          </p>
        </div>

        <div className="mt-8 w-28 sm:w-32 h-[2px] bg-white/15 rounded-full overflow-hidden relative">
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[#FF9900] to-transparent animate-progress-shimmer" />
        </div>
      </div>
    </div>
  );
};
