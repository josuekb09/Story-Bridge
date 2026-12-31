// Draws a story as a picture, in the browser: nothing is sent anywhere. Every text is wrapped and
// made smaller until it fits its box, and cut with "…" only when it is still too long. This works
// for scripts with and without spaces. No imports, so the browser test can load it as it is.

export const FORMATS = { portrait: { width: 1080, height: 1920, top: 210, bottom: 230 }, square: { width: 1080, height: 1080, top: 84, bottom: 76 } };
const SIDE = 84, GAP = 34;
const COLORS = { paper: '#FFFFFF', green: '#0B5D45', ink: '#0F1F19', soft: '#485A52', sun: '#FFC83D', mist: '#EAF4EF' };
const DISPLAY = '"Inter Tight Variable", "Noto Serif", "Noto Serif Ethiopic", "Noto Naskh Arabic", Nyala, Georgia, serif';
const BODY = 'Inter, "Noto Sans", "Noto Sans Ethiopic", "Noto Sans Arabic", Nyala, Arial, sans-serif';
// Tall letters and marks above or below the line need room: Arabic and Ethiopic more than Latin.
const STYLES = {
  title: { font: size => `700 ${size}px ${DISPLAY}`, sizes: [84, 76, 68, 60, 52, 46], lines: 3, height: 1.3, color: COLORS.green },
  quote: { font: size => `400 ${size}px ${DISPLAY}`, sizes: [68, 62, 56, 50, 46, 42, 38, 34, 30], lines: 12, height: 1.5, color: COLORS.ink, bar: true },
  word: { font: size => `700 ${size}px ${BODY}`, sizes: [40, 36, 32], lines: 2, height: 1.45, color: COLORS.green },
  note: { font: size => `400 ${size}px ${BODY}`, sizes: [36, 33, 30, 28], lines: 4, height: 1.45, color: COLORS.soft },
  byline: { font: size => `600 ${size}px ${BODY}`, sizes: [34, 30, 27], lines: 2, height: 1.45, color: COLORS.ink },
  address: { font: size => `400 ${size}px ${BODY}`, sizes: [28, 26, 24, 22, 20], lines: 1, height: 1.45, color: COLORS.soft },
};

const pieces = (text, granularity) => typeof Intl !== 'undefined' && Intl.Segmenter ? Array.from(new Intl.Segmenter(undefined, { granularity }).segment(text), item => item.segment) : Array.from(text);
export const isRtl = text => { const first = /[\p{L}]/u.exec(text); return !!first && /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Adlam}]/u.test(first[0]); };

// Breaks a text into lines: between words, else inside a very long word, never inside a letter.
export function wrap(measure, text, width) {
  const lines = []; let line = '';
  const put = (part, glue) => {
    const next = line ? line + glue + part : part;
    if (measure(next) <= width) { line = next; return true; }
    return false;
  };
  for (const word of String(text).split(/\s+/u).filter(Boolean)) {
    if (put(word, ' ')) continue;
    if (line) lines.push(line);
    line = '';
    if (put(word, '')) continue;
    for (const segment of pieces(word, 'word')) {
      if (put(segment, '')) continue;
      if (line) lines.push(line);
      line = '';
      if (put(segment, '')) continue;
      for (const letter of pieces(segment, 'grapheme')) if (!put(letter, '')) { if (line) lines.push(line); line = letter; }
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function fit(measureAt, text, style, width, maxHeight) {
  for (const size of style.sizes) {
    const lines = wrap(value => measureAt(value, size), text, width);
    if (lines.length <= style.lines && lines.length * size * style.height <= maxHeight) return { size, lines, cut: false };
  }
  const size = style.sizes.at(-1), measure = value => measureAt(value, size);
  const lines = wrap(measure, text, width), room = Math.max(1, Math.min(style.lines, Math.floor(maxHeight / (size * style.height))));
  const kept = lines.slice(0, room);
  if (lines.length > room) {
    let letters = pieces(kept[room - 1], 'grapheme');
    while (letters.length && measure(`${letters.join('').trimEnd()}…`) > width) letters = letters.slice(0, -1);
    kept[room - 1] = `${letters.join('').trimEnd()}…`;
  }
  return { size, lines: kept, cut: lines.length > room };
}

// blocks: [{ kind, text }]. Quotes share the space that the other texts leave.
// Answers every line with its box, so a test can check that nothing overflows.
export function layout(measureText, format, blocks) {
  const { width, height, top, bottom } = FORMATS[format], shown = blocks.filter(block => String(block.text || '').trim());
  const inner = width - 2 * SIDE, start = top + 74, end = height - bottom, quotes = shown.filter(block => block.kind === 'quote').length;
  const gapOf = index => !index ? 0 : ['note', 'address'].includes(shown[index].kind) || shown[index].kind === 'byline' && shown[index - 1].kind === 'quote' ? 10 : GAP;
  // When everything is long, the other texts give way so that a quote keeps a readable part.
  const place = tight => shown.map(({ kind, text }) => {
    const style = STYLES[kind], limits = tight ? { ...style, sizes: style.sizes.slice(-1), lines: kind === 'title' || kind === 'note' ? 2 : 1 } : style;
    return kind === 'quote' ? null : fit((value, size) => measureText(value, style.font(size)), text, limits, inner, Infinity);
  });
  const heightOf = (item, kind) => item.lines.length * item.size * STYLES[kind].height;
  const usedBy = placed => placed.reduce((sum, item, index) => sum + gapOf(index) + (item ? heightOf(item, shown[index].kind) : 0), 0);
  let placed = place(false);
  if (usedBy(placed) + quotes * 180 > end - start) placed = place(true);
  const each = Math.max(45, (end - start - usedBy(placed)) / Math.max(1, quotes));
  shown.forEach((block, index) => { if (!placed[index]) placed[index] = fit((text, size) => measureText(text, STYLES.quote.font(size)), block.text, STYLES.quote, inner - 36, each); });
  const total = placed.reduce((sum, item, index) => sum + gapOf(index) + heightOf(item, shown[index].kind), 0);
  let y = start + Math.max(0, (end - start - total) / 2);
  const lines = [], bars = [];
  placed.forEach((item, index) => {
    const { kind, text } = shown[index], style = STYLES[kind], step = item.size * style.height, rtl = isRtl(text), inset = style.bar ? 36 : 0;
    y += gapOf(index);
    if (style.bar) bars.push({ x: rtl ? width - SIDE - 8 : SIDE, y, height: step * item.lines.length });
    for (const line of item.lines) { lines.push({ kind, text: line, rtl, font: style.font(item.size), color: style.color, size: item.size, x: rtl ? width - SIDE - inset : SIDE + inset, top: y, bottom: y + step, maxWidth: inner - inset }); y += step; }
  });
  return { width, height, start, end, lines, bars, bottom: y };
}

export async function drawStory(canvas, format, blocks) {
  // The canvas does not wait for fonts by itself.
  const text = blocks.map(block => block.text || '').join(' ');
  await Promise.all(['700 60px "Inter Tight Variable"', '400 60px "Inter Tight Variable"', '400 30px "Inter Variable"', '700 30px "Inter Variable"'].map(font => document.fonts?.load(font, `${text} Story Bridge`).catch(() => [])));
  const { width, height, top } = FORMATS[format];
  canvas.width = width; canvas.height = height;
  const pen = canvas.getContext('2d');
  const plan = layout((value, font) => { pen.font = font; return pen.measureText(value).width; }, format, blocks);
  pen.fillStyle = COLORS.paper; pen.fillRect(0, 0, width, height);
  pen.fillStyle = COLORS.green; pen.fillRect(0, height - 24, width, 24);
  const mark = new Path2D('M5 46V31C19 18 57 18 71 31V46H63A11 11 0 0 0 41 46H35A11 11 0 0 0 13 46Z'), sun = new Path2D('M43 14A5 5 0 1 1 33 14A5 5 0 1 1 43 14Z');
  pen.save(); pen.translate(SIDE - 6, top - 10); pen.scale(1.2, 1.2); pen.fill(mark); pen.fillStyle = COLORS.sun; pen.fill(sun); pen.restore();
  pen.textBaseline = 'middle'; pen.textAlign = 'left'; pen.direction = 'ltr';
  pen.fillStyle = COLORS.ink; pen.font = `700 38px ${DISPLAY}`; pen.fillText('Story Bridge', SIDE + 100, top + 28);
  pen.fillStyle = COLORS.sun;
  for (const bar of plan.bars) pen.fillRect(bar.x, bar.y + 6, 8, bar.height - 12);
  for (const line of plan.lines) {
    pen.font = line.font; pen.fillStyle = line.color; pen.direction = line.rtl ? 'rtl' : 'ltr'; pen.textAlign = line.rtl ? 'right' : 'left';
    pen.fillText(line.text, line.x, (line.top + line.bottom) / 2);
  }
  return plan;
}

// The lines an author's text offers for the picture: whole sentences, not too long to read.
export function sentencesOf(text) {
  const all = String(text || '').split(/\n+/u).flatMap(part => pieces(part, 'sentence')).map(part => part.replace(/\s+/gu, ' ').trim());
  return [...new Set(all.filter(part => /\p{L}/u.test(part) && part.length >= 8))].slice(0, 40);
}
