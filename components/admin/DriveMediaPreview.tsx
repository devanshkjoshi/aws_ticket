"use client";

import React, { useEffect, useState } from "react";
import {
  ExternalLink,
  ZoomIn,
  ZoomOut,
  X,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  CheckCircle2,
} from "lucide-react";
import type { ResolvedMediaItem } from "@/lib/media/google-drive";
import { Skeleton } from "@/components/ui/Skeleton";

function SmartDriveImage({
  item,
  className = "w-full h-44 object-contain bg-slate-50",
  onClick,
}: {
  item: ResolvedMediaItem;
  className?: string;
  onClick?: () => void;
}) {
  const [stage, setStage] = useState<"thumb" | "direct" | "iframe" | "failed">("thumb");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setStage("thumb");
    setLoaded(false);
  }, [item.key]);

  if (stage === "iframe" && item.previewEmbedUrl) {
    return (
      <div className="relative w-full h-64 bg-slate-100 rounded-lg overflow-hidden border border-border-subtle">
        <iframe
          src={item.previewEmbedUrl}
          title={item.label || "Google Drive File Preview"}
          className="w-full h-full border-0"
          allow="autoplay"
        />
      </div>
    );
  }

  if (stage === "failed") {
    return (
      <div className="p-5 bg-slate-50 border border-dashed border-slate-300 rounded-lg text-center space-y-2">
        <ImageIcon className="w-7 h-7 text-content-muted mx-auto" />
        <p className="text-xs font-semibold text-content-secondary">
          Unable to preview this file directly inline.
        </p>
        <p className="text-[11px] text-content-muted">
          Make sure the Google Drive folder permission is set to{" "}
          <strong>&quot;Anyone with the link — Viewer&quot;</strong>.
        </p>
        <a
          href={item.openUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-input bg-accent-secondary text-white text-xs font-bold hover:opacity-90"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Open in Google Drive</span>
        </a>
      </div>
    );
  }

  const src = stage === "thumb" ? item.thumbnailUrl : item.directImageUrl;

  return (
    <div className="relative">
      {!loaded && <Skeleton className="w-full h-44 rounded-lg" />}
      <img
        src={src}
        alt={item.label || "Uploaded photo"}
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => {
          setLoaded(false);
          if (stage === "thumb" && item.directImageUrl !== item.thumbnailUrl) {
            setStage("direct");
          } else if (item.previewEmbedUrl) {
            setStage("iframe");
          } else {
            setStage("failed");
          }
        }}
        onClick={onClick}
        className={`${className} ${loaded ? "block" : "hidden"} ${onClick ? "cursor-zoom-in" : ""}`}
      />
    </div>
  );
}

export function MediaLightboxModal({
  items,
  initialIndex = 0,
  title,
  subtitle,
  canVerify,
  verifying,
  onVerify,
  onClose,
}: {
  items: ResolvedMediaItem[];
  initialIndex?: number;
  title?: string;
  subtitle?: string;
  canVerify?: boolean;
  verifying?: boolean;
  onVerify?: () => void;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(initialIndex);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setIndex(initialIndex);
    setZoomed(false);
  }, [initialIndex, items]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight" && items.length > 1) {
        setIndex((i) => (i + 1) % items.length);
      }
      if (e.key === "ArrowLeft" && items.length > 1) {
        setIndex((i) => (i - 1 + items.length) % items.length);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items.length, onClose]);

  if (!items || items.length === 0) return null;
  const active = items[Math.min(index, items.length - 1)];

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-border-default max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-border-subtle flex items-center justify-between gap-3 bg-bg-secondary/60">
          <div className="min-w-0">
            <div className="text-sm font-black text-content-primary truncate">
              {title || active.label || "Uploaded Photo"}
            </div>
            {subtitle && (
              <div className="text-xs text-content-muted font-mono truncate">{subtitle}</div>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              className="p-2 rounded-input bg-white border border-border-default text-content-secondary hover:text-content-primary"
              title={zoomed ? "Fit to screen" : "Zoom in"}
            >
              {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
            </button>
            <a
              href={active.openUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-input bg-white border border-border-default text-xs font-bold text-accent-secondary hover:border-accent-secondary inline-flex items-center gap-1"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Open Drive</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-input hover:bg-bg-elevated text-content-muted"
              aria-label="Close photo preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="relative flex-1 overflow-auto bg-slate-900/95 p-4 flex items-center justify-center min-h-[280px]">
          <div className={zoomed ? "w-full overflow-auto" : "max-w-full"}>
            <SmartDriveImage
              item={active}
              className={
                zoomed
                  ? "w-auto max-w-none max-h-none mx-auto rounded-lg"
                  : "max-h-[65vh] w-auto max-w-full mx-auto rounded-lg object-contain"
              }
              onClick={() => setZoomed((z) => !z)}
            />
          </div>

          {items.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setIndex((i) => (i - 1 + items.length) % items.length)}
                className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/90 text-content-primary shadow-md hover:bg-white"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIndex((i) => (i + 1) % items.length)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/90 text-content-primary shadow-md hover:bg-white"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        <div className="px-4 py-3 border-t border-border-subtle bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-content-muted">
            {items.length > 1
              ? `Photo ${index + 1} of ${items.length} (${active.label || "Upload"})`
              : active.label || "Uploaded Screenshot / Photo"}
          </div>
          <div className="flex items-center gap-2">
            {canVerify && onVerify && (
              <button
                type="button"
                disabled={verifying}
                onClick={onVerify}
                className="px-4 py-2 rounded-input bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{verifying ? "Verifying..." : "Verify & Issue Ticket"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-input border border-border-default text-xs font-bold text-content-primary hover:bg-bg-secondary"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MediaGalleryGrid({
  items,
  title,
  subtitle,
}: {
  items: ResolvedMediaItem[];
  title?: string;
  subtitle?: string;
}) {
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  if (!items || items.length === 0) return null;

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
        {items.map((item, idx) => (
          <div
            key={item.key}
            className="border border-border-default rounded-xl overflow-hidden bg-white shadow-xs"
          >
            <div className="relative bg-slate-50">
              <SmartDriveImage
                item={item}
                className="w-full h-44 object-contain bg-slate-50"
                onClick={() => setLightboxIdx(idx)}
              />
            </div>
            <div className="px-3 py-2 border-t border-border-subtle flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-content-secondary truncate">
                {item.label || `Photo #${idx + 1}`}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setLightboxIdx(idx)}
                  className="font-bold text-accent-primary hover:underline inline-flex items-center gap-1"
                >
                  <ZoomIn className="w-3 h-3" />
                  <span>Zoom</span>
                </button>
                <a
                  href={item.openUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-accent-secondary hover:underline inline-flex items-center gap-1"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Drive</span>
                </a>
              </div>
            </div>
          </div>
        ))}
      </div>

      {lightboxIdx !== null && (
        <MediaLightboxModal
          items={items}
          initialIndex={lightboxIdx}
          title={title}
          subtitle={subtitle}
          onClose={() => setLightboxIdx(null)}
        />
      )}
    </>
  );
}
