# EIRU — CHELI

EIRU is being rebuilt as an Android-friendly, installable Progressive Web App (PWA), with an offline-first shell and a staged path toward local AI inference.

## Current milestone: EIRU v0.2 ONNX integration v0.4.0

- Responsive application shell and device capability diagnostics.
- WebGPU adapter detection.
- Explicit GPU device creation with `adapter.requestDevice()`.
- Minimal WGSL compute shader writes a known four-value result; the app reads it back and checks the expected values.
- Service-worker cache version updated to v0.4.0.
- Three workload sizes (4,096 / 65,536 / 262,144 float values) benchmarked on WebGPU and JavaScript CPU.
- GPU output is checked against CPU output before reporting timings.
- Added an experimental EIRU v0.2 ONNX inference panel.
- ONNX Runtime Web 1.20.1 initially uses the WASM execution provider; WebGPU benchmark success does not by itself guarantee ONNX WebGPU operator compatibility.
- Model bytes are SHA-256 checked before session creation.
- The model is character-level and is not an instruction-following chatbot.

The benchmark is a lightweight comparison, not a model-inference speed test. GPU timing includes command submission and buffer readback; CPU timing measures the equivalent JavaScript typed-array loop. Results vary by browser, thermal state, and background activity. The ONNX v0.2 model is a small experimental character predictor; it should not be evaluated as a conversational assistant.

## Deploy with Netlify

The site is configured for Netlify in `netlify.toml`. Deploy the existing GitHub branch without adding a build step:

1. Sign in to Netlify and choose **Add new project → Import an existing project**.
2. Connect GitHub and authorize access to `klery6959-dot/CHELI-EIRU-Android.`.
3. Select branch `eiru/pwa-foundation`.
4. Set **Build command** to empty (no build command).
5. Set **Publish directory** to `.` (repository root).
6. Deploy the site. Netlify will provide the actual HTTPS URL.
7. For later updates, push commits to `eiru/pwa-foundation`; Netlify will build and publish automatically.

Keep secrets, API keys, and private data out of the published directory. The EIRU v0.2 model is intended to be a public static asset in `models/`.

## Test on Redmi Note 12

Use the actual HTTPS URL provided by Netlify. On the phone:

1. Open the URL in Chrome and wait for the page to finish loading.
2. Tap **JALANKAN SEMAKAN** and record the Secure Context, WebAssembly, WebGPU adapter, Storage, and Service Worker results.
3. Tap **JALANKAN UJIAN GPU**. Expected result: `PASS` with output `[4, 7, 10, 13]`.
4. Tap **JALANKAN BENCHMARK** and record all three WebGPU / CPU timing rows. Run it once after the phone has cooled and avoid other heavy apps during the test.
5. Use Chrome's menu → **Add to Home screen** (or **Install app**, if shown). Launch EIRU from the new home-screen icon.
6. While online, reload EIRU once and wait for the page to finish loading so the service worker can cache the app shell.
7. Turn on Airplane mode, then reopen EIRU from its home-screen icon. Confirm that the app shell still opens. Turn Airplane mode off afterward.
8. Repeat after closing Chrome fully. Note any failed checks or console errors.

### Test record

| Test | Expected result |
|---|---|
| HTTPS / secure context | Pass |
| WebAssembly | API available |
| WebGPU adapter | Adapter returned |
| WebGPU device | Device creation succeeds |
| WebGPU compute | Pass; output `[4, 7, 10, 13]` |
| Service Worker | Supported and registered |
| Install | EIRU opens from home screen |
| Offline reload | App shell opens after first online load |

If the compute test fails, record the exact error message and browser version. For the ONNX panel, first confirm that `models/eiru_model_v0.2.onnx` exists and its SHA-256 matches the expected hash.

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
- [x] WebGPU adapter detection
- [x] WebGPU device and compute smoke test (pending on-device verification)
- [ ] Deploy and test installation/offline reload on target phone
- [x] Add initial WebGPU vs JavaScript CPU benchmark
- [ ] Repeat benchmark and assess run-to-run variance on the target browser
- [x] Integrate EIRU v0.2 ONNX loader and character-generation test panel
- [ ] Upload the original `eiru_model_v0.2.onnx` binary to `models/` (SHA-256 must match the manifest in `app.js`)
- [ ] Validate ONNX inference on the target phone
- [ ] Cache ONNX Runtime assets and model for offline first-use/return-use
