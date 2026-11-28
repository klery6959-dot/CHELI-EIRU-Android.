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
    } catch {
      list.append(renderResult(item, { ok: false, detail: "Semakan gagal" }));
    }
  }
  $("#overall-status").textContent = `${passed}/${checks.length} tersedia`;
  button.disabled = false;
  button.textContent = "JALANKAN SEMAKAN SEMULA";
}

function updateNetwork() {
  $("#network-status").textContent = navigator.onLine ? "DALAM TALIAN" : "LUAR TALIAN";
}
window.addEventListener("online", updateNetwork);
window.addEventListener("offline", updateNetwork);
$("#run-checks").addEventListener("click", runChecks);
updateNetwork();

if ("serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.warn("Service worker registration failed:", error);
    });
  });
}
