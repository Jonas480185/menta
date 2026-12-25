# ADR 0007: Barcode-Scanner per WebAssembly unter strenger CSP

Status: angenommen

## Kontext

Der native `BarcodeDetector` fehlt in mehreren Browsern. Ohne Ersatz gäbe es dort keinen Scan. Die
Content Security Policy soll dabei keine fremden Quellen und kein allgemeines `eval` erlauben.

## Entscheidung

Zuerst wird der native `BarcodeDetector` verwendet, wenn er EAN-13 und EAN-8 unterstützt. Sonst lädt die
App ZXing als WebAssembly (`barcode-detector`, `zxing-wasm`) erst bei Bedarf und liefert die `.wasm`-Datei
vom eigenen Ursprung aus. Die CSP erlaubt dafür `'wasm-unsafe-eval'`.

## Alternativen

- **Nur nativer Detector.** Kein zusätzlicher Code, aber kein Scan in Browsern ohne Unterstützung.
- **WebAssembly vom CDN der Bibliothek** (deren Vorgabe). Bräuchte eine fremde Quelle in der CSP.

## Folgen

- `'wasm-unsafe-eval'` steht auf jeder Seite, nicht nur auf `/scan`: Bei Navigation im Client bleibt die
  Policy des zuerst geladenen Dokuments aktiv.
- Die Versionen von `zxing-wasm` in der App und in `barcode-detector` müssen übereinstimmen.
- Ohne Kamera bleiben Handeingabe und Foto. Der End-to-End-Test nutzt eine simulierte Kamera in Chromium.

Code: `src/components/barcode`, `src/server/security/csp.ts`, Test: `e2e/barcode-scan.spec.ts`.
