import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { approvedAiRequest } from '../src/services/aiRequest';

const consent = { provider: 'cloudflare-gemma-4', requestId: 'q1', approved: true };
const question = 'Når gjelder regelen?';
const request = {
  question, requestId: 'q1', latitude: 59.91, longitude: 10.75,
  history: [{ role: 'user', text: 'Hei', uid: 'private' }],
  parking: [{ id: 'p1', address: 'Storgata', center: [59.91, 10.75], latitude: 59.91 }],
};

test('The network boundary rejects missing, declined or mismatched or outdated consent', () => {
  assert.equal(approvedAiRequest(request), null);
  for (const change of [{ approved: false }, { provider: 'other' }, { provider: 'google-gemini' }, { requestId: 'q2' }]) {
    assert.equal(approvedAiRequest({ ...request, consent: { ...consent, ...change } }), null);
  }
});

test('Only independently selected context is included, never device coordinates', () => {
  assert.deepEqual(approvedAiRequest({ ...request, consent }), { question });
  assert.deepEqual(approvedAiRequest({ ...request, consent: { ...consent, history: true } }),
    { question, history: [{ role: 'user', text: 'Hei' }] });
  assert.deepEqual(approvedAiRequest({ ...request, consent: { ...consent, parking: true } }),
    { question, parking: [{ id: 'p1', address: 'Storgata' }] });
});

test('A sign photo requires photo consent and never includes history or nearby places', () => {
  const imageDataUrl = 'data:image/jpeg;base64,/9j/2Q==';
  assert.equal(approvedAiRequest({ ...request, imageDataUrl, consent }), null);
  const all = { ...consent, photo: true, history: true, parking: true };
  assert.deepEqual(approvedAiRequest({ ...request, imageDataUrl, consent: all }), { question, imageDataUrl });
});

test('The scanner waits for confirmation. Cancel, Back and scripted clicks send nothing', async () => {
  const events = new Map<string, Record<string, (event: object) => void>>();
  const dialog = {
    open: false,
    showModal() { this.open = true; },
    close() { this.open = false; },
    querySelector: () => ({}),
  };
  function getElementById(id: string) {
    if (id === 'aiConsent') return Object.assign(dialog, { addEventListener() {} });
    return {
      addEventListener(event: string, callback: (event: object) => void) {
        const handlers = events.get(id) || {};
        handlers[event] = callback;
        events.set(id, handlers);
      },
      removeAttribute() {},
    };
  }
  const sent: unknown[] = [];
  const window = {
    ParkSmartNative: { receive: (_packet: unknown) => {} },
    scanAiPending: false,
  };
  runInNewContext(readFileSync(new URL('../src/design/ai.js', import.meta.url), 'utf8'), {
    window, document: { getElementById }, go() {}, nativeSend: (packet: unknown) => sent.push(packet),
    setTimeout: (callback: () => void) => callback(),
  });
  for (const back of [false, true]) {
    window.scanAiPending = true;
    window.ParkSmartNative.receive({ type: 'photo', target: 'ai', dataUrl: 'data:image/jpeg;base64,/9j/2Q==' });
    assert.equal(dialog.open, true);
    await events.get('aiConsentAllow')!.click({ isTrusted: false });
    assert.equal(dialog.open, true);
    if (back) window.ParkSmartNative.receive({ type: 'back' });
    else events.get('aiConsentCancel')!.click({});
    assert.equal(dialog.open, false);
    assert.equal(sent.length, 0);
  }
});
