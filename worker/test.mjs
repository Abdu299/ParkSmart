import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from './src/index.js';

const url = 'https://worker.test/v2/ask';
const provider = 'cloudflare-gemma-4';
const question = 'Hva koster det her?';
const imageDataUrl = 'data:image/jpeg;base64,/9j/2Q==';
const answer = { answer: 'Kontroller skiltene.', parkingIds: [], confidence: 'high', signCode: '' };
const completion = data => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(data) } }] });
function fixture(result = completion(answer), allowed = true) {
  const calls = [], keys = [];
  const env = {
    AI_LIMIT: { async limit({ key }) { keys.push(key); return { success: allowed }; } },
    AI: { async run(model, args) {
      calls.push({ model, args });
      if (result instanceof Error) throw result;
      return result;
    } }
  };
  const post = (input, options = {}) => worker.fetch(new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1' },
    body: JSON.stringify({ provider, input }),
    ...options
  }), env);
  return { env, post, keys, calls };
}

test('Worker exposes only the new provider, preflight and capabilities never run AI', async () => {
  const { env, calls, keys } = fixture();
  const config = JSON.parse(readFileSync(new URL('wrangler.jsonc', import.meta.url), 'utf8'));
  assert.equal(config.ai.binding, 'AI');
  assert.equal(config.ratelimits[0].name, 'AI_LIMIT');
  const options = await worker.fetch(new Request(url, { method: 'OPTIONS' }), env);
  assert.equal(options.status, 204);
  assert.match(options.headers.get('access-control-allow-methods'), /POST/);
  const check = await worker.fetch(new Request(url), env);
  assert.deepEqual(await check.json(), { provider });
  assert.equal(check.headers.get('cache-control'), 'no-store');
  assert.equal((await worker.fetch(new Request(url), { AI: env.AI })).status, 503);
  assert.equal((await worker.fetch(new Request(url), { AI_LIMIT: env.AI_LIMIT })).status, 503);
  assert.equal((await worker.fetch(new Request(new URL('/', url), { method: 'POST' }), env)).status, 404);
  assert.deepEqual([calls.length, keys.length], [0, 0]);
});

test('exactly one Gemma call, no coordinates or account fields, only real parking IDs in distance order', async () => {
  const { calls, keys, post } = fixture(completion({ ...answer, parkingIds: ['d', 'c', 'fake', 'b', 'b', 'a'] }));
  const res = await post({
    question, latitude: 59.123456, uid: 'private', model: 'other', history: [{ role: 'user', text: 'Hei', uid: 'private' }],
    parking: ['a', 'b', 'c', 'd'].map(id => ({ id, name: 'Storgata', center: [59.123456, 10] }))
  });
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).parkingIds, ['a', 'b', 'c']);
  assert.deepEqual(keys, ['192.0.2.1']);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].model, '@cf/google/gemma-4-26b-a4b-it');
  const input = calls[0].args;
  assert.equal(input.store, false);
  assert.equal(input.chat_template_kwargs.enable_thinking, false);
  assert.equal(input.response_format.type, 'json_object');
  assert.equal(input.messages[0].role, 'system');
  assert.match(input.messages[1].content, /Storgata/);
  assert.match(input.messages[1].content, /Hei/);
  assert.doesNotMatch(JSON.stringify(input), /59\.123456|private|192\.0\.2\.1/);
});

test('photo is inline, not a remote URL, and strips history and parking in both directions', async () => {
  const { post, calls } = fixture(completion({ ...answer, signCode: '372', parkingIds: ['p1'] }));
  const r = await post({ question, imageDataUrl, parking: [{ id: 'p1' }], history: [{ role: 'user', text: 'privat' }] });
  assert.deepEqual(await r.json(), { ...answer, signCode: '372' });
  const content = calls[0].args.messages[1].content;
  assert.equal(content[0].type, 'text');
  assert.doesNotMatch(content[0].text, /p1|privat/);
  assert.deepEqual(content[1], { type: 'image_url', image_url: { url: imageDataUrl } });
});

test('uncertain or invalid sign codes cannot select a specific sign', async () => {
  for (const obj of [{ signCode: '372', confidence: 'low' }, { signCode: '372xx' }]) {
    const { post } = fixture({ response: { ...answer, ...obj } });
    assert.equal((await (await post({ question: 'Hva betyr skiltet?' })).json()).signCode, '');
  }
});

test('invalid, legacy, oversized and non-JPEG requests consume no quota', async () => {
  const { post, calls, keys } = fixture();
  for (const bad of [{}, { question: '  ' }, { question, imageDataUrl: 'https://example.test/a.jpg' },
    { question, imageDataUrl: 'data:image/jpeg;base64,abcd' }, { question, imageDataUrl: 8 }]) {
    assert.equal((await post(bad)).status, 400);
  }
  for (const body of ['{', 'null', JSON.stringify({ question }), JSON.stringify({ provider: 'other', input: { question } })]) {
    assert.equal((await post(null, { body })).status, 400);
  }
  assert.equal((await post({ question }, { headers: { 'content-type': 'text/plain' } })).status, 415);
  assert.equal((await post(null, { body: ' '.repeat(5_000_001) })).status, 413);
  assert.deepEqual([keys.length, calls.length], [0, 0]);
});

test('burst limit blocks inference, including for guests', async () => {
  const { post, calls } = fixture(null, false);
  const res = await post({ question });
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('retry-after'), '60');
  assert.equal((await res.json()).code, 'rate_limit');
  assert.equal(calls.length, 0);
});

test('daily exhaustion differs from busy, never retries, upgrades or sends backend details', async () => {
  for (const [error, code] of [
    [new Error('AiError: 3036: allocation exceeded: secret'), 'daily_quota'],
    [Object.assign(new Error('secret'), { internalCode: 3036 }), 'daily_quota'],
    [new Error('3040: capacity temporarily exceeded: secret'), 'busy'],
    [Object.assign(new Error('secret'), { status: 429 }), 'busy'],
    [new Error('5035: Paid plan required: secret'), undefined],
    [new Error('secret'), undefined],
  ]) {
    const { post, calls } = fixture(error);
    const res = await post({ question });
    assert.equal(res.status, code ? 429 : 503);
    const body = await res.json();
    assert.equal(body.code, code);
    assert.doesNotMatch(body.error, /secret|Paid/);
    assert.equal(calls.length, 1);
  }
});

test('missing, malformed and truncated completions fail without a second call', async () => {
  for (const bad of [{}, { response: 'not-json' }, completion({ answer: ' ' }),
    { choices: [{ finish_reason: 'length', message: { content: JSON.stringify(answer) } }] }]) {
    const { post, calls } = fixture(bad);
    assert.equal((await post({ question })).status, 502);
    assert.equal(calls.length, 1);
  }
});
