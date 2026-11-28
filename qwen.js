const $ = (selector) => document.querySelector(selector);
const MODEL_ID = "onnx-community/Qwen2.5-0.5B-Instruct";
const MAX_HISTORY_MESSAGES = 8;

let pipeline = null;
let env = null;
let generator = null;
let activeProvider = null;
let busy = false;
const conversation = [];

const TRANSFORMERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2";

async function ensureServiceWorkerControl() {
  if (!("serviceWorker" in navigator) || !window.isSecureContext) return false;
  try {
    await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, reject) => setTimeout(() => reject(new Error("Service Worker belum siap.")), 12000))
    ]);
    if (!navigator.serviceWorker.controller) {
      await Promise.race([
        new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true })),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Halaman belum dikawal Service Worker. Muat semula aplikasi dan cuba lagi.")), 12000))
      ]);
    }
    return Boolean(navigator.serviceWorker.controller);
  } catch (error) {
    throw new Error("Tidak dapat mengaktifkan cache runtime offline: " + (error?.message || "Service Worker tidak tersedia."));
  }
}

async function loadRuntime() {
  if (pipeline && env) return;
  const controlled = await ensureServiceWorkerControl();
  if (!controlled) throw new Error("Service Worker tidak mengawal halaman. Muat semula EIRU sebelum memuatkan Qwen.");
  ({ pipeline, env } = await import(TRANSFORMERS_URL));
  env.useBrowserCache = true;
  env.useWasmCache = true;
  env.cacheKey = "eiru-qwen-transformers-cache-v050";
}

function setStatus(message, state = "") {
  const el = $("#model-status");
  el.textContent = message;
  el.className = "model-status " + state;
}

function setProgress(message) {
  $("#model-progress").textContent = message;
}

function appendMessage(role, content) {
  const log = $("#model-output");
  const empty = log.querySelector(".empty-state");
  if (empty) empty.remove();

  const item = document.createElement("div");
  item.className = "chat-message " + role;
  const label = document.createElement("span");
  label.className = "chat-role";
  label.textContent = role === "user" ? "ANDA" : "QWEN";
  const body = document.createElement("span");
  body.textContent = content;
  item.append(label, body);
  log.append(item);
  log.scrollTop = log.scrollHeight;
}

function progressText(event) {
  if (event.status === "progress") {
    const percent = Number.isFinite(event.progress) ? ` · ${Math.round(event.progress)}%` : "";
    setProgress(`Memuat ${event.file || "aset model"}${percent}`);
  } else if (event.status === "initiate") {
    setProgress(`Memulakan muat turun: ${event.file || "aset model"}`);
  } else if (event.status === "done") {
    setProgress(`Selesai: ${event.file || "aset model"}`);
  } else if (event.status === "ready") {
    setProgress("Aset model dan runtime sedia.");
  }
}

async function createPipeline(device, dtype) {
  return pipeline("text-generation", MODEL_ID, {
    device,
    dtype,
    progress_callback: progressText
  });
}

function formatMiB(bytes) {
  return Number.isFinite(bytes) ? (bytes / (1024 * 1024)).toFixed(0) + " MB" : "tidak diketahui";
}

async function reportStorage() {
  if (!navigator.storage?.estimate) return "API kuota storan tidak tersedia.";
  const estimate = await navigator.storage.estimate();
  const available = Number.isFinite(estimate.quota) && Number.isFinite(estimate.usage)
    ? Math.max(0, estimate.quota - estimate.usage)
    : NaN;
  let persistent = "status storan kekal tidak diketahui";
  if (navigator.storage.persisted) {
    try {
      persistent = await navigator.storage.persisted()
        ? "storan kekal diberikan"
        : "storan kekal belum diberikan";
    } catch (_) {}
  }
  return `Anggaran baki kuota origin: ${formatMiB(available)} · ${persistent}. Ini anggaran pelayar, bukan ruang cakera bebas sebenar.`;
}

async function loadQwen() {
  const button = $("#load-model");
  if (generator || busy) return;
  busy = true;
  button.disabled = true;
  setStatus("SEDANG MEMUAT QWEN…");
  setProgress(navigator.onLine
    ? "Menyediakan runtime dan memuat aset model. Muat turun pertama mungkin besar."
    : "Luar talian: cuba gunakan aset model yang sudah dicache pada peranti.");

  try {
    if (!window.isSecureContext) {
      throw new Error("EIRU perlu dibuka melalui HTTPS atau localhost.");
    }
    setProgress("Menunggu Service Worker mengawal halaman supaya modul runtime boleh dicache.");
    await loadRuntime();
    if (navigator.storage?.persist) {
      try { await navigator.storage.persist(); } catch (_) {}
    }
    try {
      setProgress(await reportStorage());
    } catch (_) {
      setProgress("Tidak dapat membaca anggaran kuota storan. Teruskan dengan pemuatan model.");
    }

    if (navigator.gpu) {
      try {
        setStatus("MENCUBA WEBGPU · Q4F16");
        generator = await createPipeline("webgpu", "q4f16");
        activeProvider = "WebGPU · Q4F16";
      } catch (gpuError) {
        console.warn("Qwen WebGPU initialization failed; trying WASM.", gpuError);
        generator = null;
        setStatus("WEBGPU TIDAK SERASI · CUBA WASM Q8");
        setProgress("Laluan WebGPU gagal. Mencuba provider WASM CPU.");
      }
    }

    if (!generator) {
      generator = await createPipeline("wasm", "q8");
      activeProvider = "WASM CPU · Q8";
    }

    setStatus("QWEN AKTIF · " + activeProvider, "ok");
    const storageReport = await reportStorage().catch(() => "Status storan tidak dapat dibaca.");
    setProgress("Model berjaya dimuatkan. " + storageReport);
    $("#model-note").textContent = "Sesi Qwen aktif. Uji perbualan, kemudian uji semula dalam mod kapal terbang untuk mengesahkan cache offline pada peranti.";
    $("#model-prompt").disabled = false;
    $("#send-model").disabled = false;
    $("#model-prompt").focus();
  } catch (error) {
    generator = null;
    activeProvider = null;
    setStatus("GAGAL MEMUAT QWEN", "fail");
    setProgress(error?.message || "Ralat tidak diketahui semasa memuat model.");
    $("#model-note").textContent = "Semak sambungan internet, ruang storan, sokongan WebGPU/WASM dan mesej ralat. Muat turun offline hanya boleh berjaya jika semua aset sudah dicache.";
  } finally {
    busy = false;
    button.disabled = Boolean(generator);
    button.textContent = generator ? "QWEN SUDAH DIMUATKAN" : "CUBA MUAT QWEN SEMULA";
  }
}

async function generate(messages) {
  return generator(messages, {
    max_new_tokens: 160,
    do_sample: true,
    temperature: 0.7,
    top_p: 0.9,
    repetition_penalty: 1.08
  });
}

function renderRawDiagnostics(result, error = null) {
  const meta = $("#raw-meta");
  const output = $("#raw-output");
  if (!meta || !output) return;

  const generated = result?.[0]?.generated_text;
  const shape = Array.isArray(result) ? "array" : (result === null ? "null" : typeof result);
  const keys = result && typeof result === "object" && !Array.isArray(result)
    ? Object.keys(result).join(", ") || "(tiada)"
    : "(bukan objek)";
  const generatedType = Array.isArray(generated) ? "array" : typeof generated;
  const generatedLast = Array.isArray(generated) ? generated[generated.length - 1] : generated;
  const lastType = generatedLast === null ? "null" : typeof generatedLast;
  meta.textContent = [
    "Masa: " + new Date().toLocaleString(),
    "Bentuk hasil: " + shape,
    "Kunci objek: " + keys,
    "generated_text: " + generatedType,
    "Item terakhir generated_text: " + lastType,
    error ? "Ralat: " + (error.message || String(error)) : "Status: inferens selesai"
  ].join(" · ");

  let serialized;
  try {
    serialized = JSON.stringify({ result, error: error ? {
      name: error.name || "Error",
      message: error.message || String(error),
      stack: error.stack || null
    } : null }, (key, value) => {
      if (typeof value === "bigint") return value.toString() + "n";
      if (ArrayBuffer.isView(value)) return Array.from(value).slice(0, 256);
      return value;
    }, 2);
  } catch (serializationError) {
    serialized = "Output tidak dapat diserialkan: " + (serializationError.message || String(serializationError));
  }
  const limit = 16000;
  output.textContent = serialized.length > limit
    ? serialized.slice(0, limit) + "\\n… [dipendekkan; " + serialized.length + " aksara keseluruhan]"
    : serialized;
}

async function generateWithFallback(messages) {
  try {
    return await generate(messages);
  } catch (webgpuError) {
    if (activeProvider !== "WebGPU · Q4F16") throw webgpuError;

    setStatus("WEBGPU GAGAL SEMASA INFERENS · BERALIH KE WASM");
    setProgress("Mencuba semula mesej yang sama menggunakan WASM CPU Q8.");
    try {
      await generator?.dispose?.();
    } catch (_) {}
    generator = null;
    activeProvider = null;

    try {
      generator = await createPipeline("wasm", "q8");
      activeProvider = "WASM CPU · Q8";
      return await generate(messages);
    } catch (wasmError) {
      generator = null;
      activeProvider = null;
      throw new Error(
        "WebGPU gagal: " + (webgpuError?.message || "ralat tidak diketahui") +
        " | WASM Q8 juga gagal: " + (wasmError?.message || "ralat tidak diketahui")
      );
    }
  }
}

async function sendMessage() {
  if (!generator || busy) return;
  const input = $("#model-prompt");
  const prompt = input.value.trim();
  if (!prompt) return;

  busy = true;
  $("#send-model").disabled = true;
  input.disabled = true;
  appendMessage("user", prompt);
  conversation.push({ role: "user", content: prompt });
  input.value = "";

  try {
    setStatus("QWEN SEDANG MENJANA…");
    const messages = conversation.slice(-MAX_HISTORY_MESSAGES);
    const result = await generateWithFallback(messages);
    renderRawDiagnostics(result);
    const generated = result?.[0]?.generated_text;
    let answer = "";
    if (Array.isArray(generated)) {
      const last = generated[generated.length - 1];
      answer = typeof last === "string" ? last : (last?.content || "");
    } else if (typeof generated === "string") {
      answer = generated;
    }
    answer = answer.trim();
    if (!answer) answer = "Model tidak memulangkan teks. Cuba mesej yang lebih ringkas.";
    appendMessage("assistant", answer);
    conversation.push({ role: "assistant", content: answer });
    setStatus("QWEN AKTIF · " + activeProvider, "ok");
    setProgress("Inferens selesai.");
  } catch (error) {
    renderRawDiagnostics(null, error);
    setStatus("RALAT INFERENS", "fail");
    setProgress(error?.message || "Ralat tidak diketahui semasa inferens.");
    appendMessage("assistant", "Ralat inferens: " + (error?.message || "ralat tidak diketahui"));
  } finally {
    busy = false;
    input.disabled = false;
    $("#send-model").disabled = !generator;
    input.focus();
  }
}

$("#load-model").addEventListener("click", loadQwen);
$("#send-model").addEventListener("click", sendMessage);
$("#model-prompt").addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});
