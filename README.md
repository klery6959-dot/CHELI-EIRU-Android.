# EIRU — CHELI

EIRU is an Android-friendly, installable Progressive Web App (PWA) designed for offline-first local AI inference.

## Current milestone: Qwen2.5-0.5B-Instruct ONNX integration 0.5.0

- Existing app shell, device diagnostics, WebGPU smoke test, and basic WebGPU-vs-JavaScript benchmark retained.
- Replaced the experimental project-created EIRU v0.2 character predictor panel with the third-party open model **Qwen2.5-0.5B-Instruct**.
- Browser inference uses Hugging Face Transformers.js and the ONNX Community model repository: `onnx-community/Qwen2.5-0.5B-Instruct`.
- Loader attempts WebGPU with `q4f16`; if initialization fails, it attempts WASM with `q8`.
- Transformers.js is imported dynamically only after the Service Worker controls the page, allowing the runtime module request to pass through the app's cache handler. Browser model caching and WASM caching are enabled so assets can be reused after the initial download. The UI reports the origin storage quota estimate and whether persistent storage was granted. These are browser quota indicators, not a guarantee of physical free disk space or permanent retention. Offline use still requires the first load to finish successfully and the browser to retain its cache.
- No model weights are committed to this Git repository; they are fetched from Hugging Face and cached by the browser.
- Model loading and generation must still be tested on the target Android phone. WebGPU smoke-test success does not guarantee ONNX operator compatibility or sufficient available memory.

## Model provenance

- Model: [Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct)
- Browser ONNX conversion: [onnx-community/Qwen2.5-0.5B-Instruct](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct)
- Runtime: [Transformers.js](https://github.com/huggingface/transformers.js)
- The upstream Qwen model card specifies Apache-2.0. Review the upstream model card and repository files for the exact artifacts and notices used.

## Runtime behavior

1. Open EIRU over HTTPS.
2. Press **JALANKAN SEMAKAN** and confirm the secure context, WebAssembly, WebGPU, storage, and Service Worker checks.
3. Press **MUAT TURUN & AKTIFKAN QWEN** while online. The loader tries WebGPU Q4F16 first and then WASM Q8 if WebGPU initialization fails.
4. Wait until the model status says it is active. A successful pipeline initialization indicates the required model assets were fetched and the runtime session was created.
5. Send a short test prompt.
6. Close and reopen EIRU while online once, then test again with Airplane mode enabled. Offline success depends on browser cache retention and available storage.
7. Record the exact model status, browser version, selected provider, and any error message.

## Storage and device notes

- The Q4F16 ONNX weight file is approximately 483 MB on Hugging Face; supporting tokenizer/config/runtime files add further storage use.
- The browser cache is separate from the Service Worker app-shell cache. Clearing site data can remove model assets.
- Android may reclaim browser storage under pressure. Offline retention is therefore best-effort unless persistent storage is granted and verified.
- The WebGPU benchmark in this app is a simple compute comparison, not an LLM inference benchmark.

## Deploy

The app is a static site. Deploy branch `eiru/pwa-foundation` with repository root (`.`) as the publish directory and no build command. Verify the actual Netlify deploy status before treating changes as live.

## Validation and device testing

- A GitHub Actions static-validation workflow checks JavaScript syntax, the PWA manifest JSON, and required app-shell files. This is not a deployment workflow and does not validate browser inference.
- Follow [`TESTING-REDMI-NOTE-12.md`](./TESTING-REDMI-NOTE-12.md) to record online initialization, inference, reload/cache, offline cold-start, and provider fallback results.
- The previous workflow run named `Deploy EIRU PWA` used GitHub Pages actions, not Netlify deployment. Its run failed; detailed logs were unavailable during review, so the exact failure cause remains unconfirmed.

## Target device

Initial target: Redmi Note 12 (Snapdragon 685, 8 GB RAM, Android 15 / HyperOS). Actual model loading, thermal behavior, memory pressure, and generation speed must be measured on-device.

## Roadmap

- [x] PWA shell and diagnostics
- [x] WebGPU compute smoke test and simple benchmark
- [x] Replace the custom EIRU character model UI with an open-source Qwen ONNX loader
- [x] Add WebGPU-first / WASM-fallback initialization path
- [x] Enable Transformers.js browser model caching
- [ ] Verify Qwen WebGPU inference on the target phone
- [ ] Verify WASM fallback on the target phone
- [ ] Verify fully offline reload after the first successful model load
- [ ] Measure actual model load time, memory use, and token generation speed on device
