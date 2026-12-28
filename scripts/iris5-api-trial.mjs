// Standalone IRIS 5 experiment. No app, database, browser or third-party dependency.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';

export const PHRASE = 'Hello, I want to share my story.';
const API = 'https://api.sign-speak.com/v1';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POLL_DELAYS = [10_000, 20_000, 30_000];
const MAX_API_CALLS = 11;
const MAX_VIDEO_BYTES = 10 * 1024 * 1024;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const fail = code => { throw Object.assign(new Error(code), { code }); };
const token = value => typeof value === 'string' && /^[a-zA-Z0-9_.-]{1,100}$/.test(value) ? value : null;
const statuses = new Set(['queued', 'in_progress', 'completed', 'failed', 'canceled']);

async function readLimited(response, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body || []) {
    size += chunk.length;
    if (size > limit) fail('RESPONSE_TOO_LARGE');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

// Dependency injection is only for offline contract/safety tests. A real run uses fetch.
export async function runTrial({ apiKey, fetchImpl = fetch, sleep = pause, saveVideo = async () => {}, onStep = () => {} } = {}) {
  const started = performance.now();
  const report = {
    startedAt: new Date().toISOString(), api: API, phrase: PHRASE,
    limits: { maxApiCalls: MAX_API_CALLS, maxGenerationJobs: 1, maxTranslationJobs: 1, pollDelaysMs: POLL_DELAYS },
    apiCalls: 0, downloadCalls: 0, calls: [], models: [], outcome: 'blocked',
  };
  const codeOf = error => token(error?.code) || 'UNEXPECTED_ERROR';
  async function api(stage, resource, body) {
    if (report.apiCalls >= MAX_API_CALLS) fail('CALL_LIMIT');
    report.apiCalls++;
    const event = { stage, method: body ? 'POST' : 'GET' };
    const then = performance.now();
    try {
      const multipart = body instanceof FormData;
      const response = await fetchImpl(`${API}${resource}`, {
        method: event.method, redirect: 'error', signal: AbortSignal.timeout(60_000),
        headers: { Authorization: `Bearer ${apiKey}`, ...(body && !multipart ? { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() } : {}) },
        ...(body ? { body: multipart ? body : JSON.stringify(body) } : {}),
      });
      event.httpStatus = response.status;
      let data;
      try { data = JSON.parse((await readLimited(response, 2 * 1024 * 1024)).toString('utf8')); }
      catch (error) { fail(error.code === 'RESPONSE_TOO_LARGE' ? error.code : 'INVALID_JSON'); }
      if (!response.ok) {
        event.apiErrorCode = token(data?.error?.code);
        fail(`HTTP_${response.status}`);
      }
      if (statuses.has(data.status)) event.jobStatus = data.status;
      return data;
    } catch (error) {
      event.errorCode = codeOf(error) === 'UNEXPECTED_ERROR' ? 'NETWORK_OR_TIMEOUT' : codeOf(error);
      fail(event.errorCode);
    } finally {
      event.elapsedMs = Math.round(performance.now() - then);
      report.calls.push(event);
      onStep(event);
    }
  }
  async function finish(kind, job, summary) {
    const then = performance.now();
    const update = () => {
      summary.status = statuses.has(job?.status) ? job.status : 'unknown';
      summary.model = token(job?.model);
      summary.elapsedMs = Math.round(performance.now() - then);
      if (Number.isFinite(job?.usage?.input_seconds)) summary.billedSeconds = job.usage.input_seconds;
    };
    update();
    for (const delay of POLL_DELAYS) {
      if (['completed', 'failed', 'canceled'].includes(job.status)) break;
      if (!['queued', 'in_progress'].includes(job.status) || !/^[A-Za-z0-9_-]{1,160}$/.test(job.id || '')) fail('INVALID_JOB');
      await sleep(delay);
      job = await api(`poll_${kind}`, `/sign/${kind}/${encodeURIComponent(job.id)}`);
      update();
    }
    if (job.status !== 'completed') {
      summary.apiErrorCode = token(job.error?.code);
      fail(job.status === 'failed' ? 'JOB_FAILED' : job.status === 'canceled' ? 'JOB_CANCELED' : 'POLL_LIMIT');
    }
    return job;
  }
  try {
    if (!apiKey?.trim()) fail('KEY_MISSING');
    if (!apiKey.startsWith('s8k_sk_')) fail('V1_SECRET_KEY_REQUIRED');
    const catalogue = await api('list_models', '/models');
    if (!Array.isArray(catalogue.data)) fail('INVALID_MODEL_LIST');
    report.models = catalogue.data.map(model => ({ id: token(model.id), modality: token(model.modality), status: token(model.status) }));
    const select = (modality, preferred) => {
      const active = report.models.filter(model => model.modality === modality && model.status === 'active' && model.id);
      return active.find(model => model.id === preferred)?.id || active[0]?.id;
    };
    const generationModel = select('slg', 'slg.3.md');
    const translationModel = report.models.find(model => model.modality === 'slr' && model.status === 'active' && model.id === 'iris.5.glance')?.id
      || report.models.find(model => model.modality === 'slr' && model.status === 'active' && model.id?.startsWith('iris.5.'))?.id;
    if (!generationModel || !translationModel) fail('REQUIRED_MODEL_UNAVAILABLE');
    report.generation = { requestedModel: generationModel };
    const generated = await finish('generations', await api('create_generation', '/sign/generations', {
      model: generationModel, input: { text: PHRASE }, avatar: 'default-female',
    }), report.generation);

    // Download once without the API key. Signed URLs are never saved or logged.
    const url = new URL(generated.output?.url);
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) fail('INVALID_VIDEO_URL');
    const then = performance.now();
    const event = { stage: 'download_avatar', method: 'GET' };
    let bytes;
    try {
      report.downloadCalls++;
      const response = await fetchImpl(url.href, { redirect: 'error', signal: AbortSignal.timeout(30_000) });
      event.httpStatus = response.status;
      if (!response.ok) fail(`HTTP_${response.status}`);
      bytes = await readLimited(response, MAX_VIDEO_BYTES);
      if (bytes.length < 12 || bytes.toString('ascii', 4, 8) !== 'ftyp') fail('INVALID_MP4');
      await saveVideo(bytes);
      report.video = { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
      if (Number.isFinite(generated.output?.duration_sec)) report.video.durationSeconds = generated.output.duration_sec;
    } catch (error) {
      event.errorCode = codeOf(error);
      fail(event.errorCode);
    } finally {
      event.elapsedMs = Math.round(performance.now() - then);
      report.calls.push(event);
      onStep(event);
    }
    // A generation's output.file_id is not accepted as an input file (real trial: 404).
    // Upload these exact generated bytes, purpose first, then wait for validation.
    const form = new FormData();
    form.append('purpose', 'input');
    form.append('file', new Blob([bytes], { type: 'video/mp4' }), 'iris5-avatar.mp4');
    let uploaded = await api('upload_avatar', '/files', form);
    const validFile = () => /^[A-Za-z0-9_-]{1,160}$/.test(uploaded?.id || '');
    if (uploaded.status === 'processing' && validFile()) {
      await sleep(3000);
      uploaded = await api('poll_uploaded_file', `/files/${encodeURIComponent(uploaded.id)}`);
    }
    report.upload = { status: ['processing', 'ready', 'rejected'].includes(uploaded.status) ? uploaded.status : 'unknown' };
    if (!validFile() || uploaded.status !== 'ready') fail('FILE_NOT_READY');
    report.translation = { requestedModel: translationModel };
    const translated = await finish('translations', await api('create_translation', '/sign/translations', {
      model: translationModel, input: { file_id: uploaded.id }, response_format: 'json',
    }), report.translation);
    if (typeof translated.text !== 'string' || !translated.text.trim() || translated.text.length > 12_000) fail('EMPTY_OR_INVALID_TEXT');
    report.translation.text = translated.text;
    report.outcome = 'completed';
  } catch (error) { report.errorCode = codeOf(error); }
  report.elapsedMs = Math.round(performance.now() - started);
  // Last line of defence against a remote service reflecting the key in any field.
  return apiKey ? JSON.parse(JSON.stringify(report).replaceAll(apiKey, '[redacted]')) : report;
}

async function main() {
  if (path.resolve(process.cwd()) !== ROOT) fail('WRONG_WORKSPACE');
  if (process.argv.length !== 3 || process.argv[2] !== '--run') {
    console.log('Usage: node scripts/iris5-api-trial.mjs --run');
    console.log('Uses the existing Sign-Speak key: at most one avatar and one recognition job. No automatic retry or purchase.');
    return;
  }
  execFileSync('git', ['check-ignore', '--quiet', '.env'], { cwd: ROOT, stdio: 'ignore' });
  let apiKey = '';
  try { apiKey = parseEnv(await fs.readFile(path.join(ROOT, '.env'), 'utf8')).SIGN_SPEAK_API_KEY?.trim() || ''; }
  catch (error) { if (error.code !== 'ENOENT') fail('ENV_READ_FAILED'); }
  const directory = path.join(ROOT, '_tmp', 'iris5', `${new Date().toISOString().replaceAll(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`);
  await fs.mkdir(directory, { recursive: true });
  const report = await runTrial({ apiKey,
    saveVideo: bytes => fs.writeFile(path.join(directory, 'avatar.mp4'), bytes, { flag: 'wx' }),
    onStep: event => console.log(`${event.stage}: ${event.httpStatus || event.errorCode} (${event.elapsedMs} ms)`),
  });
  await fs.writeFile(path.join(directory, 'result.json'), `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
  console.log(`IRIS5_${report.outcome.toUpperCase()}${report.errorCode ? ` ${report.errorCode}` : ''}`);
  console.log(`Evidence: ${path.relative(ROOT, directory).replaceAll('\\', '/')}/result.json`);
  if (report.outcome !== 'completed') process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(token(error?.code) || 'IRIS5_PREFLIGHT_FAILED'); process.exitCode = 1; });
}
