"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Plus,
  Trash2,
  UploadCloud,
  RotateCcw,
  Move,
  Crosshair,
} from "lucide-react";
import {
  CERTIFICATE_FIELD_PALETTE,
  resolveCertificateFieldText,
  type CertificateFieldType,
  type CertificateFontFamily,
  type CertificateRecipientData,
  type CertificateTemplateConfig,
  type CertificateTextElement,
} from "@/lib/pdf/certificate-types";

interface CertificateDesignerProps {
  template: CertificateTemplateConfig;
  sampleRecipient: CertificateRecipientData;
  onChange: (next: CertificateTemplateConfig) => void;
}

const FONT_STYLE_MAP: Record<CertificateFontFamily, { fontFamily: string; fontWeight: number; fontStyle: string }> = {
  regular: { fontFamily: "Arial, Helvetica, sans-serif", fontWeight: 400, fontStyle: "normal" },
  bold: { fontFamily: "Arial, Helvetica, sans-serif", fontWeight: 700, fontStyle: "normal" },
  black: { fontFamily: "Arial, Helvetica, sans-serif", fontWeight: 900, fontStyle: "normal" },
  "serif-bold": { fontFamily: "Georgia, 'Times New Roman', serif", fontWeight: 700, fontStyle: "normal" },
  "serif-italic": { fontFamily: "Georgia, 'Times New Roman', serif", fontWeight: 400, fontStyle: "italic" },
};

async function processUploadedCertificateBg(file: File): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please upload a PNG, JPG, or WebP certificate image.");
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error("Certificate image must be under 12 MB.");
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Invalid image file."));
    image.src = rawDataUrl;
  });

  let w = img.naturalWidth || 1600;
  let h = img.naturalHeight || 1131;
  const maxDim = 1600;
  if (w > maxDim || h > maxDim) {
    const ratio = Math.min(maxDim / w, maxDim / h);
    w = Math.max(400, Math.round(w * ratio));
    h = Math.max(300, Math.round(h * ratio));
  }

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");
  ctx.drawImage(img, 0, 0, w, h);

  let dataUrl =
    file.type === "image/png" ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.9);

  if (dataUrl.length > 900_000) {
    dataUrl = canvas.toDataURL("image/jpeg", 0.86);
  }

  return { dataUrl, width: w, height: h };
}

export function CertificateDesigner({
  template,
  sampleRecipient,
  onChange,
}: CertificateDesignerProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [stageWidthPx, setStageWidthPx] = useState<number>(800);
  const [selectedId, setSelectedId] = useState<string | null>(
    template.elements[0]?.id || null
  );
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [showCenterGuide, setShowCenterGuide] = useState<boolean>(false);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);
  const didDragRef = useRef<boolean>(false);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => setStageWidthPx(el.clientWidth || 800);
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (selectedId && !template.elements.some((e) => e.id === selectedId)) {
      setSelectedId(template.elements[0]?.id || null);
    }
  }, [template.elements, selectedId]);

  const selectedElement = template.elements.find((e) => e.id === selectedId) || null;

  const updateElement = (id: string, patch: Partial<CertificateTextElement>) => {
    onChange({
      ...template,
      elements: template.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)),
    });
  };

  const addElement = (fieldType: CertificateFieldType, xPercent = 50, yPercent = 50) => {
    const meta = CERTIFICATE_FIELD_PALETTE.find((p) => p.fieldType === fieldType)!;
    const newEl: CertificateTextElement = {
      id: `el-${fieldType}-${Date.now().toString(36)}`,
      fieldType,
      label: meta.label,
      customText: fieldType === "custom_text" ? meta.sampleValue : undefined,
      xPercent: Math.round(xPercent * 10) / 10,
      yPercent: Math.round(yPercent * 10) / 10,
      fontSizePercent: meta.defaultFontSizePercent,
      fontFamily: meta.defaultFontFamily,
      color: meta.defaultColor,
      align: "center",
      uppercase: false,
      maxWidthPercent: 85,
    };
    onChange({
      ...template,
      elements: [...template.elements, newEl],
    });
    setSelectedId(newEl.id);
  };

  const handleBackgroundFile = async (file: File) => {
    setUploadErr(null);
    setUploading(true);
    try {
      const processed = await processUploadedCertificateBg(file);
      onChange({
        ...template,
        backgroundDataUrl: processed.dataUrl,
        canvasWidth: processed.width,
        canvasHeight: processed.height,
      });
    } catch (err: any) {
      setUploadErr(err?.message || "Failed to process image.");
    } finally {
      setUploading(false);
    }
  };

  const computeRelativeCoords = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) {
      return { x: 50, y: 50, snappedCenter: true };
    }
    let x = ((clientX - rect.left) / rect.width) * 100;
    let y = ((clientY - rect.top) / rect.height) * 100;
    x = Math.max(2, Math.min(98, x));
    y = Math.max(3, Math.min(97, y));

    let snappedCenter = false;
    if (Math.abs(x - 50) <= 1.2) {
      x = 50;
      snappedCenter = true;
    }
    return {
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      snappedCenter,
    };
  };

  return (
    <div className="space-y-4">
      {/* Top Upload & Field Palette Bar */}
      <div className="bg-white border border-border-subtle rounded-card p-4 shadow-subtle space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black text-content-primary">
              1. Upload Blank Certificate Image &amp; Drag Fields onto Canvas
            </h2>
            <p className="text-[11px] text-content-muted">
              Upload your blank Canva/Figma certificate (with no attendee name). Drag pills below onto the canvas or click to add, then drag elements anywhere.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleBackgroundFile(f);
                e.currentTarget.value = "";
              }}
            />
            {template.backgroundDataUrl && (
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...template,
                    backgroundDataUrl: "",
                    canvasWidth: 1600,
                    canvasHeight: 1131,
                  })
                }
                className="px-3 py-1.5 rounded-input border border-border-default text-xs font-bold text-content-secondary hover:text-content-primary inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Blank Frame</span>
              </button>
            )}
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-1.5 rounded-input bg-content-primary text-white text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90"
            >
              <UploadCloud className="w-3.5 h-3.5 text-accent-primary" />
              <span>{uploading ? "Loading Image..." : "Upload Blank Certificate"}</span>
            </button>
          </div>
        </div>

        {uploadErr && (
          <div className="p-2.5 rounded-input bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
            {uploadErr}
          </div>
        )}

        {/* Drag-and-Drop Token Palette */}
        <div className="pt-2 border-t border-border-subtle flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-content-muted mr-1">
            Add / Drag Field:
          </span>
          {CERTIFICATE_FIELD_PALETTE.map((item) => (
            <button
              key={item.fieldType}
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("application/x-cert-field", item.fieldType);
                e.dataTransfer.effectAllowed = "copy";
              }}
              onClick={() => addElement(item.fieldType)}
              className="px-2.5 py-1 rounded-full bg-bg-secondary hover:bg-amber-50 border border-border-default hover:border-accent-primary text-[11px] font-bold text-content-primary inline-flex items-center gap-1 cursor-grab active:cursor-grabbing transition-colors"
              title={`Drag onto certificate or click to add ${item.label}`}
            >
              <Plus className="w-3 h-3 text-accent-primary" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Stage + Right Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Interactive Certificate Canvas */}
        <div className="xl:col-span-8 bg-slate-100 border border-border-default rounded-card p-3 sm:p-4">
          <div
            ref={stageRef}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
            }}
            onDrop={(e) => {
              e.preventDefault();
              const droppedField = e.dataTransfer.getData("application/x-cert-field") as CertificateFieldType;
              if (droppedField) {
                const { x, y } = computeRelativeCoords(e.clientX, e.clientY);
                addElement(droppedField, x, y);
              } else if (e.dataTransfer.files?.[0]) {
                void handleBackgroundFile(e.dataTransfer.files[0]);
              }
            }}
            onPointerMove={(e) => {
              if (!draggingId) return;
              didDragRef.current = true;
              const { x, y, snappedCenter } = computeRelativeCoords(e.clientX, e.clientY);
              setShowCenterGuide(snappedCenter);
              updateElement(draggingId, { xPercent: x, yPercent: y });
            }}
            onPointerUp={() => {
              setDraggingId(null);
              setShowCenterGuide(false);
              setTimeout(() => {
                didDragRef.current = false;
              }, 60);
            }}
            onPointerCancel={() => {
              setDraggingId(null);
              setShowCenterGuide(false);
            }}
            onClick={() => {
              if (!didDragRef.current) setSelectedId(null);
            }}
            style={{
              aspectRatio: `${template.canvasWidth || 1600} / ${template.canvasHeight || 1131}`,
            }}
            className="relative w-full bg-white rounded-lg overflow-hidden shadow-md select-none touch-none border border-slate-300"
          >
            {template.backgroundDataUrl ? (
              <img
                src={template.backgroundDataUrl}
                alt="Certificate template background"
                className="absolute inset-0 w-full h-full object-fill pointer-events-none"
                draggable={false}
              />
            ) : (
              <svg
                viewBox={`0 0 ${template.canvasWidth || 1600} ${template.canvasHeight || 1131}`}
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <rect width={template.canvasWidth || 1600} height={template.canvasHeight || 1131} fill="#FFFFFF" />
                <rect
                  x="36"
                  y="36"
                  width={(template.canvasWidth || 1600) - 72}
                  height={(template.canvasHeight || 1131) - 72}
                  fill="none"
                  stroke="#0F172A"
                  strokeWidth="6"
                  rx="12"
                />
                <rect
                  x="54"
                  y="54"
                  width={(template.canvasWidth || 1600) - 108}
                  height={(template.canvasHeight || 1131) - 108}
                  fill="none"
                  stroke="#FF9900"
                  strokeWidth="2.5"
                  rx="8"
                />
                <text
                  x={(template.canvasWidth || 1600) / 2}
                  y={(template.canvasHeight || 1131) * 0.16}
                  textAnchor="middle"
                  fontSize={(template.canvasWidth || 1600) * 0.015}
                  fontWeight="900"
                  letterSpacing="3"
                  fill="#B45309"
                >
                  AWS STUDENT BUILDER GROUP - LJIET CHAPTER
                </text>
                <text
                  x={(template.canvasWidth || 1600) / 2}
                  y={(template.canvasHeight || 1131) * 0.25}
                  textAnchor="middle"
                  fontSize={(template.canvasWidth || 1600) * 0.036}
                  fontWeight="700"
                  letterSpacing="1.5"
                  fill="#0F172A"
                >
                  CERTIFICATE OF PARTICIPATION
                </text>
                <text
                  x={(template.canvasWidth || 1600) / 2}
                  y={(template.canvasHeight || 1131) * 0.36}
                  textAnchor="middle"
                  fontSize={(template.canvasWidth || 1600) * 0.013}
                  letterSpacing="2"
                  fill="#64748B"
                >
                  THIS CERTIFICATE IS PROUDLY PRESENTED TO
                </text>
                <line
                  x1={(template.canvasWidth || 1600) * 0.22}
                  y1={(template.canvasHeight || 1131) * 0.56}
                  x2={(template.canvasWidth || 1600) * 0.78}
                  y2={(template.canvasHeight || 1131) * 0.56}
                  stroke="#CBD5E1"
                  strokeWidth="2"
                />
                <text
                  x={(template.canvasWidth || 1600) / 2}
                  y={(template.canvasHeight || 1131) * 0.64}
                  textAnchor="middle"
                  fontSize={(template.canvasWidth || 1600) * 0.015}
                  fill="#475569"
                >
                  for active participation in our AWS Student Builder Group technical session.
                </text>
              </svg>
            )}

            {/* Vertical Center Snap Guide */}
            {showCenterGuide && (
              <div className="absolute top-0 bottom-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-accent-primary/80 pointer-events-none z-20" />
            )}

            {/* Draggable Field Elements */}
            {template.elements.map((el) => {
              const isSelected = el.id === selectedId;
              const fontStyle = FONT_STYLE_MAP[el.fontFamily] || FONT_STYLE_MAP.bold;
              const text = resolveCertificateFieldText(el, sampleRecipient) || `[${el.label}]`;
              const baseFontSizePx = Math.max(8, (Number(el.fontSizePercent || 2.5) / 100) * stageWidthPx);
              const maxWidthPx = ((Number(el.maxWidthPercent || 85) / 100) * stageWidthPx);
              const approxWidth = text.length * baseFontSizePx * 0.58;
              const fontSizePx =
                approxWidth > maxWidthPx && maxWidthPx > 40
                  ? Math.max(8, baseFontSizePx * (maxWidthPx / approxWidth))
                  : baseFontSizePx;
              const translateX =
                el.align === "center" ? "-50%" : el.align === "right" ? "-100%" : "0%";

              return (
                <div
                  key={el.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    didDragRef.current = false;
                    try {
                      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    } catch {}
                    setSelectedId(el.id);
                    setDraggingId(el.id);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedId(el.id);
                  }}
                  style={{
                    left: `${el.xPercent}%`,
                    top: `${el.yPercent}%`,
                    transform: `translate(${translateX}, -50%)`,
                    fontSize: `${fontSizePx}px`,
                    lineHeight: 1,
                    padding: 0,
                    margin: 0,
                    color: el.color,
                    fontFamily: fontStyle.fontFamily,
                    fontWeight: fontStyle.fontWeight,
                    fontStyle: fontStyle.fontStyle,
                    textAlign: el.align,
                    whiteSpace: "nowrap",
                  }}
                  className={`absolute cursor-move rounded transition-shadow ${
                    isSelected
                      ? "outline-2 outline-accent-primary bg-amber-50/30 z-30"
                      : "hover:outline-1 hover:outline-accent-secondary/70 z-10"
                  }`}
                >
                  {text}
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-content-muted px-1">
            <span>
              <Move className="w-3 h-3 inline mr-1" />
              Drag any text box directly to position · Snaps to horizontal center (50%)
            </span>
            <span className="font-mono">
              {template.canvasWidth} × {template.canvasHeight} px
            </span>
          </div>
        </div>

        {/* Right Element Style Inspector */}
        <div className="xl:col-span-4 bg-white border border-border-subtle rounded-card p-4 shadow-subtle space-y-4 text-xs">
          <div className="pb-2.5 border-b border-border-subtle flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-content-primary">
              Field Style Inspector
            </h3>
            {selectedElement && (
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...template,
                    elements: template.elements.filter((e) => e.id !== selectedElement.id),
                  })
                }
                className="text-red-600 hover:bg-red-50 px-2 py-1 rounded inline-flex items-center gap-1 font-bold text-[11px]"
              >
                <Trash2 className="w-3 h-3" /> Remove
              </button>
            )}
          </div>

          {!selectedElement ? (
            <p className="text-content-muted py-6 text-center">
              Click any text element on the certificate canvas to customize its font, size, alignment, and color.
            </p>
          ) : (
            <div className="space-y-3.5">
              <div>
                <div className="text-[11px] font-bold text-content-muted uppercase">
                  Selected Field
                </div>
                <div className="text-sm font-black text-content-primary mt-0.5">
                  {selectedElement.label}
                </div>
              </div>

              {selectedElement.fieldType === "custom_text" && (
                <div>
                  <label className="block text-[11px] font-bold text-content-secondary mb-1">
                    Custom Text
                  </label>
                  <input
                    type="text"
                    value={selectedElement.customText || ""}
                    onChange={(e) => updateElement(selectedElement.id, { customText: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-input border border-border-default"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-content-secondary mb-1">
                    Font Style
                  </label>
                  <select
                    value={selectedElement.fontFamily}
                    onChange={(e) =>
                      updateElement(selectedElement.id, {
                        fontFamily: e.target.value as CertificateFontFamily,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-input border border-border-default bg-white font-semibold"
                  >
                    <option value="serif-bold">Serif Bold (Classic)</option>
                    <option value="serif-italic">Serif Italic</option>
                    <option value="bold">Sans Bold</option>
                    <option value="black">Sans Extra Black</option>
                    <option value="regular">Sans Regular</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-content-secondary mb-1">
                    Text Color
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={selectedElement.color}
                      onChange={(e) => updateElement(selectedElement.id, { color: e.target.value })}
                      className="w-8 h-8 rounded border border-border-default cursor-pointer"
                    />
                    <span className="font-mono text-[11px] text-content-muted">
                      {selectedElement.color}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-content-secondary">
                    Font Size ({selectedElement.fontSizePercent.toFixed(1)}%)
                  </label>
                </div>
                <input
                  type="range"
                  min={1.0}
                  max={7.5}
                  step={0.1}
                  value={selectedElement.fontSizePercent}
                  onChange={(e) =>
                    updateElement(selectedElement.id, { fontSizePercent: Number(e.target.value) })
                  }
                  className="w-full accent-accent-primary"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-content-secondary">
                    Alignment &amp; Position
                  </label>
                  <button
                    type="button"
                    onClick={() => updateElement(selectedElement.id, { xPercent: 50, align: "center" })}
                    className="text-[10px] font-bold text-accent-secondary hover:underline inline-flex items-center gap-0.5"
                  >
                    <Crosshair className="w-3 h-3" /> Center X (50%)
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  {(["left", "center", "right"] as const).map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => updateElement(selectedElement.id, { align: a })}
                      className={`flex-1 py-1.5 rounded-input border text-xs font-bold inline-flex items-center justify-center ${
                        selectedElement.align === a
                          ? "bg-accent-primary/20 border-accent-primary text-content-primary"
                          : "bg-white border-border-default text-content-muted"
                      }`}
                    >
                      {a === "left" ? (
                        <AlignLeft className="w-3.5 h-3.5" />
                      ) : a === "center" ? (
                        <AlignCenter className="w-3.5 h-3.5" />
                      ) : (
                        <AlignRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2 mt-2 font-mono text-[11px]">
                  <label className="flex items-center justify-between px-2 py-1 rounded border border-border-subtle bg-bg-secondary">
                    <span className="text-content-muted">X%</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={selectedElement.xPercent}
                      onChange={(e) => updateElement(selectedElement.id, { xPercent: Number(e.target.value) })}
                      className="w-14 text-right bg-transparent font-bold"
                    />
                  </label>
                  <label className="flex items-center justify-between px-2 py-1 rounded border border-border-subtle bg-bg-secondary">
                    <span className="text-content-muted">Y%</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={selectedElement.yPercent}
                      onChange={(e) => updateElement(selectedElement.id, { yPercent: Number(e.target.value) })}
                      className="w-14 text-right bg-transparent font-bold"
                    />
                  </label>
                </div>
              </div>

              <label className="flex items-center gap-2 font-semibold pt-1">
                <input
                  type="checkbox"
                  checked={Boolean(selectedElement.uppercase)}
                  onChange={(e) => updateElement(selectedElement.id, { uppercase: e.target.checked })}
                />
                <span>Convert text to UPPERCASE</span>
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
