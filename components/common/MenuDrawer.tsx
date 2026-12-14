"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  X,
  Home,
  Cloud,
  Calendar,
  Ticket,
  HelpCircle,
  PhoneCall,
  ShieldAlert,
  Mail,
} from "lucide-react";
import { InstagramIcon } from "./SocialIcons";
import { Logo } from "./Logo";
import { Button } from "./Button";

interface MenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MenuDrawer: React.FC<MenuDrawerProps> = ({ isOpen, onClose }) => {
  const pathname = usePathname();

  const navLinks = [
    { label: "Home", href: "/", icon: Home },
    { label: "AWS Events", href: "/event-details", icon: Calendar },
    { label: "My Portal & Passes", href: "/portal", icon: Ticket },
    { label: "About", href: "/about", icon: Cloud },
    { label: "Get Pass", href: "/booking", icon: Ticket },
    { label: "FAQ", href: "/faq", icon: HelpCircle },
    { label: "Contact", href: "/contact", icon: PhoneCall },
  ];

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      <div className="relative ml-auto w-full max-w-xs sm:max-w-sm h-full bg-white border-l border-border-subtle flex flex-col justify-between p-6 shadow-elevated z-10 overflow-y-auto">
        <div>
          <div className="flex items-center justify-between pb-6 border-b border-border-subtle">
            <Logo size="sm" showWordmark={true} />
            <button
              onClick={onClose}
              className="p-2 rounded-full text-content-secondary hover:text-content-primary hover:bg-bg-elevated transition-colors"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="mt-6 flex flex-col gap-2">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const isActive = pathname === link.href;

              return (
                <Link
                  key={link.label}
                  href={link.href}
                  onClick={onClose}
                  className={`flex items-center gap-3.5 px-4 py-3 rounded-input text-sm font-semibold transition-all ${
                    isActive
                      ? "bg-accent-primary-soft text-content-primary border border-accent-primary/30"
                      : "text-content-secondary hover:text-content-primary hover:bg-bg-elevated"
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? "text-accent-primary" : "text-content-muted"}`} />
                  <span>{link.label}</span>
                </Link>
              );
            })}

            <Link
              href="/admin"
              onClick={onClose}
              className="flex items-center gap-3.5 px-4 py-3 rounded-input text-sm font-semibold text-content-muted hover:text-content-primary hover:bg-bg-elevated transition-all mt-4 border-t border-border-subtle pt-4"
            >
              <ShieldAlert className="w-4 h-4 text-content-muted" />
              <span>Organizer Portal</span>
            </Link>
          </nav>
        </div>

        <div className="pt-6 border-t border-border-subtle flex flex-col gap-5">
          <Button href="/booking" pill={false} withArrow={true} className="w-full">
            Get AWS Event Pass
          </Button>

          <div className="flex items-center justify-center gap-5 text-content-muted">
            <a
              href="https://instagram.com/aws_sbg_ljiet"
              target="_blank"
              rel="noreferrer"
              className="p-2.5 rounded-full hover:text-accent-primary hover:bg-bg-elevated transition-colors"
              aria-label="Instagram"
            >
              <InstagramIcon className="w-4 h-4" />
            </a>
            <a
              href="mailto:aws.sbg.ljiet@gmail.com"
              className="p-2.5 rounded-full hover:text-accent-secondary hover:bg-bg-elevated transition-colors"
              aria-label="Email Us"
            >
              <Mail className="w-4 h-4" />
            </a>
          </div>

          <div className="text-center">
            <p className="text-[11px] tracking-widest text-content-muted uppercase font-medium">
              LJIET CHAPTER · AHMEDABAD
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
