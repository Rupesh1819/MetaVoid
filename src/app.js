import { detectFormat, inspectAndClean } from './cleaner.js';

const input = document.querySelector('#file-input');
const zone = document.querySelector('#drop-zone');
const browse = document.querySelector('#browse-button');
const results = document.querySelector('#results');
const toast = document.querySelector('#toast');

browse.addEventListener('click', (event) => { event.stopPropagation(); input.click(); });
zone.addEventListener('click', () => input.click());
zone.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); input.click(); } });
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
  results.replaceChildren();
  for (const file of files) {
    const format = detectFormat(file);
    if (!format) { addError(file.name, 'Choose a JPEG or PNG file.'); continue; }
    if (file.size > 25 * 1024 * 1024) { addError(file.name, 'Files must be 25 MB or smaller.'); continue; }
    try {
      const cleaned = inspectAndClean(await file.arrayBuffer(), format);
      addResult(file, cleaned);
    } catch (error) { addError(file.name, error instanceof Error ? error.message : 'Could not read this file.'); }
  }
  if (results.children.length) results.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function addResult(file, cleaned) {
  const row = document.createElement('article');
  row.className = 'result-row';
  const icon = document.createElement('div'); icon.className = 'result-file-icon'; icon.textContent = cleaned.format === 'PNG' ? 'PNG' : 'JPG';
  const info = document.createElement('div'); info.className = 'result-info';
  const name = document.createElement('strong'); name.textContent = file.name;
  const summary = document.createElement('span'); summary.textContent = cleaned.removed.length ? `Removed: ${cleaned.removed.join(', ')}` : 'No supported metadata found';
  const size = document.createElement('small'); size.textContent = `${formatBytes(file.size)} · local processing`;
  info.append(name, summary, size);
  const save = document.createElement('button'); save.className = 'download-button'; save.type = 'button'; save.textContent = 'Download copy ↓';
  save.addEventListener('click', () => download(file, cleaned.data));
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

function download(file, data) {
  const blob = new Blob([data], { type: file.type || (file.name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg') });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = `${file.name.replace(/\.(jpe?g|png)$/i, '')}-clean.${file.name.match(/\.(jpe?g|png)$/i)?.[1] || 'jpg'}`;
  document.body.append(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Your cleaned copy is ready.');
}

function formatBytes(bytes) { return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`; }
