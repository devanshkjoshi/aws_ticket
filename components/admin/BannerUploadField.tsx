"use client";

import React, { useRef, useState } from "react";
import { UploadCloud, Image as ImageIcon, RotateCcw, AlertCircle, CheckCircle2 } from "lucide-react";

interface BannerUploadFieldProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  helperText?: string;
}

const DEFAULT_BANNER = "/assets/aws-banner.svg";
const MAX_WIDTH = 1200;
const MAX_HEIGHT = 675;
const MAX_RAW_FILE_BYTES = 8 * 1024 * 1024; // 8 MB raw input limit

/**
 * Scales an uploaded image cleanly to max 1200x675 (16:9 landscape)
 * and outputs a compact Base64 Data URI safe for DB JSON/text storage.
 */
async function processImageToBase64(file: File): Promise<{
  dataUrl: string;
  width: number;
  height: number;
  sizeKb: number;
}> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a valid PNG, JPG, or WebP image file.");
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error("Image file is too large (max 8 MB). Please choose a smaller image.");
  }

  // SVGs can be read directly as data URI without rasterizing
  if (file.type === "image/svg+xml") {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Failed to read SVG file."));
      reader.readAsDataURL(file);
    });
    return {
      dataUrl,
      width: 1200,
      height: 675,
      sizeKb: Math.round((dataUrl.length * 3) / 4 / 1024),
    };
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not decode image file."));
    image.src = rawDataUrl;
  });

  let targetW = img.naturalWidth || MAX_WIDTH;
  let targetH = img.naturalHeight || MAX_HEIGHT;

  if (targetW > MAX_WIDTH || targetH > MAX_HEIGHT) {
    const ratio = Math.min(MAX_WIDTH / targetW, MAX_HEIGHT / targetH);
    targetW = Math.max(1, Math.round(targetW * ratio));
    targetH = Math.max(1, Math.round(targetH * ratio));
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas image processing unavailable.");
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // Encode compactly (WebP or JPEG for photos, keeping size well under 300 KB)
  const outputType = file.type === "image/png" ? "image/png" : "image/jpeg";
  let dataUrl =
    outputType === "image/png"
      ? canvas.toDataURL("image/png")
      : canvas.toDataURL("image/jpeg", 0.86);

  // If PNG still came out heavy (>350KB base64), switch to WebP/JPEG compression
  if (dataUrl.length > 480_000) {
    dataUrl = canvas.toDataURL("image/webp", 0.85);
    if (dataUrl.length > 480_000 || !dataUrl.startsWith("data:image/webp")) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    }
  }

  return {
    dataUrl,
    width: targetW,
    height: targetH,
    sizeKb: Math.round((dataUrl.length * 3) / 4 / 1024),
  };
}

export const BannerUploadField: React.FC<BannerUploadFieldProps> = ({
  value,
  onChange,
  label = "Event Banner Image",
  helperText = "Shown on event cards and event details page.",
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [metaInfo, setMetaInfo] = useState<string | null>(null);

  const isBase64 = Boolean(value && value.startsWith("data:image/"));
  const previewSrc = value || DEFAULT_BANNER;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setIsProcessing(true);

    try {
      const result = await processImageToBase64(file);
      onChange(result.dataUrl);
      setMetaInfo(`Saved as Base64 (${result.width} × ${result.height} px · ${result.sizeKb} KB)`);
    } catch (err: any) {
      setUploadError(err.message || "Failed to process uploaded image.");
    } finally {
      setIsProcessing(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="p-3.5 rounded-card bg-bg-elevated/60 border border-border-subtle space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label className="text-[11px] font-bold text-content-primary flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-accent-primary" />
            <span>{label}</span>
          </label>
          <p className="text-[10px] text-content-muted mt-0.5">
            Recommended dimensions:{" "}
            <strong className="text-content-secondary">1200 × 675 px (16:9 landscape)</strong> · PNG, JPG, WebP (auto-saved as Base64)
          </p>
        </div>

        <div className="flex items-center gap-2">
          {value && value !== DEFAULT_BANNER && (
            <button
              type="button"
              onClick={() => {
                onChange(DEFAULT_BANNER);
                setMetaInfo(null);
                setUploadError(null);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-border-default bg-white hover:bg-bg-elevated text-[11px] font-semibold text-content-secondary flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Default</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={isProcessing}
            className="px-3 py-1.5 rounded-lg bg-[#161E2D] hover:bg-[#1E293B] text-white text-[11px] font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <UploadCloud className="w-3.5 h-3.5 text-[#FF9900]" />
            <span>{isProcessing ? "Processing..." : isBase64 ? "Replace Image" : "Upload Banner"}</span>
          </button>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Preview Box (16:9) */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
        <div
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
          }}
          className="sm:col-span-5 aspect-[16/9] rounded-lg overflow-hidden border border-border-default bg-slate-900 relative cursor-pointer group"
          title="Click to upload a new banner image"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewSrc}
            alt="Banner Preview"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
            <span className="text-[11px] font-bold text-white flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60">
              <UploadCloud className="w-3.5 h-3.5 text-[#FF9900]" />
              Choose File
            </span>
          </div>
        </div>

        <div className="sm:col-span-7 space-y-2 text-[11px]">
          <p className="text-content-secondary leading-relaxed">{helperText}</p>

          <div className="flex flex-wrap items-center gap-2">
            {isBase64 ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[10px]">
                <CheckCircle2 className="w-3 h-3" />
                {metaInfo || `Base64 Image Embedded (${Math.round((value.length * 3) / 4 / 1024)} KB)`}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 font-semibold text-[10px]">
                Using: {value === DEFAULT_BANNER ? "Default AWS Banner" : value}
              </span>
            )}
          </div>

          {uploadError && (
            <div className="flex items-center gap-1.5 text-semantic-danger font-semibold text-[11px]">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
