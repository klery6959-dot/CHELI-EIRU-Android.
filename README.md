# EIRU — CHELI

EIRU is being rebuilt as an Android-friendly, installable Progressive Web App (PWA), with an offline-first shell and a staged path toward local AI inference.

## Current milestone: PWA foundation

- Responsive app shell.
- Device capability diagnostics (WebGPU, WebAssembly, storage estimate, service worker).
- Service-worker caching for the application shell.
- No model download or inference is enabled yet.

## Development principles

1. Verify browser/device capabilities before choosing an inference backend.
2. Prefer on-device inference; do not send prompts to a remote service by default.
3. Keep the application usable offline after its first successful load.
4. Treat model files as optional assets with explicit storage checks and user consent.
5. Never claim WebGPU support until the runtime probe succeeds on the target device.

## Run locally

Serve this directory over localhost or HTTPS (service workers require a secure context):

```bash
python -m http.server 8080
```

Open `http://localhost:8080` in a modern browser.

## Target device

Initial target: Redmi Note 12 (Snapdragon 685, 8 GB RAM, Android 15 / HyperOS). Actual browser support and performance must be measured on-device; hardware specifications alone do not guarantee WebGPU availability.

## Roadmap

- [x] PWA application shell
- [x] Basic device diagnostics
- [x] Offline shell caching
- [ ] Test installation and offline reload on target phone
- [ ] Benchmark WebGPU and WASM on the target browser
- [ ] Select and validate a compact Malay-capable model
- [ ] Add consent-based model download and local inference
