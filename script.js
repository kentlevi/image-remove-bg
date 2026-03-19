const inputEl = document.querySelector("#image-input");
const clearButtonEl = document.querySelector("#clear-button");
const downloadButtonEl = document.querySelector("#download-button");
const originalPreviewEl = document.querySelector("#original-preview");
const resultPreviewEl = document.querySelector("#result-preview");
const originalFrameEl = document.querySelector("#original-frame");
const dropzoneEl = originalFrameEl;
const resultFrameEl = document.querySelector("#result-frame");
const statusBoxEl = document.querySelector("#status-box");
const inputMetaEl = document.querySelector("#input-meta");
const outputMetaEl = document.querySelector("#output-meta");
const processingStateEl = document.querySelector("#processing-state");
const featherToggleEl = document.querySelector("#feather-toggle");
const alphaToggleEl = document.querySelector("#alpha-toggle");

let sourceFile = null;
let sourceUrl = "";
let resultBlob = null;
let resultUrl = "";
let runToken = 0;

function setStatus(message, state = "idle") {
  statusBoxEl.textContent = message;
  statusBoxEl.dataset.state = state;
  statusBoxEl.hidden = !message;

  if (message) {
    resultFrameEl.classList.add("tooltip-visible");
    return;
  }

  resultFrameEl.classList.remove("tooltip-visible");
}

function formatBytes(size) {
  if (!Number.isFinite(size) || size <= 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB"];
  let value = size;
  let index = 0;

  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }

  return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

function revokeUrl(url) {
  if (url) {
    URL.revokeObjectURL(url);
  }
}

function resetResult() {
  revokeUrl(resultUrl);
resultBlob = null;
  resultUrl = "";
  resultPreviewEl.hidden = true;
  resultPreviewEl.removeAttribute("src");
  resultFrameEl.classList.remove("has-image");
  resultFrameEl.classList.remove("tooltip-visible");
  outputMetaEl.textContent = "Waiting for result";
  downloadButtonEl.disabled = true;
}

function resetAll() {
  runToken += 1;
  sourceFile = null;
  revokeUrl(sourceUrl);
  sourceUrl = "";
  inputEl.value = "";
  originalPreviewEl.hidden = true;
  originalPreviewEl.removeAttribute("src");
  originalFrameEl.classList.remove("has-image");
  processingStateEl.hidden = true;
  inputMetaEl.textContent = "No file selected";
  setStatus("", "idle");
  resetResult();
}

function updateSourcePreview(file) {
  revokeUrl(sourceUrl);
  sourceUrl = URL.createObjectURL(file);
  originalPreviewEl.src = sourceUrl;
  originalPreviewEl.hidden = false;
  originalFrameEl.classList.add("has-image");
  inputMetaEl.textContent = `${file.name} - ${formatBytes(file.size)}`;
}

async function loadRemover() {
  const module = await import("https://esm.sh/@imgly/background-removal?bundle");
  return module.removeBackground;
}

async function processFile(file) {
  const currentToken = ++runToken;
  sourceFile = file;
  updateSourcePreview(file);
  resetResult();
  processingStateEl.hidden = false;
  setStatus("Removing background. This can take a few seconds on the first run.", "loading");

  try {
    const removeBackground = await loadRemover();
    const blob = await removeBackground(file, {
      model: "isnet",
      output: {
        format: "image/png",
        quality: 1
      },
      progress: () => {},
      device: "gpu",
      alphaMatting: alphaToggleEl.checked
    });

    if (currentToken !== runToken) {
      return;
    }

    resultBlob = blob;
    resultUrl = URL.createObjectURL(blob);
    resultPreviewEl.src = resultUrl;
    resultPreviewEl.hidden = false;
    resultFrameEl.classList.add("has-image");
    outputMetaEl.textContent = `${formatBytes(blob.size)} PNG`;
    downloadButtonEl.disabled = false;
    setStatus(
      featherToggleEl.checked
        ? "Background removed successfully with softened edge settings."
        : "Background removed successfully.",
      "success"
    );
  } catch (error) {
    if (currentToken !== runToken) {
      return;
    }

    resetResult();
    setStatus(
      "Background removal failed. Try another image or retry after the model finishes loading.",
      "error"
    );
    outputMetaEl.textContent = "Processing failed";
    console.error(error);
  } finally {
    if (currentToken === runToken) {
      processingStateEl.hidden = true;
    }
  }
}

function handleFile(file) {
  if (!file || !file.type.startsWith("image/")) {
    setStatus("Only image files are supported.", "error");
    return;
  }

  processFile(file);
}

dropzoneEl.addEventListener("click", () => inputEl.click());

dropzoneEl.addEventListener("dragover", (event) => {
  event.preventDefault();
  dropzoneEl.classList.add("is-dragging");
});

dropzoneEl.addEventListener("dragleave", () => {
  dropzoneEl.classList.remove("is-dragging");
});

dropzoneEl.addEventListener("drop", (event) => {
  event.preventDefault();
  dropzoneEl.classList.remove("is-dragging");
  handleFile(event.dataTransfer.files[0]);
});

inputEl.addEventListener("change", (event) => {
  handleFile(event.target.files[0]);
});

clearButtonEl.addEventListener("click", resetAll);

downloadButtonEl.addEventListener("click", () => {
  if (!resultBlob || !sourceFile) {
    return;
  }

  const anchorEl = document.createElement("a");
  const safeBaseName = sourceFile.name.replace(/\.[^.]+$/, "");
  anchorEl.href = resultUrl;
  anchorEl.download = `${safeBaseName}-no-bg.png`;
  anchorEl.click();
});

featherToggleEl.addEventListener("change", () => {
  if (sourceFile) {
    processFile(sourceFile);
  }
});

alphaToggleEl.addEventListener("change", () => {
  if (sourceFile) {
    processFile(sourceFile);
  }
});

resultFrameEl.addEventListener("mouseleave", () => {
  resultFrameEl.classList.remove("tooltip-visible");
});

window.addEventListener("beforeunload", () => {
  revokeUrl(sourceUrl);
  revokeUrl(resultUrl);
});
