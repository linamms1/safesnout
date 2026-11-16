"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ImageUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const FORMATS = ["upc_a", "ean_13", "ean_8"] as const;

interface Detector {
  detect(source: ImageBitmapSource): Promise<{ rawValue: string }[]>;
}

let detectorPromise: Promise<Detector> | null = null;

/**
 * Native BarcodeDetector where the browser supports our formats (Chrome on Android,
 * Safari on macOS), otherwise the "barcode-detector" ponyfill (ZXing WebAssembly),
 * which iOS Safari needs. The .wasm file is served from our own site (/wasm/).
 */
function getDetector(): Promise<Detector> {
  detectorPromise ??= (async () => {
    const native = (globalThis as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> } })
      .BarcodeDetector;
    if (native) {
      try {
        const supported = await native.getSupportedFormats();
        if (FORMATS.every((f) => supported.includes(f))) return new native({ formats: [...FORMATS] });
      } catch {
        // fall through to the ponyfill
      }
    }
    const { BarcodeDetector, prepareZXingModule } = await import("barcode-detector/ponyfill");
    prepareZXingModule({
      overrides: {
        locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? "/wasm/zxing_reader.wasm" : prefix + path),
      },
    });
    return new BarcodeDetector({ formats: [...FORMATS] }) as unknown as Detector;
  })();
  return detectorPromise;
}

/**
 * Reads a pet food barcode from the camera or from a photo. Calls onDetected once
 * per scan (the camera stops at the first barcode), so each real scan leads to at
 * most one lookup.
 */
export function BarcodeScanner({ onDetected, disabled }: { onDetected: (code: string) => void; disabled?: boolean }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const stop = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setScanning(false);
  };

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  useEffect(() => {
    if (!scanning) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    (async () => {
      try {
        const detector = await getDetector();
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        const tick = async () => {
          if (cancelled) return;
          try {
            if (video.readyState >= 2) {
              const found = await detector.detect(video);
              if (found[0]?.rawValue && !cancelled) {
                cancelled = true;
                stop();
                onDetected(found[0].rawValue);
                return;
              }
            }
          } catch {
            // keep trying on the next frame
          }
          timer = setTimeout(tick, 250);
        };
        tick();
      } catch {
        if (!cancelled) {
          setMessage("The camera could not be opened. Allow camera access, or scan from a photo or type the digits.");
          stop();
        }
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restart only when scanning toggles
  }, [scanning]);

  async function scanPhoto(file: File | undefined) {
    if (!file) return;
    setMessage(null);
    try {
      const detector = await getDetector();
      const bitmap = await createImageBitmap(file);
      const found = await detector.detect(bitmap);
      bitmap.close();
      if (found[0]?.rawValue) onDetected(found[0].rawValue);
      else setMessage("No barcode was found in that photo. Try a closer, sharper photo, or type the digits.");
    } catch {
      setMessage("That photo could not be read. Try another photo, or type the digits.");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {scanning ? (
          <Button type="button" variant="outline" className="min-h-11" onClick={stop}>
            <X aria-hidden /> Stop camera
          </Button>
        ) : (
          <Button type="button" className="min-h-11" disabled={disabled} onClick={() => (setMessage(null), setScanning(true))}>
            <Camera aria-hidden /> Scan with camera
          </Button>
        )}
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-medium hover:bg-muted has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50">
          <ImageUp className="size-4" aria-hidden /> Scan from a photo
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            data-testid="barcode-photo-input"
            disabled={disabled}
            onChange={(e) => {
              void scanPhoto(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {scanning && (
        <video ref={videoRef} className="aspect-video w-full rounded-lg bg-black object-cover" muted playsInline aria-label="Camera preview for barcode scanning" />
      )}
      {message && (
        <p role="status" className="text-sm text-amber-900">
          {message}
        </p>
      )}
    </div>
  );
}
