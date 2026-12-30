// Two lists, checked by test/words.test.js:
//  - stray: English written in the interface code without say() or t(). A reader who chose another
//    language would see it in English.
//  - needed: every sentence that is shown through say(). Each one needs a line in src/locales/words.
// usage: node scripts/find-english.mjs          prints both counts and the stray sentences
//        node scripts/find-english.mjs missing  prints what French and Swahili still lack
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '@babel/parser';
import { COMMUNITY_QUESTIONS, CULTURAL_GROUP_RECORD, OBJECT_RECORDS, objectRecordView, OBJECTS_CONTEXT } from '../src/object-records.js';
import { SHOWCASE } from '../src/data/showcase.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SHOWN = new Set(['alt', 'title', 'placeholder', 'aria-label', 'aria-description', 'aria-valuetext', 'label', 'hint', 'help', 'text']);
// tr() falls back to English while a locale loads; the error of the Write page goes through say() there.
const SPOKEN = new Set(['say', 'tr', 'setShareSubmitError']);
const words = value => /[A-Za-z]{2,}/.test(value.replace(/&\w+;/g, ''));
const sentence = value => /^(\*\*)?[A-Z“'"][^\s]*\s+\S/.test(value.trim()) && !/[{}<>=]|;\S|^[MmLl][\d\s.,-]+/.test(value);

export function strayEnglish(source, file = '') {
  const found = [], tree = parse(source, { sourceType: 'module', plugins: ['jsx', 'importAttributes'], errorRecovery: true });
  const add = (node, kind, value) => found.push({ part: node.type === 'TemplateElement', file, line: node.loc.start.line, kind, value: value.replace(/\s+/g, ' ').trim() });
  (function walk(node, parent, key) {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'ImportDeclaration' || node.type === 'Directive') return;
    if (node.type === 'JSXText' && words(node.value)) add(node, 'text', node.value);
    if (node.type === 'CallExpression' && SPOKEN.has(node.callee.name)) return; // counted by neededWords
    if (node.type === 'JSXElement' && node.openingElement.name.name === 'Rich') return;
    const text = node.type === 'StringLiteral' ? node.value : node.type === 'TemplateElement' ? node.value.cooked : null;
    if (text !== null && words(text)) {
      if (parent?.type === 'JSXAttribute') { if (SHOWN.has(parent.name.name)) add(node, `attr ${parent.name.name}`, text); }
      else if (sentence(text)) add(node, 'string', text);
      else if (parent?.type === 'JSXExpressionContainer' || (parent?.type === 'ConditionalExpression' && key !== 'test' && /^[A-Z]/.test(text))) add(node, 'word', text);
    }
    for (const [name, child] of Object.entries(node)) {
      if (name === 'loc' || name.endsWith('Comments') || name === 'errors' || name === 'tokens') continue;
      if (Array.isArray(child)) child.forEach(item => walk(item, node, name)); else if (child && typeof child === 'object') walk(child, node, name);
    }
  })(tree.program, null, '');
  return found;
}

const read = path => readFileSync(join(ROOT, path), 'utf8');
export function interfaceFiles(folder = join(ROOT, 'src')) {
  return readdirSync(folder, { recursive: true }).map(name => relative(ROOT, join(folder, name)).replaceAll('\\', '/')).filter(name => /\.jsx?$/.test(name));
}

// Files whose sentences are data: they go through say() where they are shown.
const DATA = ['src/share-validation.js', 'src/lib/keeps.js', 'src/lib/api.js', 'src/data/story-kinds.js', 'src/pages/LegalPage.jsx', 'src/pages/AiPage.jsx'];
// Records with their own French, and files without sentences for a reader.
const APART = ['src/object-records.js', 'src/data/showcase.js', 'src/data/country-languages.js', 'src/lib/elder-questions.js', 'src/lib/languages.js', 'src/lib/story-image.js', 'src/audience.js'];
// Names, values that are saved or compared, and errors nobody reads.
const ALLOWED = /^(Story Bridge:?|GitHub|SHA-256|Tshiluba|Lire en français|OpenAI|POST|PUT|DELETE|GET|Community only|Public|Told by a community member|Research note|Museum record|All rights reserved|CC BY.*|bkmcollections@brooklynmuseum\.org|Hidden by moderator:|Invalid .* response|Invalid configuration|Configuration unavailable|Request failed \(|Display name .*|Profile name save failed\.|The file could not be made\.)$/;

export function allStrayEnglish() {
  return interfaceFiles().filter(path => !DATA.includes(path) && !APART.includes(path)).flatMap(path => strayEnglish(read(path), path)).filter(item => !ALLOWED.test(item.value));
}

// The sentences given to say() and <Rich text>, with every choice of a "condition ? one : other".
function shownWords(source) {
  const found = new Set(), tree = parse(source, { sourceType: 'module', plugins: ['jsx', 'importAttributes'] });
  const texts = node => {
    if (!node) return;
    if (node.type === 'StringLiteral') found.add(node.value);
    else if (node.type === 'TemplateLiteral' && !node.expressions.length) found.add(node.quasis[0].value.cooked);
    else if (node.type === 'JSXExpressionContainer') texts(node.expression);
    else if (node.type === 'ConditionalExpression') { texts(node.consequent); texts(node.alternate); }
    else if (node.type === 'LogicalExpression') { texts(node.left); texts(node.right); }
    else if (node.type === 'MemberExpression' && node.object.type === 'ObjectExpression') node.object.properties.forEach(item => texts(item.value));
  };
  (function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node.type === 'CallExpression' && (node.callee.name === 'say' || node.callee.name === 'setShareSubmitError')) texts(node.arguments[0]);
    if (node.type === 'JSXElement' && node.openingElement.name.name === 'Rich') node.openingElement.attributes.filter(item => item.name?.name === 'text').forEach(item => texts(item.value));
    for (const [key, child] of Object.entries(node)) if (key !== 'loc') walk(child);
  })(tree.program);
  return found;
}

// The messages the server sends to a reader. The ones with a number inside them stay in English.
export function serverMessages() {
  const found = new Set();
  for (const name of readdirSync(join(ROOT, 'server')).filter(file => file.endsWith('.js'))) {
    for (const [, , text] of read(`server/${name}`).matchAll(/(?:error: ?|[eE]rror\((?:\d+, ?)?|fail\((?:\w+, ?)?\d+, ?|message: ?)(['"`])([A-Z][^\n]{5,}?)\1/g)) if (/\s/.test(text) && !text.includes('${') && !SETUP.test(text) && /[.!?]$/.test(text)) found.add(text.replaceAll("\\'", "'"));
  }
  return found;
}

// Messages for the person who sets up the server, not for a reader.
const SETUP = /Supabase|[Dd]iscovery URL|signing key|auth mode|bucket|backend|owner token/;
const NOT_SENTENCES = new Set(['id', 'image', 'fileName', 'commonsUrl', 'author', 'license', 'inventory', 'sources', 'whatWeKnowFr', 'fr', 'unknownFr', 'tshiluba', 'countryCode', 'commons', 'local', 'size', 'creditLine']);
function recordWords(value, found) {
  if (typeof value === 'string') { if (words(value)) found.add(value); }
  else if (Array.isArray(value)) value.forEach(item => recordWords(item, found));
  else if (value && typeof value === 'object') for (const [key, item] of Object.entries(value)) if (!NOT_SENTENCES.has(key)) recordWords(item, found);
}

export function neededWords() {
  const found = new Set(serverMessages());
  for (const path of interfaceFiles()) shownWords(read(path)).forEach(text => found.add(text));
  for (const path of DATA) strayEnglish(read(path), path).forEach(item => { if (item.kind === 'string' && !item.part) found.add(item.value); });
  recordWords([OBJECT_RECORDS, CULTURAL_GROUP_RECORD, OBJECTS_CONTEXT, COMMUNITY_QUESTIONS, SHOWCASE, objectRecordView({ access: 'Community only' }).communityNote, 'Public', 'Community only', 'Told by a community member', 'Research note', 'Museum record', 'All rights reserved'], found);
  for (const kind of ['draft', 'public', 'private', 'withdrawn']) found.add(`No ${kind} stories.`);
  return [...found].filter(text => words(text) && !/^(CC BY|https?:|#|\.)/.test(text) && !['OpenAI', 'Story Bridge'].includes(text)).sort();
}

export const wordFile = code => JSON.parse(read(`src/locales/words/${code}.json`));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const stray = allStrayEnglish(), needed = neededWords();
  if (process.argv[2] === 'missing') for (const code of ['fr', 'sw']) { const have = wordFile(code); needed.filter(text => !have[text]).forEach(text => console.log(`${code}: ${text}`)); }
  else for (const item of stray) console.log(`${item.file}:${item.line} [${item.kind}] ${item.value}`);
  console.log(`${stray.length} stray, ${needed.length} sentences to translate`);
}
