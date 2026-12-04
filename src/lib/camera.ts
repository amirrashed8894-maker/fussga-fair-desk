export type CameraStart = { stream: MediaStream | null; error: "denied" | "unavailable" | null };

/**
 * Ask for the rear camera. Must be called synchronously inside the user's tap handler:
 * iOS Safari only shows the permission prompt / starts the camera from a user gesture.
 */
export function startRearCamera(): Promise<CameraStart> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    return Promise.resolve({ stream: null, error: "unavailable" });
  }
  let request: Promise<MediaStream>;
  try {
    request = navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
  } catch {
    return Promise.resolve({ stream: null, error: "unavailable" });
  }
  return request.then(
    (stream) => ({ stream, error: null }),
    (reason: unknown) => {
      const name = (reason as { name?: string })?.name ?? "";
      return { stream: null, error: name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError" ? "denied" : "unavailable" };
    },
  );
}

export function stopStream(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((track) => track.stop());
}
