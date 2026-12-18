"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, ScanLine, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function decodeImageToQr(img: HTMLImageElement): string | null {
  const attempts = [1, 0.5];
  for (const scale of attempts) {
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) continue;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    const hit = jsQR(data.data, w, h, { inversionAttempts: "attemptBoth" });
    if (hit?.data) return hit.data;
  }
  return null;
}

/** Accepts a scanned QR image, live camera scan, URL, or bare UUID token and opens the public passport. */
export function VerifyBox({ samples }: { samples?: { label: string; token: string }[] }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    setScanning(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const go = useCallback(
    (raw: string) => {
      const m = raw.trim().match(UUID_RE);
      if (!m) {
        setError("That doesn't look like a valid FoodTrace QR code.");
        return false;
      }
      stopCamera();
      router.push(`/verify/${m[0].toLowerCase()}`);
      return true;
    },
    [router, stopCamera],
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const decoded = decodeImageToQr(img);
      if (!decoded) {
        setError("Could not detect a QR code in that image. Try a clearer QR PNG or JPG.");
        return;
      }
      setValue(decoded);
      go(decoded);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError("Could not read that image file.");
    };
    img.src = url;
  };

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera scanning isn't supported in this browser. Upload the QR image instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setScanning(true);

      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { willReadFrequently: true });

      const tick = () => {
        const video = videoRef.current;
        if (!video || !streamRef.current) return;
        if (video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA && ctx) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const hit = jsQR(imgData.data, canvas.width, canvas.height, { inversionAttempts: "dontInvert" });
          if (hit?.data && go(hit.data)) return;
        }
        rafRef.current = requestAnimationFrame(tick);
      };

      requestAnimationFrame(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          void videoRef.current.play().catch(() => {});
          rafRef.current = requestAnimationFrame(tick);
        }
      });
    } catch {
      stopCamera();
      setError("Camera access was denied or unavailable. Use Upload QR image instead.");
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-5 text-foreground">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(value);
        }}
        className="flex flex-col gap-2 sm:flex-row"
      >
        <label className="sr-only" htmlFor="verify-code">
          Product code
        </label>
        <Input
          id="verify-code"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          placeholder="Paste the code or link from the pack"
          className="h-11 bg-background"
        />
        <Button type="submit" size="lg" className="h-11">
          <ScanLine data-icon="inline-start" />
          Verify
        </Button>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="sr-only"
          aria-label="Upload QR code image"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="size-3.5" aria-hidden="true" />
          Upload QR image
        </Button>
        {!scanning ? (
          <Button type="button" variant="outline" size="sm" onClick={startCamera}>
            <Camera className="size-3.5" aria-hidden="true" />
            Scan with camera
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm" onClick={stopCamera}>
            <X className="size-3.5" aria-hidden="true" />
            Stop camera
          </Button>
        )}
      </div>

      {scanning && (
        <div className="mt-3 overflow-hidden rounded-xl border border-border bg-black">
          <video
            ref={videoRef}
            playsInline
            muted
            className="aspect-video w-full object-cover"
          />
          <p className="bg-muted px-3 py-1.5 text-center text-xs text-muted-foreground">
            Point a FoodTrace QR code at the camera…
          </p>
        </div>
      )}

      {error && (
        <p className="mt-2 text-xs text-destructive" role="alert">
          {error}
        </p>
      )}

      {samples && samples.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          Try a real pack:
          {samples.map((s) => (
            <button
              key={s.token}
              type="button"
              onClick={() => go(s.token)}
              className="rounded-full border border-border bg-background px-3 py-1 font-medium text-foreground hover:border-primary"
            >
              {s.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
