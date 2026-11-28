# Redmi Note 12 — Qwen device test protocol

## Purpose

Verify the Qwen2.5-0.5B-Instruct browser runtime on the target Android device. This protocol is a test plan, not evidence that the tests have passed.

## Target configuration

- Device: Redmi Note 12
- SoC: Snapdragon 685
- RAM: 8 GB
- OS: Android 15 / HyperOS 2
- App: EIRU PWA, branch `eiru/pwa-foundation`
- Model: `onnx-community/Qwen2.5-0.5B-Instruct`
- Runtime: Transformers.js 3.7.2

## Before testing

1. Deploy the current branch to the intended HTTPS origin and verify the deployed commit. Do not use an older deployment.
2. Open EIRU in the target Android browser.
3. Run **JALANKAN SEMAKAN** and **JALANKAN UJIAN GPU**. Record the results; a passing WebGPU smoke test does not prove ONNX model compatibility.
4. Ensure sufficient free device storage. The Q4F16 ONNX weight is about 483 MB; tokenizer, configuration, runtime and cache data require additional space.
5. Keep the device cool and avoid running repeated long generation tests. Stop if the browser becomes unstable or the device reports overheating.

## Test A — Online model initialization

1. Keep a stable Wi-Fi connection.
2. Reload EIRU once so the Service Worker can install and control the page.
3. Press **MUAT TURUN & AKTIFKAN QWEN**.
4. Wait for the model status to show the selected provider.
5. Record the provider: WebGPU Q4F16 or WASM CPU Q8.
6. Record total load time, final status, storage estimate before/after, and any console or UI error.

Pass condition: pipeline initialization completes and the interface reports the provider actually selected. A download reaching 100% alone is not a pass.

## Test B — Basic inference

Send these prompts one at a time:

1. `Balas dalam Bahasa Melayu. Terangkan fungsi Service Worker dalam satu ayat.`
2. `Berikan tiga langkah ringkas untuk menguji aplikasi offline.`
3. `Apakah perkara utama yang saya tanya tadi?`

Record whether each response is non-empty, coherent, and returned without an error. Record approximate response time. Do not infer general Malay-language quality from only these prompts.

## Test C — Reload while online

1. Reload EIRU.
2. Confirm the app shell opens.
3. Load Qwen again.
4. Record whether model assets are reused from browser cache and whether a fresh network download appears necessary.

Pass condition: model initializes again. Faster loading is useful evidence of cache reuse, but does not prove every required file is available offline.

## Test D — Offline cold-start

Only begin after Test A and B pass.

1. Close the EIRU tab/PWA.
2. Enable Airplane mode and confirm Wi-Fi/mobile data are off.
3. Reopen EIRU from its installed PWA shortcut or the same browser origin.
4. Confirm the app shell appears.
5. Press **MUAT TURUN & AKTIFKAN QWEN**.
6. Confirm a provider is selected and send the first short prompt from Test B.

Pass condition: app shell, runtime, model initialization and at least one generation all succeed with network connectivity disabled.

If this fails, record the exact stage and error. Do not clear site data before collecting the evidence.

## Test E — Provider fallback

If WebGPU initialization fails, record the error and confirm whether WASM Q8 initializes. If WebGPU initializes but generation fails, confirm whether the updated inference fallback switches to WASM and retries the same prompt.

Pass condition: fallback provider is explicitly shown and a short response is generated. If neither provider works, record the complete error text.

## Results record

| Field | Result |
|---|---|
| Test date/time | |
| Browser + version | |
| EIRU deployed commit | |
| WebGPU smoke test | |
| Model provider | |
| Online model load time | |
| First response time | |
| Reload/cache result | |
| Offline app shell | |
| Offline model initialization | |
| Offline generation | |
| Error text / notes | |

## Current limitations

- No real Redmi Note 12 Qwen inference result has been recorded yet.
- WebGPU adapter and compute tests are not equivalent to ONNX Qwen inference.
- Browser storage quota and persistent-storage status do not guarantee cache retention.
- Offline readiness is only confirmed after Test D passes on the actual device.
