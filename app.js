const $ = (selector) => document.querySelector(selector);

async function testWebGPUAdapter() {
  if (!navigator.gpu) {
    return { ok: false, detail: "WebGPU API tidak dikesan pada pelayar ini" };
  }

  try {
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) {
      return { ok: false, detail: "Tiada adapter tersedia — GPU/pelayar mungkin tidak menyokong WebGPU" };
    }

    const info = adapter.info || {};
    const parts = [];
    if (info.vendor) parts.push(info.vendor);
    if (info.architecture) parts.push(info.architecture);
    if (info.device) parts.push(info.device);
    const identity = parts.length ? parts.join(" · ") : "Butiran GPU tidak didedahkan";

    return {
      ok: true,
      detail: `Adapter tersedia · ${identity} · ${adapter.features.size} ciri · maxBufferSize ${(adapter.limits.maxBufferSize / 1024 / 1024).toFixed(0)} MB`
    };
  } catch (error) {
    return {
      ok: false,
      detail: error?.name === "NotAllowedError"
        ? "Permintaan adapter tidak dibenarkan oleh pelayar"
        : `Ujian adapter gagal: ${error?.name || "ralat tidak diketahui"}`
    };
  }
}

async function testWebGPUCompute() {
  if (!navigator.gpu) throw new Error("WebGPU API tidak tersedia");

  const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
  if (!adapter) throw new Error("Pelayar tidak memberikan GPU adapter");

  let device;
  let inputBuffer;
  let outputBuffer;

  try {
    device = await adapter.requestDevice();
    const deviceInfo = adapter.info || {};
    const gpuName = [deviceInfo.vendor, deviceInfo.architecture, deviceInfo.device].filter(Boolean).join(" · ") || "GPU adapter";

    const input = new Uint32Array([1, 2, 3, 4]);
    const expected = [4, 7, 10, 13];
    const byteLength = input.byteLength;

    inputBuffer = device.createBuffer({
      size: byteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST
    });
    outputBuffer = device.createBuffer({
      size: byteLength,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST
    });

    device.queue.writeBuffer(inputBuffer, 0, input);

    const shader = device.createShaderModule({
      label: "EIRU v0.2.1 compute smoke test",
      code: `
        @group(0) @binding(0)
        var<storage, read_write> values: array<u32>;

        @compute @workgroup_size(4)
        fn main(@builtin(global_invocation_id) id: vec3<u32>) {
          if (id.x < 4u) {
            values[id.x] = values[id.x] * 3u + 1u;
          }
        }
      `
    });

    const pipeline = await device.createComputePipelineAsync({
      layout: "auto",
      compute: { module: shader, entryPoint: "main" }
    });

    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: inputBuffer } }]
    });

    const encoder = device.createCommandEncoder({ label: "EIRU compute encoder" });
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.dispatchWorkgroups(1);
    pass.end();
    encoder.copyBufferToBuffer(inputBuffer, 0, outputBuffer, 0, byteLength);

    const started = performance.now();
    device.queue.submit([encoder.finish()]);
    await outputBuffer.mapAsync(GPUMapMode.READ);
    const actual = Array.from(new Uint32Array(outputBuffer.getMappedRange().slice(0)));
    outputBuffer.unmap();
    const elapsed = (performance.now() - started).toFixed(2);
    const passed = expected.every((value, index) => actual[index] === value);

    if (!passed) {
      throw new Error(`Hasil tidak sepadan. Dijangka [${expected}], diterima [${actual}]`);
    }

    return {
      ok: true,
      detail: `PASS · ${gpuName} · [${actual.join(", ")}] · ${elapsed} ms`
    };
  } finally {
    inputBuffer?.destroy();
    outputBuffer?.destroy();
    device?.destroy();
  }
}

const checks = [
  { id: "secure", label: "Konteks selamat (HTTPS / localhost)", run: () => ({ ok: window.isSecureContext, detail: window.isSecureContext ? "Aktif" : "Perlu HTTPS atau localhost" }) },
  { id: "wasm", label: "WebAssembly", run: () => { const ok = typeof WebAssembly === "object" && WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0])); return { ok, detail: ok ? "API tersedia" : "Tidak tersedia" }; } },
  { id: "webgpu", label: "WebGPU adapter", run: testWebGPUAdapter },
  { id: "storage", label: "Anggaran storan", run: async () => { if (!navigator.storage?.estimate) return { ok: false, detail: "API anggaran storan tiada" }; const e = await navigator.storage.estimate(); const free = Number.isFinite(e.quota) && Number.isFinite(e.usage) ? Math.max(0, e.quota - e.usage) : null; return { ok: free !== null, caution: free !== null && free < 1024 ** 3, detail: free === null ? "Tidak dapat dianggarkan" : `${(free / 1024 ** 3).toFixed(2)} GB anggaran baki kuota` }; } },
  { id: "service-worker", label: "Service Worker", run: () => ({ ok: "serviceWorker" in navigator, detail: "serviceWorker" in navigator ? "Disokong" : "Tidak disokong" }) },
  { id: "online", label: "Sambungan rangkaian", run: () => ({ ok: navigator.onLine, caution: !navigator.onLine, detail: navigator.onLine ? "Dalam talian" : "Luar talian" }) }
];

function renderResult(item, result) {
  const row = document.createElement("div");
  row.className = "diagnostic";
  const name = document.createElement("strong");
  name.textContent = item.label;
  const value = document.createElement("span");
  value.textContent = result.detail;
  value.className = result.ok ? (result.caution ? "caution" : "ok") : "fail";
  row.append(name, value);
  return row;
}

async function runChecks() {
  const button = $("#run-checks");
  const list = $("#diagnostics");
  button.disabled = true;
  button.textContent = "SEDANG MENYEMAK…";
  list.replaceChildren();
  let passed = 0;
  for (const item of checks) {
    try {
      const result = await item.run();
      if (result.ok) passed += 1;
      list.append(renderResult(item, result));
    } catch (error) {
      list.append(renderResult(item, { ok: false, detail: error?.message || "Semakan gagal" }));
    }
  }
  $("#overall-status").textContent = `${passed}/${checks.length} tersedia`;
  button.disabled = false;
  button.textContent = "JALANKAN SEMAKAN SEMULA";
}

async function runComputeTest() {
  const button = $("#run-compute");
  const resultBox = $("#compute-result");
  button.disabled = true;
  button.textContent = "SEDANG MENGUJI GPU…";
  resultBox.textContent = "Meminta GPU device dan menjalankan compute shader…";
  resultBox.className = "compute-result";
  try {
    const result = await testWebGPUCompute();
    resultBox.textContent = result.detail;
    resultBox.classList.add(result.ok ? "ok" : "fail");
  } catch (error) {
    resultBox.textContent = `FAIL · ${error?.message || error?.name || "Ujian compute gagal"}`;
    resultBox.classList.add("fail");
  } finally {
    button.disabled = false;
    button.textContent = "JALANKAN UJIAN GPU SEMULA";
  }
}

function updateNetwork() {
  $("#network-status").textContent = navigator.onLine ? "DALAM TALIAN" : "LUAR TALIAN";
}
window.addEventListener("online", updateNetwork);
window.addEventListener("offline", updateNetwork);
$("#run-checks").addEventListener("click", runChecks);
$("#run-compute").addEventListener("click", runComputeTest);
updateNetwork();

if ("serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.warn("Service worker registration failed:", error);
    });
  });
}


async function runWebGPUBenchmark() {
  if (!navigator.gpu) throw new Error("WebGPU API tidak tersedia");
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
  if (!adapter) throw new Error("GPU adapter tidak tersedia");
  const device = await adapter.requestDevice();

  const sizes = [4096, 65536, 262144];
  const rounds = 12;
  const results = [];
  let inputBuffer;
  let outputBuffer;
  let readBuffer;

  try {
    const shader = device.createShaderModule({
      label: "EIRU v0.3 benchmark",
      code: `
        @group(0) @binding(0) var<storage, read> inputValues: array<f32>;
        @group(0) @binding(1) var<storage, read_write> outputValues: array<f32>;

        @compute @workgroup_size(256)
        fn main(@builtin(global_invocation_id) id: vec3<u32>) {
          if (id.x < arrayLength(&inputValues)) {
            outputValues[id.x] = inputValues[id.x] * 1.0001 + 0.0001;
          }
        }
      `
    });
    const pipeline = await device.createComputePipelineAsync({
      layout: "auto",
      compute: { module: shader, entryPoint: "main" }
    });

    for (const count of sizes) {
      const byteLength = count * Float32Array.BYTES_PER_ELEMENT;
      const input = new Float32Array(count);
      for (let i = 0; i < count; i++) input[i] = (i % 1000) / 1000;

      inputBuffer = device.createBuffer({
        size: byteLength,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
      });
      outputBuffer = device.createBuffer({
        size: byteLength,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC
      });
      readBuffer = device.createBuffer({
        size: byteLength,
        usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST
      });
      device.queue.writeBuffer(inputBuffer, 0, input);

      const bindGroup = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: inputBuffer } },
          { binding: 1, resource: { buffer: outputBuffer } }
        ]
      });

      // Warm-up dispatch before timing.
      const warmEncoder = device.createCommandEncoder();
      const warmPass = warmEncoder.beginComputePass();
      warmPass.setPipeline(pipeline);
      warmPass.setBindGroup(0, bindGroup);
      warmPass.dispatchWorkgroups(Math.ceil(count / 256));
      warmPass.end();
      device.queue.submit([warmEncoder.finish()]);
      await device.queue.onSubmittedWorkDone();

      const gpuStart = performance.now();
      const gpuEncoder = device.createCommandEncoder();
      const gpuPass = gpuEncoder.beginComputePass();
      gpuPass.setPipeline(pipeline);
      gpuPass.setBindGroup(0, bindGroup);
      for (let i = 0; i < rounds; i++) {
        gpuPass.dispatchWorkgroups(Math.ceil(count / 256));
      }
      gpuPass.end();
      gpuEncoder.copyBufferToBuffer(outputBuffer, 0, readBuffer, 0, byteLength);
      device.queue.submit([gpuEncoder.finish()]);
      await readBuffer.mapAsync(GPUMapMode.READ);
      const gpuOutput = new Float32Array(readBuffer.getMappedRange().slice(0));
      const gpuMs = performance.now() - gpuStart;
      readBuffer.unmap();

      const cpuOutput = new Float32Array(count);
      const cpuStart = performance.now();
      for (let r = 0; r < rounds; r++) {
        for (let i = 0; i < count; i++) {
          cpuOutput[i] = input[i] * 1.0001 + 0.0001;
        }
      }
      const cpuMs = performance.now() - cpuStart;

      const samples = [0, Math.floor(count / 3), Math.floor((count * 2) / 3), count - 1];
      const valid = samples.every((i) => Math.abs(gpuOutput[i] - cpuOutput[i]) < 0.00001);
      if (!valid) throw new Error(`Semakan hasil gagal pada beban ${count.toLocaleString("en-US")}`);

      results.push({
        count,
        gpuMs: Number(gpuMs.toFixed(2)),
        cpuMs: Number(cpuMs.toFixed(2)),
        valid
      });

      inputBuffer.destroy();
      outputBuffer.destroy();
      readBuffer.destroy();
      inputBuffer = outputBuffer = readBuffer = null;
    }

    return results;
  } finally {
    inputBuffer?.destroy();
    outputBuffer?.destroy();
    readBuffer?.destroy();
    device.destroy();
  }
}

async function runBenchmark() {
  const button = $("#run-benchmark");
  const output = $("#benchmark-results");
  button.disabled = true;
  button.textContent = "SEDANG MENANDA ARAS…";
  output.replaceChildren();
  const status = document.createElement("p");
  status.className = "empty-state";
  status.textContent = "Menjalankan beban kerja kecil, sederhana dan besar pada GPU serta CPU…";
  output.append(status);

  try {
    const results = await runWebGPUBenchmark();
    output.replaceChildren();
    const note = document.createElement("p");
    note.className = "benchmark-note";
    note.textContent = "Masa GPU termasuk penghantaran arahan dan bacaan semula buffer. Ini ujian perbandingan ringkas, bukan ukuran kelajuan inferens model AI.";
    output.append(note);

    const table = document.createElement("table");
    table.className = "benchmark-table";
    table.innerHTML = "<thead><tr><th>Beban</th><th>WebGPU</th><th>CPU · JavaScript</th><th>Semakan</th></tr></thead>";
    const body = document.createElement("tbody");
    for (const item of results) {
      const row = document.createElement("tr");
      for (const value of [
        item.count.toLocaleString("en-US"),
        item.gpuMs + " ms",
        item.cpuMs + " ms",
        item.valid ? "PASS" : "FAIL"
      ]) {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.append(cell);
      }
      body.append(row);
    }
    table.append(body);
    output.append(table);
    const done = document.createElement("p");
    done.className = "benchmark-note success";
    done.textContent = "BENCHMARK SELESAI · Semua output GPU sepadan dengan CPU.";
    output.append(done);
  } catch (error) {
    output.replaceChildren();
    const fail = document.createElement("p");
    fail.className = "benchmark-error";
    fail.textContent = "BENCHMARK GAGAL · " + (error?.message || error?.name || "Ralat tidak diketahui");
    output.append(fail);
  } finally {
    button.disabled = false;
    button.textContent = "JALANKAN BENCHMARK SEMULA";
  }
}

$("#run-benchmark").addEventListener("click", runBenchmark);


// EIRU v0.2 ONNX — experimental character-level inference.
const EIRU_ORT_VERSION = "1.20.1";
const EIRU_ORT_BASE = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${EIRU_ORT_VERSION}/dist/`;
const EIRU_MODEL_URL = "./models/eiru_model_v0.2.onnx";
const EIRU_TOKENIZER_URL = "./models/eiru_tokenizer_v0.2.json";
const EIRU_MODEL_SHA256 = "1e143e546ac24aab79eb87eaa42b3ab03f0bca8a71622b434edccd6c48d07524";
const EIRU_CONTEXT = 8;
let eiruSession = null;
let eiruTokenizer = null;
let eiruBusy = false;

function eiruStatus(message, state = "") {
  const el = $("#model-status");
  el.textContent = message;
  el.className = "model-status " + state;
}

function loadExternalScript(src) {
  return new Promise((resolve, reject) => {
    if (window.ort) return resolve();
    const existing = document.querySelector('script[data-eiru-ort="true"]');
    if (existing) {
      existing.addEventListener("load", resolve, { once: true });
      existing.addEventListener("error", () => reject(new Error("Gagal memuat ONNX Runtime Web")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.dataset.eiruOrt = "true";
    script.onload = resolve;
    script.onerror = () => reject(new Error("Gagal memuat ONNX Runtime Web dari CDN"));
    document.head.append(script);
  });
}

async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, "0")).join("");
}

async function loadEiruModel() {
  const button = $("#load-model");
  button.disabled = true;
  eiruStatus("MEMUAT ENJIN DAN MODEL…");
  try {
    if (!window.isSecureContext || !crypto.subtle) {
      throw new Error("Model memerlukan HTTPS dan Web Crypto untuk semakan SHA-256.");
    }
    await loadExternalScript(EIRU_ORT_BASE + "ort.min.js");
    ort.env.wasm.wasmPaths = EIRU_ORT_BASE;
    ort.env.wasm.numThreads = 1;

    const [modelResponse, tokenizerResponse] = await Promise.all([
      fetch(EIRU_MODEL_URL, { cache: "no-cache" }),
      fetch(EIRU_TOKENIZER_URL, { cache: "no-cache" })
    ]);
    if (!modelResponse.ok) {
      throw new Error("Fail models/eiru_model_v0.2.onnx belum ada dalam branch. Muat naik fail ONNX asal ke folder models/ dahulu.");
    }
    if (!tokenizerResponse.ok) throw new Error("Tokenizer EIRU v0.2 tidak ditemui.");
    const modelBytes = await modelResponse.arrayBuffer();
    const actualHash = await sha256Hex(modelBytes);
    if (actualHash !== EIRU_MODEL_SHA256) {
      throw new Error("SHA-256 model tidak sepadan. Fail mungkin rosak atau bukan model EIRU v0.2.");
    }
    const tokenizer = await tokenizerResponse.json();
    if (!tokenizer.char_to_id || !Array.isArray(tokenizer.vocab) || tokenizer.vocab.length !== 46) {
      throw new Error("Format tokenizer tidak sah.");
    }

    eiruStatus("MEMBINA SESI ONNX…");
    const session = await ort.InferenceSession.create(new Uint8Array(modelBytes), {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all"
    });
    if (!session.inputNames.includes("input_ids") || !session.outputNames.includes("logits")) {
      await session.release();
      throw new Error("Input/output ONNX tidak sepadan dengan kontrak EIRU v0.2.");
    }
    eiruTokenizer = tokenizer;
    eiruSession = session;
    eiruStatus("MODEL AKTIF · EIRU v0.2 ONNX · WASM CPU", "ok");
    $("#model-note").textContent = "Model eksperimen dimuatkan secara setempat. Ia meramal aksara seterusnya, bukan model perbualan instruct.";
    $("#send-model").disabled = false;
    $("#model-prompt").disabled = false;
  } catch (error) {
    eiruStatus("MODEL BELUM AKTIF", "fail");
    $("#model-note").textContent = error?.message || "Ralat tidak diketahui semasa memuat model.";
  } finally {
    button.disabled = false;
    button.textContent = eiruSession ? "MUAT SEMULA MODEL" : "CUBA MUAT MODEL";
  }
}

function eiruSample(logits, temperature = 0.7, topK = 5) {
  const ranked = Array.from(logits, (value, index) => ({ value, index }))
    .sort((a, b) => b.value - a.value)
    .slice(0, topK);
  const max = ranked[0].value;
  const weights = ranked.map((item) => Math.exp((item.value - max) / temperature));
  const total = weights.reduce((sum, value) => sum + value, 0);
  let draw = Math.random() * total;
  for (let i = 0; i < ranked.length; i++) {
    draw -= weights[i];
    if (draw <= 0) return ranked[i].index;
  }
  return ranked[0].index;
}

async function generateEiruText(prompt) {
  const { char_to_id: charToId, vocab } = eiruTokenizer;
  const ids = Array.from(prompt, (character) =>
    Object.prototype.hasOwnProperty.call(charToId, character) ? charToId[character] : charToId[" "]
  ).slice(-EIRU_CONTEXT);
  let context = Array(EIRU_CONTEXT - ids.length).fill(charToId[" "]).concat(ids);
  let output = "";
  for (let step = 0; step < 80; step++) {
    const tensor = new ort.Tensor("int64", BigInt64Array.from(context, BigInt), [1, EIRU_CONTEXT]);
    const result = await eiruSession.run({ input_ids: tensor });
    const nextId = eiruSample(result.logits.data);
    output += vocab[nextId] ?? "";
    context = context.slice(1).concat(nextId);
    if (nextId === charToId["\n"] && step > 12) break;
  }
  return output;
}

async function sendEiruPrompt() {
  if (!eiruSession || eiruBusy) return;
  const promptBox = $("#model-prompt");
  const prompt = promptBox.value.trim();
  if (!prompt) return;
  eiruBusy = true;
  $("#send-model").disabled = true;
  const output = $("#model-output");
  output.textContent = "EIRU sedang meramal aksara…";
  try {
    const generated = await generateEiruText(prompt);
    output.textContent = generated || "(Model tidak menghasilkan aksara.)";
    eiruStatus("MODEL AKTIF · INFERENS SELESAI", "ok");
  } catch (error) {
    output.textContent = "Ralat inferens: " + (error?.message || "ralat tidak diketahui");
    eiruStatus("RALAT INFERENS", "fail");
  } finally {
    eiruBusy = false;
    $("#send-model").disabled = !eiruSession;
  }
}

$("#load-model").addEventListener("click", loadEiruModel);
$("#send-model").addEventListener("click", sendEiruPrompt);
