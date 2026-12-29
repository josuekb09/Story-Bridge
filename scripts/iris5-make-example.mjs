// Makes the stored IRIS 5 example once: one avatar generation, then one recognition of the compressed file.
//   node scripts/iris5-make-example.mjs --generate        one generation + download (raw file in _tmp/)
//   (compress with ffmpeg, keeping any watermark: see docs/iris5/EXEMPLE.md)
//   node scripts/iris5-make-example.mjs --recognize <mp4>  one upload + one recognition + file deletion
// Witness files in _tmp/iris5/example/ refuse a second run of either phase. Never prints the key.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { execFileSync } from 'node:child_process';
import { createSignSpeak } from '../server/iris5/sign-speak.js';

export const EXAMPLE_TEXT = 'Hello. This is an avatar, not a person. Story Bridge began as a place for written stories. Then we asked why people who sign should not have the same place. Here, the signed video is the original. The storyteller corrects the words and decides who can see them.';
const API = 'https://api.sign-speak.com/v1';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORK = path.join(ROOT, '_tmp', 'iris5', 'example');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const fail = code => { throw Object.assign(new Error(code), { code }); };
const safeId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,160}$/.test(value);

async function key() {
  execFileSync('git', ['check-ignore', '--quiet', '.env'], { cwd: ROOT, stdio: 'ignore' });
  const value = parseEnv(await fs.readFile(path.join(ROOT, '.env'), 'utf8')).SIGN_SPEAK_API_KEY?.trim() || '';
  if (!value.startsWith('s8k_sk_')) fail('KEY_MISSING');
  return value;
}
async function witness(name) { await fs.mkdir(WORK, { recursive: true }); await fs.writeFile(path.join(WORK, name), new Date().toISOString(), { flag: 'wx' }); }
async function readBody(response, limit) {
  const chunks = []; let size = 0;
  for await (const chunk of response.body || []) { size += chunk.length; if (size > limit) fail('RESPONSE_TOO_LARGE'); chunks.push(chunk); }
  return Buffer.concat(chunks);
}

async function generate() {
  const apiKey = await key();
  await witness('generate-attempt.txt');
  const events = [];
  async function api(method, resource, body) {
    const started = performance.now(); let status = 0;
    try {
      const response = await fetch(`${API}${resource}`, { method, redirect: 'error', signal: AbortSignal.timeout(60_000),
        headers: { Authorization: `Bearer ${apiKey}`, ...(body ? { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}) });
      status = response.status;
      const data = JSON.parse((await readBody(response, 2 * 1024 * 1024)).toString('utf8'));
      if (!response.ok) fail(`HTTP_${response.status}_${/^[a-z_]{1,60}$/.test(data?.error?.code || '') ? data.error.code : 'error'}`);
      return data;
    } finally { events.push({ operation: `${method} ${resource.replace(/^(\/sign\/generations)\/.+$/, '$1/{id}')}`, httpStatus: status, elapsedMs: Math.round(performance.now() - started) }); }
  }
  const report = { startedAt: new Date().toISOString(), text: EXAMPLE_TEXT, model: 'slg.3.md', avatar: 'default-female', events };
  try {
    let job = await api('POST', '/sign/generations', { model: 'slg.3.md', input: { text: EXAMPLE_TEXT }, avatar: 'default-female' });
    for (let attempt = 0; attempt < 30 && ['queued', 'in_progress'].includes(job.status); attempt++) {
      if (!safeId(job.id)) fail('INVALID_JOB');
      await pause(10_000); job = await api('GET', `/sign/generations/${job.id}`);
    }
    report.status = job.status;
    if (job.status !== 'completed') fail(`JOB_${String(job.status).toUpperCase()}`);
    if (Number.isFinite(job.output?.duration_sec)) report.durationSeconds = job.output.duration_sec;
    if (Number.isFinite(job.usage?.input_seconds)) report.billedSeconds = job.usage.input_seconds;
    const url = new URL(job.output?.url);
    if (url.protocol !== 'https:' || url.username || url.password) fail('INVALID_VIDEO_URL');
    const started = performance.now();
    const response = await fetch(url.href, { redirect: 'error', signal: AbortSignal.timeout(120_000) }); // no key sent to storage
    if (!response.ok) fail(`DOWNLOAD_${response.status}`);
    const bytes = await readBody(response, 400 * 1024 * 1024);
    events.push({ operation: 'download', httpStatus: response.status, elapsedMs: Math.round(performance.now() - started) });
    if (bytes.toString('ascii', 4, 8) !== 'ftyp') fail('INVALID_MP4');
    await fs.writeFile(path.join(WORK, 'avatar-raw.mp4'), bytes, { flag: 'wx' });
    report.raw = { bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') };
    report.outcome = 'completed';
  } catch (error) { report.outcome = 'failed'; report.errorCode = /^[A-Z0-9_a-z]{1,80}$/.test(error.code || '') ? error.code : 'NETWORK_OR_TIMEOUT'; }
  const text = JSON.stringify(report, null, 2).replaceAll(apiKey, '[redacted]');
  await fs.writeFile(path.join(WORK, 'generate-result.json'), `${text}\n`, { flag: 'wx' });
  console.log(text);
  if (report.outcome !== 'completed') process.exitCode = 1;
}

async function recognize(file) {
  const apiKey = await key();
  const bytes = await fs.readFile(file);
  if (bytes.length > 8 * 1024 * 1024 || bytes.toString('ascii', 4, 8) !== 'ftyp') fail('EXAMPLE_FILE_INVALID');
  await witness('recognize-attempt.txt');
  const events = [];
  const provider = createSignSpeak({ key: apiKey, observe: event => events.push(event) });
  const report = { startedAt: new Date().toISOString(), model: 'iris.5.glance', file: { bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') }, events };
  let fileId;
  try {
    const uploaded = await provider.upload({ bytes, mime: 'video/mp4', marker: 'iris5-example' });
    if (!safeId(uploaded.id)) fail('PROVIDER_RESPONSE'); fileId = uploaded.id;
    let state = uploaded;
    for (let attempt = 0; attempt < 20 && state.status !== 'ready'; attempt++) {
      if (state.status === 'rejected') fail('VIDEO_REJECTED');
      await pause(3000); state = await provider.file({ id: fileId });
    }
    if (state.status !== 'ready') fail('FILE_NOT_READY');
    if (Number.isFinite(state.duration_sec)) report.durationSeconds = state.duration_sec;
    let job = await provider.recognize({ fileId, idempotency: crypto.randomUUID(), marker: 'example' });
    if (!safeId(job.id)) fail('PROVIDER_RESPONSE');
    for (let attempt = 0; attempt < 60 && !['completed', 'failed', 'canceled'].includes(job.status); attempt++) { await pause(3000); job = await provider.translation({ id: job.id }); }
    report.status = job.status;
    if (job.status !== 'completed') fail(`JOB_${String(job.status).toUpperCase()}`);
    if (Number.isFinite(job.usage?.input_seconds)) report.billedSeconds = job.usage.input_seconds;
    report.text = job.text;
    report.segments = Array.isArray(job.segments) ? job.segments.map(({ start, end, text }) => ({ start, end, text })) : [];
    report.outcome = 'completed';
  } catch (error) { report.outcome = 'failed'; report.errorCode = /^[A-Z0-9_]{1,60}$/.test(error.code || '') ? error.code : 'UNEXPECTED'; }
  finally {
    if (fileId) { try { report.remoteDeletion = (await provider.remove({ id: fileId })).deleted === true ? 'accepted' : 'not_confirmed'; } catch { report.remoteDeletion = 'failed'; } }
  }
  const text = JSON.stringify(report, null, 2).replaceAll(apiKey, '[redacted]');
  await fs.writeFile(path.join(WORK, 'recognize-result.json'), `${text}\n`, { flag: 'wx' });
  console.log(text);
  if (report.outcome !== 'completed') process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (path.resolve(process.cwd()) !== ROOT) fail('WRONG_WORKSPACE');
  const [mode, file] = process.argv.slice(2);
  const work = mode === '--generate' ? generate() : mode === '--recognize' && file ? recognize(path.resolve(file)) : Promise.resolve(console.log('Usage: --generate | --recognize <mp4>'));
  work.catch(error => { console.error(/^[A-Z_]{1,60}$/.test(error.code || '') ? error.code : 'IRIS5_EXAMPLE_FAILED'); process.exitCode = 1; });
}
