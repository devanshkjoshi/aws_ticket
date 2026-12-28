"use client";

import React, { useEffect, useRef, useState } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { Flashlight, FlashlightOff, Camera, Upload, AlertCircle } from "lucide-react";
import { Button } from "../common/Button";

interface CameraScannerProps {
  onScanSuccess: (decodedText: string) => void;
  isProcessing?: boolean;
}

export const CameraScanner: React.FC<CameraScannerProps> = ({
  onScanSuccess,
  isProcessing = false,
}) => {
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [scannerStarted, setScannerStarted] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Stable refs synced via effect to avoid mutating refs during render
  const onScanSuccessRef = useRef(onScanSuccess);
  const isProcessingRef = useRef(isProcessing);

  useEffect(() => {
    onScanSuccessRef.current = onScanSuccess;
  }, [onScanSuccess]);

  useEffect(() => {
    isProcessingRef.current = isProcessing;
  }, [isProcessing]);

  const isLockedRef = useRef(false);
  const lastScannedRef = useRef<{ text: string; at: number }>({ text: "", at: 0 });

  useEffect(() => {
    let isMounted = true;
    const scannerId = "reader-viewport";
    const html5QrCode = new Html5Qrcode(scannerId, {
      formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
      experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      verbose: false,
    });
    scannerRef.current = html5QrCode;

    const baseConfig = {
      fps: 30,
      qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
        const minSide = Math.min(viewfinderWidth, viewfinderHeight);
        const edge = Math.max(50, Math.min(minSide, Math.floor(minSide * 0.8)));
        return { width: edge, height: edge };
      },
      aspectRatio: 1.0,
      disableFlip: true,
    };

    const hdConfig = {
      ...baseConfig,
      videoConstraints: {
        facingMode: "environment",
        width: { ideal: 1280 },
        height: { ideal: 720 },
      } as MediaTrackConstraints,
    };

    const handleDecodedFrame = (decodedText: string) => {
      const normalized = decodedText.trim();
      const now = Date.now();
      if (
        isLockedRef.current ||
        isProcessingRef.current ||
        !isMounted ||
        !normalized ||
        (lastScannedRef.current.text === normalized && now - lastScannedRef.current.at < 1500)
      ) {
        return;
      }

      // Lock logically without pausing camera hardware so autofocus stays warm
      isLockedRef.current = true;
      lastScannedRef.current = { text: normalized, at: now };
      onScanSuccessRef.current(normalized);
    };

    const startCamera = async () => {
      const attempts: Array<{ target: { facingMode: "environment" | "user" }; cfg: typeof baseConfig }> = [
        { target: { facingMode: "environment" }, cfg: hdConfig },
        { target: { facingMode: "environment" }, cfg: baseConfig },
        { target: { facingMode: "user" }, cfg: baseConfig },
      ];

      let lastErr: unknown = null;
      for (const attempt of attempts) {
        if (!isMounted) return;
        try {
          await html5QrCode.start(attempt.target, attempt.cfg, handleDecodedFrame, () => {});
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
        }
      }

      if (lastErr) {
        try {
          const cameras = await Html5Qrcode.getCameras();
          if (cameras && cameras.length > 0 && isMounted) {
            await html5QrCode.start(cameras[0].id, baseConfig, handleDecodedFrame, () => {});
            lastErr = null;
          }
        } catch (camErr) {
          lastErr = camErr;
        }
      }

      if (lastErr) {
        throw lastErr;
      }
    };

    startCamera()
      .then(() => {
        if (!isMounted) {
          if (html5QrCode.isScanning) {
            html5QrCode.stop().then(() => {
              try { html5QrCode.clear(); } catch {}
            }).catch(() => {});
          }
          return;
        }

        setScannerStarted(true);
        try {
          const capabilities = (html5QrCode as any).getRunningTrackCapabilities?.();
          if (capabilities && (capabilities as any).focusMode?.includes?.("continuous")) {
            (html5QrCode as any)
              .applyVideoConstraints({ advanced: [{ focusMode: "continuous" }] })
              .catch(() => {});
          }
          if (capabilities && (capabilities as any).torch) {
            setHasTorch(true);
          }
        } catch {
          // Focus / torch check not supported
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        // Ignore browser abort errors when video is quickly closed/navigated
        if (
          err?.name === "AbortError" ||
          err?.message?.includes("play()") ||
          err?.message?.includes("interrupted")
        ) {
          return;
        }
        setCameraError("Camera blocked or unavailable. Allow camera access in your browser and reload, or use Upload Image or the code box below.");
      });

    return () => {
      isMounted = false;
      if (html5QrCode) {
        try {
          if (html5QrCode.isScanning) {
            html5QrCode
              .stop()
              .then(() => {
                try {
                  html5QrCode.clear();
                } catch {}
              })
              .catch(() => {});
          } else {
            try {
              html5QrCode.clear();
            } catch {}
          }
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, []); // Run only once on mount

  // Unlock frame listener cleanly without stalling hardware camera autofocus
  useEffect(() => {
    if (!scannerStarted) return;
    if (isProcessing) {
      isLockedRef.current = true;
      return;
    }

    const timer = setTimeout(() => {
      isLockedRef.current = false;
    }, 150);
    return () => clearTimeout(timer);
  }, [isProcessing, scannerStarted]);

  const toggleTorch = async () => {
    if (!scannerRef.current) return;
    try {
      const nextState = !torchOn;
      await (scannerRef.current as any).applyVideoConstraints({
        advanced: [{ torch: nextState } as any],
      });
      setTorchOn(nextState);
    } catch {
      // ignore torch toggle error
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;

    try {
      // Separate reader: the live camera instance refuses file scans while it is running
      const decodedText = await new Html5Qrcode("reader-file").scanFile(file, false);
      onScanSuccess(decodedText);
    } catch {
      alert("No valid QR code detected in the selected image.");
    } finally {
      input.value = ""; // allow picking the same image again
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualCode.trim()) {
      onScanSuccess(manualCode.trim());
      setManualCode("");
    }
  };

  return (
    <div className="flex flex-col items-center w-full max-w-sm mx-auto">
      {/* Viewport Frame with Corner Brackets */}
      <div className="relative w-full aspect-square bg-black rounded-card-lg overflow-hidden border-2 border-border-default flex items-center justify-center shadow-elevated">
        <div id="reader-viewport" className="w-full h-full object-cover" />

        {/* Viewfinder Target Frame with glowing green corner brackets (matching Screen 13) */}
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-8">
          <div className="relative w-56 h-56">
            {/* Top-Left Bracket */}
            <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-semantic-success rounded-tl-lg" />
            {/* Top-Right Bracket */}
            <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-semantic-success rounded-tr-lg" />
            {/* Bottom-Left Bracket */}
            <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-semantic-success rounded-bl-lg" />
            {/* Bottom-Right Bracket */}
            <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-semantic-success rounded-br-lg" />
          </div>
        </div>

        {/* Camera Error / Fallback State */}
        {cameraError && (
          <div className="absolute inset-0 bg-bg-surface/95 p-6 flex flex-col items-center justify-center text-center">
            <AlertCircle className="w-10 h-10 text-semantic-warning mb-3" />
            <p className="text-sm text-content-secondary">{cameraError}</p>
          </div>
        )}
      </div>

      {/* Helper text */}
      <p className="text-sm text-content-muted mt-3 font-medium text-center">
        Scan the student&apos;s pass QR code
      </p>

      {/* Action Controls */}
      <div className="flex items-center gap-3 mt-3 w-full justify-center">
        {hasTorch && (
          <Button
            variant="secondary"
            size="sm"
            onClick={toggleTorch}
            icon={torchOn ? <FlashlightOff className="w-4 h-4 text-accent-primary" /> : <Flashlight className="w-4 h-4" />}
          >
            {torchOn ? "Flashlight Off" : "Flashlight On"}
          </Button>
        )}

        <Button
          variant="secondary"
          size="md"
          className="flex-1"
          onClick={() => fileInputRef.current?.click()}
          icon={<Upload className="w-4 h-4" />}
        >
          Upload Image
        </Button>
      </div>

      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        accept="image/*"
        className="hidden"
      />

      <div id="reader-file" className="hidden" />

      {/* Manual Code Entry Fallback */}
      <form onSubmit={handleManualSubmit} className="mt-3 w-full flex gap-2">
        <input
          type="text"
          value={manualCode}
          onChange={(e) => setManualCode(e.target.value)}
          placeholder="Or enter Pass ID / Token"
          className="flex-1 min-w-0 min-h-[46px] bg-bg-surface border border-border-default rounded-input px-3.5 py-2.5 text-base text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary"
        />
        <Button size="md" type="submit" pill={false}>
          Verify
        </Button>
      </form>
    </div>
  );
};
