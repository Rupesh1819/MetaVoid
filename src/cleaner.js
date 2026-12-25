import { cleanVideo } from './video.js';

const textDecoder = new TextDecoder('latin1');

function bytesOf(input) {
  return input instanceof Uint8Array ? input : new Uint8Array(input);
}

function concat(parts) {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) { output.set(part, offset); offset += part.length; }
  return output;
}

function ascii(bytes, start, end) { return textDecoder.decode(bytes.subarray(start, end)); }
function uint32(bytes, offset) { return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0; }

export function inspectAndClean(input, kind) {
  const bytes = bytesOf(input);
  if (kind === 'jpeg') return cleanJpeg(bytes);
  if (kind === 'png') return cleanPng(bytes);
  if (kind === 'mp4' || kind === 'mov') return cleanVideo(bytes, kind);
  throw new Error('Choose a JPEG, PNG, MP4, or MOV file.');
}

function cleanJpeg(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('This file is not a valid JPEG image.');
  const parts = [bytes.subarray(0, 2)];
  const removed = [];
  let offset = 2;
  let inScan = false;
  let foundEnd = false;
  while (offset < bytes.length) {
    if (inScan) {
      const scanStart = offset;
      let foundMarker = false;
      while (offset < bytes.length) {
        if (bytes[offset] !== 0xff) { offset++; continue; }
        const markerStart = offset;
        offset++;
        while (offset < bytes.length && bytes[offset] === 0xff) offset++;
        if (offset >= bytes.length) throw new Error('The JPEG scan ends inside a marker.');
        const marker = bytes[offset];
        if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) { offset++; continue; }
        parts.push(bytes.subarray(scanStart, markerStart));
        offset = markerStart;
        inScan = false;
        foundMarker = true;
        break;
      }
      if (!foundMarker) throw new Error('The JPEG image data is incomplete.');
      continue;
    }
    if (bytes[offset] !== 0xff) throw new Error('The JPEG marker stream is invalid.');
    const markerStart = offset;
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.length) throw new Error('The JPEG file ends inside a marker.');
    const marker = bytes[offset++];
    if (marker === 0xd9) { parts.push(bytes.subarray(markerStart, offset)); foundEnd = true; break; }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { parts.push(bytes.subarray(markerStart, offset)); continue; }
    if (offset + 2 > bytes.length) throw new Error('The JPEG file ends inside a segment length.');
    const length = (bytes[offset] << 8) | bytes[offset + 1];
    if (length < 2 || offset + length > bytes.length) throw new Error('The JPEG contains an invalid segment length.');
    const end = offset + length;
    const segment = bytes.subarray(markerStart, end);
    const payload = ascii(bytes, offset + 2, end);
    const isXmp = marker === 0xe1 && (payload.startsWith('http://ns.adobe.com/xap/1.0/') || payload.startsWith('http://ns.adobe.com/xmp/extension/'));
    const isExif = marker === 0xe1 && payload.startsWith('Exif\0\0');
    const isIptc = marker === 0xed;
    const isJumbf = marker === 0xeb;
    const isComment = marker === 0xfe;
    if (isExif || isXmp || isIptc || isJumbf || isComment) {
      removed.push(isExif ? 'EXIF' : isXmp ? 'XMP' : isIptc ? 'IPTC' : isJumbf ? 'JUMBF / provenance segment' : 'JPEG comment');
    } else parts.push(segment);
    offset = end;
    if (marker === 0xda) inScan = true;
  }
  if (!foundEnd) throw new Error('The JPEG image data is incomplete.');
  return { data: concat(parts), removed: [...new Set(removed)], format: 'JPEG' };
}

function cleanPng(bytes) {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 20 || !signature.every((value, index) => bytes[index] === value)) throw new Error('This file is not a valid PNG image.');
  const parts = [bytes.subarray(0, 8)];
  const removed = [];
  let offset = 8;
  let seenEnd = false;
  while (offset + 12 <= bytes.length) {
    const length = uint32(bytes, offset);
    const end = offset + 12 + length;
    if (end > bytes.length) throw new Error('The PNG contains a chunk with an invalid length.');
    const type = ascii(bytes, offset + 4, offset + 8);
    const metadataTypes = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME', 'caBX']);
    if (metadataTypes.has(type)) removed.push(type === 'eXIf' ? 'EXIF' : type === 'tIME' ? 'Timestamp' : type === 'caBX' ? 'C2PA provenance' : `${type} text metadata`);
    else parts.push(bytes.subarray(offset, end));
    offset = end;
    if (type === 'IEND') { seenEnd = true; break; }
  }
  if (!seenEnd) throw new Error('The PNG image data is incomplete.');
  return { data: concat(parts), removed: [...new Set(removed)], format: 'PNG' };
}

export function detectFormat(file) {
  const name = file.name.toLowerCase();
  if (/\.jpe?g$/.test(name)) return 'jpeg';
  for (const format of ['png', 'mp4', 'mov']) {
    if (name.endsWith('.' + format)) return format;
  }
  return {
    'image/jpeg': 'jpeg',
    'image/png': 'png',
    'video/mp4': 'mp4',
    'video/quicktime': 'mov',
  }[file.type] ?? null;
}
