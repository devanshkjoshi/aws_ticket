"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { Logo } from "./Logo";
import { Button } from "./Button";
import { MenuDrawer } from "./MenuDrawer";
import { ThemeToggle } from "./ThemeToggle";

export const Navbar: React.FC = () => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const pathname = usePathname();

  const navLinks = [
    { label: "Home", href: "/" },
    { label: "Events", href: "/event-details" },
    { label: "My Portal", href: "/portal" },
    { label: "About", href: "/about" },
    { label: "FAQ", href: "/faq" },
    { label: "Contact", href: "/contact" },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-border-subtle">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Logo size="sm" showWordmark={true} />

          {/* Desktop Navigation Links matching screenshot */}
          <nav className="hidden md:flex items-center gap-2">
            {navLinks.map((link) => {
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.label}
                  href={link.href}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-accent-primary-soft text-content-primary font-semibold border border-accent-primary/25"
                      : "text-content-secondary hover:text-content-primary hover:bg-bg-elevated"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Desktop CTA & Mobile Hamburger */}
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <span className="hidden sm:inline-flex">
              <Button
                href="/booking"
                size="sm"
                pill={false}
                withArrow={false}
                className="font-bold whitespace-nowrap"
              >
                Get AWS Pass
              </Button>
            </span>

            <button
              onClick={() => setIsDrawerOpen(true)}
              className="md:hidden p-2.5 rounded-input text-content-secondary hover:text-content-primary hover:bg-bg-elevated transition-colors"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <MenuDrawer isOpen={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} />
    </>
  );
};
