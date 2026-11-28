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
