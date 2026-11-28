# EIRU — CHELI

EIRU is being rebuilt as an Android-friendly, installable Progressive Web App (PWA), with an offline-first shell and a staged path toward local AI inference.

## Current milestone: PWA foundation

- Responsive app shell.
- Device capability diagnostics (WebGPU, WebAssembly, storage estimate, service worker).
- Service-worker caching for the application shell.
- No model download or inference is enabled yet.

## Deploy preview with GitHub Pages

The repository is private. GitHub Pages for private repositories requires an eligible GitHub plan. If Pages is unavailable for this account, do not make the repository public just to test the app; choose a suitable HTTPS host instead. A published Pages site may be publicly reachable depending on its visibility settings, so do not place secrets or private model files in the published site.

1. Open **Settings → Pages** in this repository.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Open **Actions** and select **Deploy EIRU PWA**. The workflow runs when changes are pushed to `eiru/pwa-foundation` or `main`, or when started manually.
4. Wait for the run to finish successfully. Open **Settings → Pages** and use **Visit site** to get the actual published URL. The URL is not assumed in advance.
5. If Pages is not offered because of the plan, keep the repository private and use another HTTPS static host with access controls.

## Test on Redmi Note 12

Use the actual URL shown by the deployment. On the phone:

1. Open the URL in Chrome and wait for the page to finish loading.
2. Tap **JALANKAN SEMAKAN**. Record the results for Secure Context, WebAssembly, WebGPU, Storage, and Service Worker.
3. Use Chrome's menu → **Add to Home screen** (or **Install app**, if shown). Launch EIRU from the new home-screen icon.
4. While online, reload EIRU once and wait for the page to finish loading so the service worker can cache the app shell.
5. Turn on Airplane mode, then reopen EIRU from its home-screen icon. Confirm that the app shell still opens. Turn Airplane mode off afterward.
6. Repeat after closing Chrome fully. Note any failed checks or console errors.

### Test record

| Test | Expected result |
|---|---|
| HTTPS / secure context | Pass |
| WebAssembly | API available |
| WebGPU | Report actual browser result; not assumed |
| Service Worker | Supported and registered |
| Install | EIRU opens from home screen |
| Offline reload | App shell opens after first online load |

If offline reload fails, reconnect to the internet, open EIRU, reload once, wait for completion, then repeat the offline test. Do not download any model during this milestone.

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
- [ ] Deploy and test installation/offline reload on target phone
- [ ] Benchmark WebGPU and WASM on the target browser
- [ ] Select and validate a compact Malay-capable model
- [ ] Add consent-based model download and local inference
