// Bounded container inspection, not a codec decoder. Sign-Speak validates the media again.
export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_SECONDS = 30;
export const problem = (code, status = 400) => Object.assign(new Error(code), { code, status });
const reject = () => { throw problem('VIDEO_FORMAT'); };

function mp4(bytes) {
  let nodes = 0;
  function boxes(start, end, depth = 0) {
    if (depth > 8) reject();
    const out = [];
    while (start < end) {
      if (++nodes > 10000 || start + 8 > end) reject();
      let size = bytes.readUInt32BE(start), header = 8;
      if (size === 1) { if (start + 16 > end) reject(); size = Number(bytes.readBigUInt64BE(start + 8)); header = 16; }
      if (size === 0) size = end - start;
      if (!Number.isSafeInteger(size) || size < header || start + size > end) reject();
      const type = bytes.toString('ascii', start + 4, start + 8);
      out.push({ type, start: start + header, end: start + size, depth });
      start += size;
    }
    return out;
  }
  const top = boxes(0, bytes.length);
  if (!top.some(box => box.type === 'ftyp') || !top.some(box => box.type === 'mdat' && box.end > box.start)) reject();
  const moov = top.find(box => box.type === 'moov');
  if (!moov) reject();
  let duration = 0, video = false, samples = 0;
  const movie = boxes(moov.start, moov.end), videoTracks = new Map(), defaults = new Map();
  const mvex = movie.find(box => box.type === 'mvex');
  if (mvex) for (const trex of boxes(mvex.start, mvex.end, 1).filter(box => box.type === 'trex')) {
    if (trex.end - trex.start < 24) reject();
    defaults.set(bytes.readUInt32BE(trex.start + 4), bytes.readUInt32BE(trex.start + 12));
  }
  for (const track of movie.filter(box => box.type === 'trak')) {
    const trackParts = boxes(track.start, track.end, 1), mdia = trackParts.find(box => box.type === 'mdia');
    if (!mdia) continue;
    const parts = boxes(mdia.start, mdia.end, 2);
    const handler = parts.find(box => box.type === 'hdlr'), header = parts.find(box => box.type === 'mdhd');
    if (!handler || handler.end - handler.start < 12 || bytes.toString('ascii', handler.start + 8, handler.start + 12) !== 'vide') continue;
    if (!header || header.end - header.start < 24) reject();
    const version = bytes[header.start];
    if (version !== 0 && version !== 1 || version === 1 && header.end - header.start < 36) reject();
    const scale = bytes.readUInt32BE(header.start + (version ? 20 : 12));
    const ticks = version ? Number(bytes.readBigUInt64BE(header.start + 24)) : bytes.readUInt32BE(header.start + 16);
    if (!scale || !Number.isSafeInteger(ticks)) reject();
    duration = Math.max(duration, ticks / scale); video = true;
    const tkhd = trackParts.find(box => box.type === 'tkhd');
    if (tkhd) {
      const offset = bytes[tkhd.start] === 1 ? 20 : 12;
      if (tkhd.end - tkhd.start < offset + 4) reject();
      videoTracks.set(bytes.readUInt32BE(tkhd.start + offset), scale);
    }
  }
  // MediaRecorder on some browsers produces fragmented MP4, with zero mdhd duration.
  for (const fragment of top.filter(box => box.type === 'moof')) {
    for (const traf of boxes(fragment.start, fragment.end, 1).filter(box => box.type === 'traf')) {
      const parts = boxes(traf.start, traf.end, 2), tfhd = parts.find(box => box.type === 'tfhd');
      if (!tfhd || tfhd.end - tfhd.start < 8) reject();
      const trackId = bytes.readUInt32BE(tfhd.start + 4), scale = videoTracks.get(trackId);
      if (!scale) continue;
      const flags = bytes.readUInt32BE(tfhd.start) & 0xffffff;
      let cursor = tfhd.start + 8 + (flags & 1 ? 8 : 0) + (flags & 2 ? 4 : 0), defaultDuration = defaults.get(trackId) || 0;
      if (flags & 8) { if (cursor + 4 > tfhd.end) reject(); defaultDuration = bytes.readUInt32BE(cursor); }
      const tfdt = parts.find(box => box.type === 'tfdt');
      let time = 0;
      if (tfdt) {
        if (tfdt.end - tfdt.start < (bytes[tfdt.start] === 1 ? 12 : 8)) reject();
        time = bytes[tfdt.start] === 1 ? Number(bytes.readBigUInt64BE(tfdt.start + 4)) : bytes.readUInt32BE(tfdt.start + 4);
      }
      if (!Number.isSafeInteger(time)) reject();
      for (const trun of parts.filter(box => box.type === 'trun')) {
        if (trun.end - trun.start < 8) reject();
        const flags = bytes.readUInt32BE(trun.start) & 0xffffff, count = bytes.readUInt32BE(trun.start + 4);
        samples += count; if (samples > 100000) reject();
        let at = trun.start + 8 + (flags & 1 ? 4 : 0) + (flags & 4 ? 4 : 0);
        for (let sample = 0; sample < count; sample++) {
          let delta = defaultDuration;
          if (flags & 0x100) { if (at + 4 > trun.end) reject(); delta = bytes.readUInt32BE(at); at += 4; }
          if (!delta) reject();
          at += (flags & 0x200 ? 4 : 0) + (flags & 0x400 ? 4 : 0) + (flags & 0x800 ? 4 : 0);
          if (at > trun.end) reject(); time += delta;
        }
      }
      duration = Math.max(duration, time / scale);
    }
  }
  if (!video) reject();
  return duration;
}

function webm(bytes) {
  let nodes = 0;
  function vint(at, id = false) {
    if (at >= bytes.length || bytes[at] === 0) reject();
    let length = 1, mask = 128;
    while (!(bytes[at] & mask)) { length++; mask >>= 1; }
    if (length > (id ? 4 : 8) || at + length > bytes.length) reject();
    let value = BigInt(id ? bytes[at] : bytes[at] & (mask - 1));
    for (let i = 1; i < length; i++) value = value * 256n + BigInt(bytes[at + i]);
    return { length, value, unknown: !id && value === (1n << BigInt(7 * length)) - 1n };
  }
  function children(start, end) {
    const out = [];
    while (start < end) {
      if (++nodes > 100000) reject();
      const id = vint(start, true), size = vint(start + id.length);
      const data = start + id.length + size.length;
      const stop = size.unknown ? end : data + Number(size.value);
      if (!Number.isSafeInteger(stop) || stop < data || stop > end) reject();
      out.push({ id: Number(id.value), start: data, end: stop }); start = stop;
    }
    return out;
  }
  const number = part => {
    if (part.end - part.start > 8) reject();
    let value = 0; for (let at = part.start; at < part.end; at++) value = value * 256 + bytes[at];
    if (!Number.isSafeInteger(value)) reject(); return value;
  };
  const roots = children(0, bytes.length), ebml = roots.find(part => part.id === 0x1a45dfa3), segment = roots.find(part => part.id === 0x18538067);
  if (!ebml || !segment || !children(ebml.start, ebml.end).some(part => part.id === 0x4282 && bytes.toString('ascii', part.start, part.end) === 'webm')) reject();
  const parts = children(segment.start, segment.end);
  let scale = 1000000, declared = 0, frame = .1, trackNumber = -1;
  const info = parts.find(part => part.id === 0x1549a966), tracks = parts.find(part => part.id === 0x1654ae6b);
  if (info) for (const part of children(info.start, info.end)) {
    if (part.id === 0x2ad7b1) scale = number(part);
    if (part.id === 0x4489) {
      if (![4, 8].includes(part.end - part.start)) reject();
      declared = part.end - part.start === 4 ? bytes.readFloatBE(part.start) : bytes.readDoubleBE(part.start);
    }
  }
  if (!tracks) reject();
  for (const entry of children(tracks.start, tracks.end).filter(part => part.id === 0xae)) {
    const items = children(entry.start, entry.end), type = items.find(part => part.id === 0x83);
    if (!type || number(type) !== 1) continue;
    const codec = items.find(part => part.id === 0x86), track = items.find(part => part.id === 0xd7), interval = items.find(part => part.id === 0x23e383);
    if (!codec || !track || !['V_VP8', 'V_VP9', 'V_AV1'].includes(bytes.toString('ascii', codec.start, codec.end))) reject();
    trackNumber = number(track); if (interval) frame = number(interval) / 1e9;
  }
  if (trackNumber < 0 || !Number.isFinite(frame) || frame <= 0 || frame > 1 || scale <= 0) reject();
  let last = -1;
  const clusters = parts.filter(part => part.id === 0x1f43b675);
  for (const cluster of clusters) {
    const items = children(cluster.start, cluster.end), clock = items.find(part => part.id === 0xe7);
    // Streaming MediaRecorder files can use unknown-size consecutive clusters.
    clusters.push(...items.filter(part => part.id === 0x1f43b675));
    const time = clock ? number(clock) : 0;
    const blocks = items.filter(part => part.id === 0xa3);
    for (const group of items.filter(part => part.id === 0xa0)) blocks.push(...children(group.start, group.end).filter(part => part.id === 0xa1));
    for (const block of blocks) {
      const track = vint(block.start);
      if (block.end - block.start <= track.length + 3) reject();
      if (Number(track.value) === trackNumber) last = Math.max(last, (time + bytes.readInt16BE(block.start + track.length)) * scale / 1e9 + frame);
    }
  }
  if (last < 0) reject();
  return Math.max(last, declared * scale / 1e9);
}

export function inspectVideo(bytes) {
  if (!Buffer.isBuffer(bytes) || !bytes.length) throw problem('VIDEO_FORMAT');
  if (bytes.length > MAX_BYTES) throw problem('VIDEO_SIZE', 413);
  let mime, duration;
  try {
    if (bytes.length >= 12 && bytes.toString('ascii', 4, 8) === 'ftyp') { mime = 'video/mp4'; duration = mp4(bytes); }
    else if (bytes.length >= 4 && bytes.readUInt32BE(0) === 0x1a45dfa3) { mime = 'video/webm'; duration = webm(bytes); }
    else reject();
  } catch (error) { if (error.code === 'VIDEO_FORMAT') throw error; throw problem('VIDEO_FORMAT'); }
  if (!Number.isFinite(duration) || duration <= 0) throw problem('VIDEO_FORMAT');
  if (duration > MAX_SECONDS) throw problem('VIDEO_DURATION');
  return { mime, duration, size: bytes.length };
}
