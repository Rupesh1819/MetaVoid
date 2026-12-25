import test from 'node:test';
import assert from 'node:assert/strict';
import { detectFormat, inspectAndClean } from './cleaner.js';

const bytes = (...values) => Uint8Array.from(values);
const ascii = (value) => new TextEncoder().encode(value);
function pngChunk(type, payload = []) {
  const data = payload instanceof Uint8Array ? payload : bytes(...payload);
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(ascii(type), 4); chunk.set(data, 8); // CRC bytes are fixture-only; parser preserves them.
  return chunk;
}
function jpegSegment(marker, payload) {
  const out = new Uint8Array(4 + payload.length);
  out.set([0xff, marker, ((payload.length + 2) >> 8) & 255, (payload.length + 2) & 255]);
  out.set(payload, 4); return out;
}
function join(...chunks) { const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0)); let at = 0; for (const c of chunks) { all.set(c, at); at += c.length; } return all; }

test('JPEG removes EXIF, XMP, IPTC and comments while preserving image scan bytes', () => {
  const firstScan = join(jpegSegment(0xda, bytes()), bytes(0x11, 0xff, 0x00, 0x22, 0xff, 0xd2, 0x33));
  const secondScan = join(jpegSegment(0xda, bytes()), bytes(0x44, 0x55), bytes(0xff, 0xd9));
  const source = join(bytes(0xff, 0xd8), jpegSegment(0xe1, ascii('Exif\0\0secret')), jpegSegment(0xe0, ascii('JFIF')), firstScan, jpegSegment(0xe1, ascii('http://ns.adobe.com/xap/1.0/\0x')), jpegSegment(0xed, ascii('iptc')), jpegSegment(0xfe, ascii('private')), secondScan);
  const result = inspectAndClean(source, 'jpeg');
  assert.deepEqual([...result.data], [...join(bytes(0xff, 0xd8), jpegSegment(0xe0, ascii('JFIF')), firstScan, secondScan)]);
  assert.deepEqual(result.removed.sort(), ['EXIF', 'IPTC', 'JPEG comment', 'XMP'].sort());
});

test('PNG removes selected metadata chunks while preserving image and color chunks', () => {
  const signature = bytes(137, 80, 78, 71, 13, 10, 26, 10);
  const ihdr = pngChunk('IHDR', bytes(0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0));
  const data = pngChunk('IDAT', bytes(1, 2, 3, 4));
  const text = pngChunk('tEXt', ascii('Author\0Example'));
  const exif = pngChunk('eXIf', bytes(1, 2, 3));
  const profile = pngChunk('iCCP', bytes(8, 7));
  const provenance = pngChunk('caBX', bytes(5, 6));
  const end = pngChunk('IEND');
  const result = inspectAndClean(join(signature, ihdr, text, exif, profile, provenance, data, end), 'png');
  assert.deepEqual([...result.data], [...join(signature, ihdr, profile, data, end)]);
  assert.deepEqual(result.removed.sort(), ['C2PA provenance', 'EXIF', 'tEXt text metadata'].sort());
});

test('rejects malformed files and unsupported formats', () => {
  assert.throws(() => inspectAndClean(bytes(1, 2, 3), 'jpeg'), /valid JPEG/);
  assert.throws(() => inspectAndClean(bytes(1, 2, 3), 'png'), /valid PNG/);
  assert.throws(() => inspectAndClean(bytes(1), 'webp'), /Only JPEG and PNG/);
});

test('detects formats by MIME type or filename', () => {
  assert.equal(detectFormat({ name: 'photo.JPG', type: '' }), 'jpeg');
  assert.equal(detectFormat({ name: 'photo', type: 'image/png' }), 'png');
  assert.equal(detectFormat({ name: 'clip.webp', type: 'image/webp' }), null);
});
