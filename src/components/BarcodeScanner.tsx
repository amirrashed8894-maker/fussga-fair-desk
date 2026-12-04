import { useEffect, useRef, useState } from "react";
import { startRearCamera, type CameraStart } from "../lib/camera";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";

const hints = new Map<DecodeHintType, unknown>();
hints.set(DecodeHintType.POSSIBLE_FORMATS, [
  BarcodeFormat.QR_CODE,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.DATA_MATRIX,
  BarcodeFormat.PDF_417,
  BarcodeFormat.AZTEC,
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
]);
hints.set(DecodeHintType.TRY_HARDER, true);

/** Decode a barcode/QR from a photo (works on iOS Safari; no BarcodeDetector needed). */
export async function decodeBarcodeFromBlob(blob: Blob): Promise<string | null> {
  const url = URL.createObjectURL(blob);
  try {
    const reader = new BrowserMultiFormatReader(hints);
    const result = await reader.decodeFromImageUrl(url);
    return result.getText();
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Live camera scanner (ZXing, pure JS) with a photo-picker fallback. */
export function BarcodeScanner({
  title, closeLabel, photoLabel, failed, denied, notFound, scanning, onClose, onResult, cameraRequest,
}: {
  title: string;
  closeLabel: string;
  photoLabel: string;
  failed: string;
  denied: string;
  notFound: string;
  scanning: string;
  onClose: () => void;
  onResult: (text: string) => void;
  /** Camera request started inside the user's tap (see lib/camera.ts). */
  cameraRequest?: Promise<CameraStart> | null;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState("");
  const done = useRef(false);

  useEffect(() => {
    let controls: { stop: () => void } | null = null;
    let cancelled = false;
    const reader = new BrowserMultiFormatReader(hints);
    (async () => {
      const started = cameraRequest ? await cameraRequest : await startRearCamera();
      if (cancelled) return;
      if (!started.stream) {
        setError(started.error === "denied" ? denied : failed);
        setDetail(started.error ?? "unavailable");
        return;
      }
      const video = videoRef.current;
      if (!video) return;
      video.setAttribute("playsinline", "true");
      video.setAttribute("webkit-playsinline", "true");
      video.muted = true;
      video.autoplay = true;
      try {
        video.srcObject = started.stream;
        await video.play().catch(() => undefined);
        controls = await reader.decodeFromStream(started.stream, video, (result) => {
          if (result && !done.current) {
            done.current = true;
            onResult(result.getText());
          }
        });
        if (cancelled) controls.stop();
      } catch (reason) {
        const err = reason as { name?: string; message?: string };
        setError(failed);
        setDetail(`${err?.name ?? "Error"}: ${err?.message ?? ""}`.slice(0, 160));
      }
    })();
    return () => {
      cancelled = true;
      controls?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onPhoto(file: File | null) {
    if (!file) return;
    const text = await decodeBarcodeFromBlob(file);
    if (text) {
      done.current = true;
      onResult(text);
    } else setError(notFound);
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black" data-testid="barcode-scanner">
      <div className="flex items-center justify-between px-4 py-3 text-gold-100">
        <span className="font-semibold">{title}</span>
        <button type="button" onClick={onClose} className="rounded-full border border-white/30 px-3 py-1">{closeLabel}</button>
      </div>
      <video ref={videoRef} autoPlay playsInline muted className="min-h-0 flex-1 object-contain" />
      <p className="px-4 text-center text-sm text-gold-200">{error || scanning}</p>
      {detail && <p className="px-4 text-center font-mono text-[10px] text-gold-200/60" dir="ltr" data-testid="camera-error-detail">{detail}</p>}
      <label className="m-4 inline-flex min-h-12 cursor-pointer items-center justify-center rounded-2xl bg-gold-300 font-semibold text-crimson-950">
        {photoLabel}
        <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => void onPhoto(event.target.files?.[0] ?? null)} />
      </label>
    </div>
  );
}
