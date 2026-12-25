"use client";

import { Flashlight, FlashlightOff, ImageUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cleanBarcodeInput, normalizeBarcode } from "@/domain/food/barcode";
import { cn } from "@/lib/utils";
import { startCameraScan, type CameraProblem, type CameraScan } from "./camera";
import { loadDetector } from "./detector";
import { readBarcodeFromPhoto, UnreadablePhotoError } from "./photo";

type CameraState =
  | { phase: "starting" }
  | { phase: "scanning"; torch: boolean; torchOn: boolean }
  /** Released on purpose, after a code was found or another input was used. */
  | { phase: "stopped" }
  | { phase: "problem"; problem: CameraProblem };

const PROBLEM_TEXT: Record<CameraProblem, string> = {
  insecure:
    "Die Kamera funktioniert nur über eine sichere Verbindung (https). Gib den Barcode ein oder wähle ein Foto.",
  unsupported: "Dieser Browser gibt die Kamera nicht frei. Gib den Barcode ein oder wähle ein Foto.",
  denied:
    "Kein Zugriff auf die Kamera. Erlaube ihn in den Browser-Einstellungen oder gib den Barcode unten ein.",
  "no-camera": "Keine Kamera gefunden. Gib den Barcode ein oder wähle ein Foto.",
  "in-use": "Die Kamera ist gerade belegt. Schließe andere Apps, die sie nutzen, und versuche es erneut.",
  decoder: "Der Scanner konnte nicht geladen werden. Prüfe deine Verbindung oder gib den Barcode ein.",
  failed: "Die Kamera lässt sich nicht starten. Gib den Barcode ein oder wähle ein Foto.",
};

/** Problems that can go away without reloading the page. */
const RETRYABLE: ReadonlySet<CameraProblem> = new Set(["denied", "no-camera", "in-use", "decoder", "failed"]);

export function BarcodeScanner({ query }: { query: string }) {
  const router = useRouter();
  const manualId = useId();
  const video = useRef<HTMLVideoElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const scan = useRef<CameraScan | null>(null);
  const mounted = useRef(false);
  const [camera, setCamera] = useState<CameraState>({ phase: "starting" });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<"lookup" | "photo" | null>(null);
  const [manual, setManual] = useState("");
  const [error, setError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    scan.current?.stop();
    scan.current = null;
    setCamera((state) => (state.phase === "problem" ? state : { phase: "stopped" }));
  }, []);

  const lookup = useCallback(
    async (code: string) => {
      stopCamera();
      setBusy("lookup");
      setError(null);
      try {
        const res = await fetch(`/api/foods/barcode/${encodeURIComponent(code)}`);
        if (!res.ok) throw new Error("lookup");
        const data = (await res.json()) as { foodId: string | null };
        // Do not pull the user back if they left the page while the request was running.
        if (!mounted.current) return;
        const sep = query ? `?${query}` : "";
        router.push(data.foodId ? `/log/food/${data.foodId}${sep}` : `/foods/new?barcode=${code}&from=log`);
      } catch {
        setError("Die Suche hat nicht geklappt. Versuch es noch einmal.");
        setBusy(null);
      }
    },
    [query, router, stopCamera],
  );

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // The camera must only restart on request, not whenever the router or the query changes identity.
  const onCode = useEffectEvent((code: string) => void lookup(code));

  useEffect(() => {
    if (!video.current) return;
    const current = startCameraScan(video.current, {
      onStarting: () => setCamera({ phase: "starting" }),
      onScanning: ({ torch }) => setCamera({ phase: "scanning", torch, torchOn: false }),
      onCode: (code) => onCode(code),
      onProblem: (problem) => setCamera({ phase: "problem", problem }),
    });
    scan.current = current;
    return () => current.stop();
  }, [attempt]);

  function restart() {
    setError(null);
    setAttempt((n) => n + 1);
  }

  async function toggleTorch() {
    if (camera.phase !== "scanning") return;
    const torchOn = !camera.torchOn;
    const ok = await scan.current?.setTorch(torchOn);
    // A camera that announces a torch but refuses it gets no button.
    setCamera((state) =>
      state.phase === "scanning" ? { ...state, torch: !!ok, torchOn: !!ok && torchOn } : state,
    );
  }

  async function choosePhoto(file: File) {
    stopCamera();
    setError(null);
    setBusy("photo");
    try {
      const code = await readBarcodeFromPhoto(file, await loadDetector());
      if (!mounted.current) return;
      if (code) return void lookup(code);
      setError("Auf dem Foto wurde kein Barcode erkannt. Versuch es näher und bei gutem Licht.");
    } catch (err) {
      setError(
        err instanceof UnreadablePhotoError
          ? "Dieses Bild lässt sich nicht öffnen. Wähle ein anderes Foto."
          : "Das Foto konnte nicht ausgewertet werden. Gib den Barcode unten ein.",
      );
    }
    setBusy(null);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const digits = cleanBarcodeInput(manual);
    if (digits.length < 8 || digits.length > 14) return setError("Ein Barcode hat 8 bis 14 Ziffern.");
    const code = normalizeBarcode(digits);
    if (!code) return setError("Die Prüfziffer passt nicht. Vergleiche die Ziffern unter dem Barcode.");
    void lookup(code);
  }

  const status =
    busy === "lookup"
      ? "Produkt wird gesucht …"
      : busy === "photo"
        ? "Foto wird ausgewertet …"
        : camera.phase === "problem"
          ? PROBLEM_TEXT[camera.problem]
          : camera.phase === "starting"
            ? "Kamera wird gestartet …"
            : camera.phase === "stopped"
              ? "Die Kamera ist aus."
              : "";
  const canRestart =
    !busy && (camera.phase === "stopped" || (camera.phase === "problem" && RETRYABLE.has(camera.problem)));
  // Without a picture there is no viewfinder: a short message replaces the empty frame.
  const viewing = !busy && (camera.phase === "starting" || camera.phase === "scanning");

  return (
    <div className="flex flex-col gap-4">
      <div
        className={cn(
          "relative overflow-hidden rounded-card bg-surface-inset",
          viewing ? "aspect-[4/3] max-h-[55dvh] w-full" : "flex flex-col items-start gap-3 p-4",
        )}
      >
        <video
          ref={video}
          aria-label="Kamerabild"
          className={viewing ? "size-full object-cover" : "hidden"}
          playsInline
          muted
        />
        {camera.phase === "scanning" && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 aspect-[2/1] w-[70%] -translate-1/2 rounded-lg border-2 border-primary"
          />
        )}
        <p
          role="status"
          className={cn(
            "text-body text-pretty",
            viewing &&
              "pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 px-6 text-center text-muted-foreground",
          )}
        >
          {status}
        </p>
        {canRestart && (
          <Button variant="outline" size="sm" onClick={restart}>
            {camera.phase === "stopped" ? "Erneut scannen" : "Erneut versuchen"}
          </Button>
        )}
        {camera.phase === "scanning" && camera.torch && (
          <Button
            variant="secondary"
            size="icon"
            className="absolute right-3 bottom-3"
            aria-label="Taschenlampe"
            aria-pressed={camera.torchOn}
            onClick={() => void toggleTorch()}
          >
            {camera.torchOn ? <FlashlightOff /> : <Flashlight />}
          </Button>
        )}
      </div>
      {camera.phase === "scanning" && (
        <p className="text-body-sm text-muted-foreground">Halte den Barcode in den Rahmen.</p>
      )}

      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        aria-label="Foto mit Barcode"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Reset so that choosing the same file again fires another change.
          e.target.value = "";
          if (file) void choosePhoto(file);
        }}
      />
      <Button variant="secondary" block disabled={busy !== null} onClick={() => fileInput.current?.click()}>
        <ImageUp aria-hidden="true" />
        Foto auswählen
      </Button>

      <form className="mt-2 flex flex-col gap-1.5 border-t border-border pt-4" onSubmit={submit}>
        <label htmlFor={manualId} className="text-body-sm font-medium">
          Ziffern unter dem Barcode
        </label>
        <div className="flex gap-2">
          <Input
            id={manualId}
            aria-label="Barcode"
            inputMode="numeric"
            placeholder="z. B. 4000417025005"
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            wrapperClassName="flex-1"
          />
          <Button type="submit" loading={busy === "lookup"} disabled={busy !== null}>
            Suchen
          </Button>
        </div>
      </form>
      {error && (
        <p role="alert" className="text-body-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
