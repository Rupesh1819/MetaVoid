import { detectFormat, inspectAndClean } from './cleaner.js';

const input = document.querySelector('#file-input');
const zone = document.querySelector('#drop-zone');
const browse = document.querySelector('#browse-button');
const results = document.querySelector('#results');
const toast = document.querySelector('#toast');
const maxFileSize = 100 * 1024 * 1024;
const maxBatchSize = 200 * 1024 * 1024;
const downloadTypes = {
  JPEG: ['jpg', 'image/jpeg'],
  PNG: ['png', 'image/png'],
  MP4: ['mp4', 'video/mp4'],
  MOV: ['mov', 'video/quicktime'],
};
let currentBatch = 0;

browse.addEventListener('click', (event) => { event.stopPropagation(); input.click(); });
zone.addEventListener('click', () => input.click());
zone.addEventListener('keydown', (event) => {
  if (event.target === zone && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    input.click();
  }
});
input.addEventListener('change', () => { void processFiles([...input.files]); input.value = ''; });
for (const eventName of ['dragenter', 'dragover']) zone.addEventListener(eventName, (event) => { event.preventDefault(); zone.classList.add('is-dragging'); });
for (const eventName of ['dragleave', 'drop']) zone.addEventListener(eventName, (event) => { event.preventDefault(); zone.classList.remove('is-dragging'); });
zone.addEventListener('drop', (event) => { void processFiles([...event.dataTransfer.files]); });

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  window.setTimeout(() => toast.classList.remove('show'), 3200);
}

async function processFiles(files) {
  if (!files.length) return;
  const batch = ++currentBatch;
  results.replaceChildren();
  let batchSize = 0;
  for (const file of files) {
    const format = detectFormat(file);
    if (!format) { addError(file.name, 'Choose a JPEG, PNG, MP4, or MOV file.'); continue; }
    if (file.size > maxFileSize) { addError(file.name, 'Files must be 100 MB or smaller.'); continue; }
    if (batchSize + file.size > maxBatchSize) {
      addError(file.name, 'This batch exceeds 200 MB. Choose a smaller batch.');
      continue;
    }
    batchSize += file.size;
    try {
      const buffer = await file.arrayBuffer();
      if (batch !== currentBatch) return;
      const cleaned = inspectAndClean(buffer, format);
      addResult(file, cleaned);
    } catch (error) {
      if (batch !== currentBatch) return;
      addError(file.name, error instanceof Error ? error.message : 'Could not read this file.');
    }
  }
  if (results.children.length) results.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function addResult(file, cleaned) {
  const row = document.createElement('article');
  row.className = 'result-row';
  const icon = document.createElement('div'); icon.className = 'result-file-icon'; icon.textContent = cleaned.format === 'JPEG' ? 'JPG' : cleaned.format;
  const info = document.createElement('div'); info.className = 'result-info';
  const name = document.createElement('strong'); name.textContent = file.name;
  const summary = document.createElement('span');
  summary.textContent = cleaned.removed.length
    ? `Removed: ${cleaned.removed.join(', ')}`
    : 'Nothing removed. This file may still have metadata MetaVoid does not check.';
  const size = document.createElement('small'); size.textContent = `${formatBytes(file.size)} · local processing`;
  info.append(name, summary, size);
  const save = document.createElement('button'); save.className = 'download-button'; save.type = 'button';
  save.textContent = cleaned.removed.length ? 'Download copy ↓' : 'Download unchanged ↓';
  save.addEventListener('click', () => download(file, cleaned));
  row.append(icon, info, save);
  results.append(row);
}

function addError(filename, message) {
  const row = document.createElement('article'); row.className = 'result-row result-error';
  const icon = document.createElement('div'); icon.className = 'result-file-icon error-icon'; icon.textContent = '!';
  const info = document.createElement('div'); info.className = 'result-info';
  const name = document.createElement('strong'); name.textContent = filename;
  const summary = document.createElement('span'); summary.textContent = message;
  info.append(name, summary); row.append(icon, info); results.append(row);
}

function download(file, cleaned) {
  const [extension, type] = downloadTypes[cleaned.format];
  const name = file.name.replace(/\.(jpe?g|png|mp4|mov)$/i, '');
  const suffix = cleaned.removed.length ? 'clean' : 'copy';
  const blob = new Blob([cleaned.data], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = `${name}-${suffix}.${extension}`;
  document.body.append(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(cleaned.removed.length ? 'Your cleaned copy is ready.' : 'Your unchanged copy is ready.');
}

function formatBytes(bytes) { return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`; }
