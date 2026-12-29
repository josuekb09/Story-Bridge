// Word-level comparison for the example: which words IRIS 5 read differently from the story.
// Words compare without case or surrounding punctuation; each side keeps its own spelling.
const plain = word => word.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
export function diffWords(read, says) {
  const a = read.split(/\s+/).filter(Boolean), b = says.split(/\s+/).filter(Boolean);
  const table = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) {
    table[i][j] = plain(a[i]) === plain(b[j]) ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  }
  const left = [], right = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && plain(a[i]) === plain(b[j])) { left.push({ text: a[i++], changed: false }); right.push({ text: b[j++], changed: false }); }
    else if (j < b.length && (i >= a.length || table[i][j + 1] >= table[i + 1][j])) right.push({ text: b[j++], changed: true });
    else left.push({ text: a[i++], changed: true });
  }
  return { left, right };
}
