// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const detect = vi.hoisted(() => vi.fn());
const loadDetector = vi.hoisted(() => vi.fn());
vi.mock("./detector", () => ({ loadDetector }));

import { BarcodeScanner } from "./barcode-scanner";

const EAN = "4000417025005";

const track = {
  stop: vi.fn(),
  getCapabilities: vi.fn((): { torch?: boolean } => ({})),
  applyConstraints: vi.fn(async () => {}),
};
const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
const getUserMedia = vi.fn();
const fetchMock = vi.fn();

function setVisibility(state: "visible" | "hidden") {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
}

const domError = (name: string) => new DOMException("nope", name);
const renderScanner = () => render(<BarcodeScanner query="date=2026-10-01&meal=m1" />);
const status = () => screen.getByRole("status");
const scanningStarted = () => waitFor(() => expect(status()).toBeEmptyDOMElement());

beforeEach(() => {
  vi.stubGlobal("isSecureContext", true);
  vi.stubGlobal("fetch", fetchMock);
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
  Object.defineProperty(HTMLMediaElement.prototype, "readyState", { configurable: true, get: () => 4 });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  getUserMedia.mockReset().mockResolvedValue(stream);
  detect.mockReset().mockResolvedValue([]);
  loadDetector.mockReset().mockResolvedValue({ native: false, detect });
  fetchMock.mockReset().mockResolvedValue({ ok: true, json: async () => ({ foodId: "f1" }) });
  push.mockReset();
  track.stop.mockReset();
  track.applyConstraints.mockClear();
  track.getCapabilities.mockReturnValue({});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("BarcodeScanner camera", () => {
  it("looks up a detected code once, releases the camera and opens the food", async () => {
    detect.mockResolvedValue([{ rawValue: EAN, format: "ean_13" }]);
    renderScanner();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/log/food/f1?date=2026-10-01&meal=m1"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(`/api/foods/barcode/${EAN}`);
    expect(track.stop).toHaveBeenCalled();
  });

  it("ignores a misread and keeps scanning", async () => {
    detect.mockResolvedValueOnce([{ rawValue: "4000417025006", format: "ean_13" }]);
    renderScanner();
    await waitFor(() => expect(detect.mock.calls.length).toBeGreaterThan(1));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(track.stop).not.toHaveBeenCalled();
  });

  it("waits between detections", async () => {
    renderScanner();
    await scanningStarted();
    await act(() => new Promise((resolve) => setTimeout(resolve, 500)));
    expect(detect.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it("opens the create form for an unknown product", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ foodId: null }) });
    detect.mockResolvedValue([{ rawValue: EAN }]);
    renderScanner();
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/foods/new?barcode=${EAN}&from=log`));
  });

  it("stops after a failed lookup and scans again only on request", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false });
    detect.mockResolvedValue([{ rawValue: EAN }]);
    renderScanner();
    expect(await screen.findByRole("alert")).toHaveTextContent("Die Suche hat nicht geklappt.");
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "Erneut scannen" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
  });

  it("releases the camera when leaving the page", async () => {
    const { unmount } = renderScanner();
    await scanningStarted();
    unmount();
    expect(track.stop).toHaveBeenCalled();
  });

  it("releases a stream that arrives after the page was left", async () => {
    let grant: (value: unknown) => void = () => {};
    getUserMedia.mockReturnValue(new Promise((resolve) => (grant = resolve)));
    const { unmount } = renderScanner();
    unmount();
    await act(async () => grant(stream));
    expect(track.stop).toHaveBeenCalled();
  });

  it("releases the camera in a hidden tab and restarts when visible again", async () => {
    renderScanner();
    await scanningStarted();
    setVisibility("hidden");
    expect(track.stop).toHaveBeenCalledTimes(1);
    setVisibility("visible");
    await scanningStarted();
    expect(getUserMedia).toHaveBeenCalledTimes(2);
  });

  it("does not ask twice while the permission prompt is open", async () => {
    getUserMedia.mockReturnValue(new Promise(() => {}));
    renderScanner();
    setVisibility("visible");
    act(() => void window.dispatchEvent(new Event("pageshow")));
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["NotAllowedError", "Kein Zugriff auf die Kamera."],
    ["NotFoundError", "Keine Kamera gefunden."],
    ["NotReadableError", "Die Kamera ist gerade belegt."],
    ["TypeError", "Die Kamera lässt sich nicht starten."],
  ])("explains %s and offers a retry", async (name, message) => {
    getUserMedia.mockRejectedValueOnce(domError(name));
    renderScanner();
    await waitFor(() => expect(status()).toHaveTextContent(message));
    await userEvent.click(screen.getByRole("button", { name: "Erneut versuchen" }));
    await scanningStarted();
  });

  it("explains an insecure context without asking for the camera", async () => {
    vi.stubGlobal("isSecureContext", false);
    renderScanner();
    await waitFor(() => expect(status()).toHaveTextContent("sichere Verbindung"));
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Erneut/ })).not.toBeInTheDocument();
  });

  it("explains a browser without camera access", async () => {
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: undefined });
    renderScanner();
    await waitFor(() => expect(status()).toHaveTextContent("Dieser Browser gibt die Kamera nicht frei."));
  });

  it("releases the camera when the decoder cannot be loaded", async () => {
    loadDetector.mockRejectedValue(new Error("offline"));
    renderScanner();
    await waitFor(() => expect(status()).toHaveTextContent("Der Scanner konnte nicht geladen werden."));
    expect(track.stop).toHaveBeenCalled();
  });

  it("releases the camera when the video cannot play", async () => {
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValue(domError("NotSupportedError"));
    renderScanner();
    await waitFor(() => expect(status()).toHaveTextContent("Die Kamera lässt sich nicht starten."));
    expect(track.stop).toHaveBeenCalled();
  });

  it("replaces a native detector that keeps failing", async () => {
    const broken = vi.fn().mockRejectedValue(new Error("service unavailable"));
    loadDetector.mockReset();
    loadDetector
      .mockResolvedValueOnce({ native: true, detect: broken })
      .mockResolvedValue({ native: false, detect });
    detect.mockResolvedValue([{ rawValue: EAN }]);
    renderScanner();
    await waitFor(() => expect(push).toHaveBeenCalled(), { timeout: 3000 });
    expect(loadDetector).toHaveBeenLastCalledWith({ skipNative: true });
  });

  it("toggles the torch where the camera has one", async () => {
    track.getCapabilities.mockReturnValue({ torch: true });
    renderScanner();
    const button = await screen.findByRole("button", { name: "Taschenlampe" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(button);
    expect(track.applyConstraints).toHaveBeenCalledWith({ advanced: [{ torch: true }] });
    expect(button).toHaveAttribute("aria-pressed", "true");
  });

  it("shows no torch button without a torch", async () => {
    renderScanner();
    await scanningStarted();
    expect(screen.queryByRole("button", { name: "Taschenlampe" })).not.toBeInTheDocument();
  });
});

describe("BarcodeScanner manual entry", () => {
  async function enter(value: string) {
    renderScanner();
    await userEvent.type(screen.getByRole("textbox", { name: "Barcode" }), value);
    await userEvent.click(screen.getByRole("button", { name: "Suchen" }));
  }

  it.each([
    ["1234567", "8 bis 14 Ziffern"],
    ["4000417025006", "Die Prüfziffer passt nicht."],
  ])("rejects %s before any lookup", async (value, message) => {
    await enter(value);
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("looks up a valid code typed with spaces and releases the camera", async () => {
    await enter("4 000417 025005");
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(`/api/foods/barcode/${EAN}`);
    expect(track.stop).toHaveBeenCalled();
  });
});

describe("BarcodeScanner photo", () => {
  const close = vi.fn();
  const choose = () =>
    fireEvent.change(screen.getByLabelText("Foto mit Barcode"), {
      target: { files: [new File(["x"], "code.png", { type: "image/png" })] },
    });

  beforeEach(() => {
    getUserMedia.mockRejectedValue(domError("NotFoundError"));
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({ width: 3200, height: 2400, close })),
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as never);
    close.mockReset();
  });

  it("decodes a photo, scaled first and then at full size", async () => {
    const widths: number[] = [];
    detect.mockImplementation(async (canvas: HTMLCanvasElement) => {
      widths.push(canvas.width);
      return widths.length === 2 ? [{ rawValue: EAN, format: "ean_13" }] : [];
    });
    renderScanner();
    choose();
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(widths).toEqual([1600, 3200]);
    expect(close).toHaveBeenCalled();
  });

  it("says when the photo has no barcode", async () => {
    renderScanner();
    choose();
    expect(await screen.findByRole("alert")).toHaveTextContent("kein Barcode erkannt");
    expect(push).not.toHaveBeenCalled();
  });

  it("says when the file is not a readable image", async () => {
    vi.mocked(createImageBitmap).mockRejectedValue(new Error("decode"));
    renderScanner();
    choose();
    expect(await screen.findByRole("alert")).toHaveTextContent("lässt sich nicht öffnen");
  });
});
