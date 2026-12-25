const legacyTags = new Map([
  ['©xyz', 'Location'], ['loci', 'Location'],
  ['©mak', 'Camera make'], ['©mod', 'Camera model'],
  ['©nam', 'Title'], ['©ART', 'Artist'], ['©aut', 'Author'],
  ['©cmt', 'Comment'], ['©des', 'Description'], ['©day', 'Date'],
  ['©swr', 'Software'], ['©too', 'Encoder'], ['©inf', 'Description'],
]);

export function cleanVideo(bytes, kind) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const removed = new Set();
  const patches = [];
  let hasMovie = false;
  let hasMedia = false;

  function typeAt(offset) {
    return String.fromCharCode(...bytes.subarray(offset, offset + 4));
  }

  function readBox(start, limit) {
    if (limit - start < 8) throw new Error('The video contains an incomplete box.');
    let size = view.getUint32(start);
    let header = 8;
    if (size === 1) {
      header = 16;
      if (limit - start < header) throw new Error('The video contains an incomplete extended box.');
      size = Number(view.getBigUint64(start + 8));
    } else if (size === 0) {
      size = limit - start;
    }
    if (size < header || size > limit - start) throw new Error('The video contains an invalid box size.');
    return { start, payload: start + header, end: start + size, type: typeAt(start + 4) };
  }

  function isDescriptiveMeta(box) {
    // QuickTime meta begins with a child atom. ISO meta begins with version and flags.
    for (const start of [box.payload, box.payload + 4]) {
      if (box.end - start < 20 || typeAt(start + 4) !== 'hdlr') continue;
      const handler = readBox(start, box.end);
      if (handler.end - handler.payload < 12) continue;
      const type = typeAt(handler.payload + 8);
      if (type === 'mdir' || type === 'mdta') return true;
    }
    return false;
  }

  function visit(start, limit, parent) {
    while (start < limit) {
      // Legacy QuickTime user data can end with a four-byte zero terminator.
      if (parent === 'udta' && limit - start === 4 && view.getUint32(start) === 0) return;
      const box = readBox(start, limit);
      const { type, payload, end } = box;
      if (parent === 'file' && type === 'moov') hasMovie = true;
      if (parent === 'file' && type === 'mdat' && end > payload) hasMedia = true;

      const label = parent === 'udta' ? legacyTags.get(type) : undefined;
      if (label || (type === 'meta' && isDescriptiveMeta(box))) {
        patches.push(box);
        removed.add(label || 'Descriptive container tags');
      } else if (
        (parent === 'file' && type === 'moov') ||
        (parent === 'moov' && type === 'trak') ||
        (parent === 'trak' && type === 'mdia') ||
        (['moov', 'trak', 'mdia'].includes(parent) && type === 'udta')
      ) {
        visit(payload, end, type);
      }
      start = end;
    }
  }

  visit(0, bytes.length, 'file');
  if (!hasMovie || !hasMedia) throw new Error('Choose a self-contained MP4 or MOV with movie and media data.');
  const data = patches.length ? bytes.slice() : bytes;
  for (const box of patches) {
    // Keep box sizes and offsets stable. Clearing the payload removes the original bytes.
    data.set([0x66, 0x72, 0x65, 0x65], box.start + 4);
    data.fill(0, box.payload, box.end);
  }
  return { data, removed: [...removed], format: kind.toUpperCase() };
}
