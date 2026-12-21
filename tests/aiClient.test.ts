import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAiClient } from '../src/services/aiClient';
import { AI_PROVIDER } from '../src/services/aiRequest';

const base = 'https://worker.example';
const input = { question: 'Hva betyr skiltet?' };
const user = 'user-id-not-for-network';
const signal = new AbortController().signal;
const response = { answer: 'Kontroller skiltene.', confidence: 'high', parkingIds: [], signCode: '372' };

test('a legacy Worker, invalid URL, wrong provider or interrupted check never receives the message', async t => {
  const calls: RequestInit[] = [];
  const controller = new AbortController();
  const mock = t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    calls.push(init);
    if (calls.length === 1) return new Response(null, { status: 405 });
    if (calls.length === 2) return Response.json({ provider: 'other' });
    controller.abort();
    return Response.json({ provider: AI_PROVIDER });
  });
  for (const origin of [undefined, 'bad:url', 'http://worker.example', 'https://u:p@worker.example']) {
    await assert.rejects(createAiClient(origin)(input, user, signal));
  }
  assert.equal(mock.mock.callCount(), 0);
  const ask = createAiClient(base);
  for (let i = 0; i < 3; i++) await assert.rejects(ask(input, user, controller.signal));
  assert.deepEqual(calls.map(c => [c.method, c.body]), Array(3).fill(['GET', undefined]));
});

test('only the versioned route receives approved content and local rate limits expire', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 100_000 });
  const requests: [string, RequestInit][] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    requests.push([url, init]);
    return Response.json(init.method === 'GET' ? { provider: AI_PROVIDER } : response);
  });
  const ask = createAiClient(base + '/');
  for (let i = 0; i < 5; i++) assert.deepEqual(await ask(input, user, signal), response);
  await assert.rejects(ask(input, user, signal), /ett minutt/);
  assert.equal(requests.length, 10);
  await ask(input, undefined, signal);
  t.mock.timers.tick(60_000);
  await ask(input, user, signal);
  assert.equal(requests.length, 14);
  for (const [url, init] of requests) {
    assert.equal(url, base + '/v2/ask');
    assert.equal(init.redirect, 'error');
    assert.ok(!JSON.stringify(init).includes(user));
    if (init.method === 'POST') {
      assert.deepEqual(JSON.parse(String(init.body)), { provider: 'cloudflare-gemma-4', input });
    } else assert.equal(init.body, undefined);
  }
});

test('quota failures keep the server message and make no fallback call', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) =>
    init.method === 'GET' ? Response.json({ provider: AI_PROVIDER })
      : Response.json({ error: 'Dagens gratis AI-kvote er brukt opp.' }, { status: 429 }));
  await assert.rejects(createAiClient(base)(input, user, signal), /gratis AI-kvote/);
  assert.equal(mock.mock.callCount(), 2);
});

test('generated screens and camera permissions consistently describe the actual recipient', () => {
  const { html } = JSON.parse(readFileSync(new URL('../src/design/document.json', import.meta.url), 'utf8'));
  const config = readFileSync(new URL('../app.json', import.meta.url), 'utf8');
  assert.equal(html, readFileSync(new URL('../assets/design/parksmart.html', import.meta.url), 'utf8'));
  assert.match(html, /Dele med Cloudflare\?/);
  assert.ok(html.includes("provider: '" + AI_PROVIDER + "'"));
  assert.match(config, /Cloudflare.*Gemma 4/);
  assert.doesNotMatch(html + config, /gemini|generativelanguage\.googleapis\.com/i);
});
