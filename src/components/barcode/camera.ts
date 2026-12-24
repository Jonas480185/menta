/** One live camera scan, framework-free. Owns the media stream and releases it on every exit path. */
import { readScannedBarcode } from "@/domain/food/barcode";
import { loadDetector, type DetectedCode, type LoadedDetector } from "./detector";

/** Decoding every frame drains the battery without finding codes noticeably faster. */
export const SCAN_INTERVAL_MS = 200;
const MAX_DETECT_FAILURES = 5;

export type CameraProblem =
  "insecure" | "unsupported" | "denied" | "no-camera" | "in-use" | "decoder" | "failed";

export interface CameraScanCallbacks {
  onStarting(): void;
  onScanning(info: { torch: boolean }): void;
  onCode(code: string): void;
  onProblem(problem: CameraProblem): void;
}

export interface CameraScan {
  stop(): void;
  /** Resolves to false if the camera refused the setting. */
  setTorch(on: boolean): Promise<boolean>;
}

function toProblem(error: unknown): CameraProblem {
  switch (error instanceof Error || error instanceof DOMException ? error.name : "") {
    case "NotAllowedError":
    case "SecurityError":
      return "denied";
    case "NotFoundError":
    case "OverconstrainedError":
      return "no-camera";
    case "NotReadableError":
    case "AbortError":
      return "in-use";
    default:
      return "failed";
  }
}

export function startCameraScan(video: HTMLVideoElement, callbacks: CameraScanCallbacks): CameraScan {
  let stream: MediaStream | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finished = false;
  // True from the camera request until the release, including while the permission prompt is open.
  let active = false;
  // Bumped on every release, so that work started before it can tell that it is outdated.
  let run = 0;

  function release() {
    run++;
    active = false;
    clearTimeout(timer);
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    video.srcObject = null;
  }

  function stop() {
    finished = true;
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("pagehide", release);
    window.removeEventListener("pageshow", onVisibilityChange);
    release();
  }

  function fail(problem: CameraProblem) {
    stop();
    callbacks.onProblem(problem);
  }

  // A hidden tab must not keep the camera (and its indicator light) running.
  function onVisibilityChange() {
    if (document.visibilityState === "hidden") release();
    else if (!active && !finished) void start();
  }

  function scan(detector: LoadedDetector, current: number, failures: number) {
    timer = setTimeout(async () => {
      let codes: DetectedCode[] = [];
      let failed = failures;
      // Before the first frame `detect` would reject, which says nothing about the decoder.
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        try {
          codes = await detector.detect(video);
          failed = 0;
        } catch {
          failed++;
        }
      }
      if (current !== run) return;

      for (const found of codes) {
        const code = readScannedBarcode(found.rawValue, found.format);
        if (code) {
          stop();
          callbacks.onCode(code);
          return;
        }
      }

      if (failed < MAX_DETECT_FAILURES) return scan(detector, current, failed);
      if (!detector.native) return fail("decoder");
      try {
        const replacement = await loadDetector({ skipNative: true });
        if (current === run) scan(replacement, current, 0);
      } catch {
        if (current === run) fail("decoder");
      }
    }, SCAN_INTERVAL_MS);
  }

  async function start() {
    release();
    active = true;
    const current = run;
    callbacks.onStarting();
    if (window.isSecureContext === false) return fail("insecure");
    if (!navigator.mediaDevices?.getUserMedia) return fail("unsupported");

    // Load the decoder while the permission prompt is open.
    const decoder = loadDetector().catch(() => null);
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      // The page may have been left while the permission prompt was open.
      if (current !== run) return media.getTracks().forEach((track) => track.stop());
      stream = media;
      video.srcObject = media;
      await video.play();
      const detector = await decoder;
      if (current !== run) return;
      if (!detector) return fail("decoder");

      const track = media.getVideoTracks()[0];
      const capabilities = track?.getCapabilities?.() as { torch?: boolean } | undefined;
      callbacks.onScanning({ torch: capabilities?.torch === true });
      scan(detector, current, 0);
    } catch (error) {
      if (current === run) fail(toProblem(error));
    }
  }

  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("pagehide", release);
  window.addEventListener("pageshow", onVisibilityChange);
  void start();

  return {
    stop,
    async setTorch(on) {
      const track = stream?.getVideoTracks()[0];
      if (!track) return false;
      try {
        await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
        return true;
      } catch {
        return false;
      }
    },
  };
}
