import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import WebSocket from 'ws';
import { createInbox, createVoice } from '../server/http.js';
import { scenarios } from '../server/scenarios.js';
import { simulate } from '../server/simulate.js';
import { createStore } from '../server/store.js';
import { signTwilio, verifyTwilio } from '../server/twilio.js';

test('Twilio documented HMAC fixture and tamper detection', () => {
  const url = 'https://example.com/myapp.php?foo=1&bar=2';
  const form = new URLSearchParams({
    CallSid: 'CA1234567890ABCDE', Caller: '+14158675310', Digits: '1234',
    From: '+14158675310', To: '+18005551212'
  });
  const signature = 'L/OH5YylLD5NRKLltdqwSvS0BnU=';
  assert.equal(signTwilio('12345', url, form), signature);
  assert.equal(verifyTwilio('12345', url, signature, form), true);
  assert.equal(verifyTwilio('12345', url + 'x', signature, form), false);
  assert.equal(verifyTwilio('12345', url, undefined, form), false);
  form.set('Digits', '5678');
  assert.equal(verifyTwilio('12345', url, signature, form), false);
});

function testStore(t, ...args) {
  const directory = mkdtempSync(resolve('.test-data-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return { directory, store: createStore(directory, ...args) };
}

async function listen(t, server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return 'http://127.0.0.1:' + server.address().port;
}

test('store persists only structured fields and purges at retention cutoff', t => {
  const lead = simulate(scenarios[0]).leads[0];
  let clock = Date.parse(lead.confirmedAt);
  const { directory, store } = testStore(t, 1, () => clock);
  store.save(lead);
  const files = readdirSync(directory);
  assert.deepEqual(files, [lead.id + '.json']);
  assert.deepEqual(JSON.parse(readFileSync(resolve(directory, files[0]), 'utf8')), lead);
  assert.throws(() => store.save({ ...lead, transcript: 'sensitive raw utterance' }));
  clock += 86_400_000;
  assert.deepEqual(store.list(), []);
  assert.deepEqual(readdirSync(directory), []);
});

test('local inbox rules, deletion and cross-origin protection', async t => {
  const { store } = testStore(t);
  const lead = simulate(scenarios[0]).leads[0];
  store.save(lead);
  const origin = await listen(t, createInbox(store));
  assert.match(await (await fetch(origin)).text(), /Lead inbox/);
  assert.deepEqual((await (await fetch(origin + '/api/leads')).json()).leads, [lead]);
  const rules = { shootTypes: ['portrait'], minimumBand: '3k–5k' };
  const put = desiredOrigin => fetch(origin + '/api/rules', {
    method: 'PUT', headers: { origin: desiredOrigin, 'content-type': 'application/json' }, body: JSON.stringify(rules)
  });
  assert.equal((await put('https://other.example')).status, 403);
  assert.equal((await put(origin)).status, 200);
  assert.deepEqual((await (await fetch(origin + '/api/rules')).json()).rules, rules);
  const remove = (originHeader) => fetch(origin + '/api/leads/' + lead.id, { method: 'DELETE', headers: { origin: originHeader } });
  assert.equal((await remove('https://other.example')).status, 403);
  assert.equal((await remove(origin)).status, 204);
  assert.deepEqual(store.list(), []);
});

test('signed voice webhook, WebSocket turns, replay rejection and human callback route', { timeout: 6000 }, async t => {
  const { store } = testStore(t);
  const origin = 'https://voice.example.test';
  const token = 'test-only';
  const callSid = 'CA' + 'a'.repeat(32);
  const humanNumber = '+12025550121';
  const local = await listen(t, createVoice({ store, origin, token, humanNumber }));
  const post = (path, data, signed = true) => {
    const form = new URLSearchParams(data);
    return fetch(local + path, {
      method: 'POST', body: form,
      headers: { 'x-twilio-signature': signed ? signTwilio(token, origin + path, form) : 'bogus' }
    });
  };
  assert.equal((await post('/voice', { CallSid: callSid }, false)).status, 403);
  assert.equal((await fetch(local + '/api/leads')).status, 404);
  const twiml = await (await post('/voice', { CallSid: callSid, From: '+12025550199' })).text();
  assert.match(twiml, /AI receptionist[\s\S]*<Connect[\s\S]*May I proceed/);
  assert.doesNotMatch(twiml, /Record|12025550199/);
  const endpoint = twiml.match(/url="(wss:\/\/[^"]+)"/)[1];
  const address = local.replace('http:', 'ws:') + new URL(endpoint).pathname;
  const connect = signature => new WebSocket(address, { headers: { 'x-twilio-signature': signature } });
  const reject = async signature => {
    const ws = connect(signature);
    const [error] = await once(ws, 'error');
    assert.match(error.message, /403/);
  };
  await reject('bogus');
  const signature = signTwilio(token, endpoint);
  const ws = connect(signature);
  try {
    await once(ws, 'open');
    const setup = { type: 'setup', callSid };
    ws.send(JSON.stringify(setup));
    for (const event of scenarios[0].events.slice(0, -1)) {
      const next = once(ws, 'message');
      ws.send(JSON.stringify(event));
      const [raw] = await next;
      assert.equal(JSON.parse(raw).type, 'text');
    }
    assert.deepEqual(store.list(), []);
    const next = once(ws, 'message');
    ws.send(JSON.stringify(scenarios[0].events.at(-1)));
    const [raw] = await next;
    assert.deepEqual(JSON.parse(raw), { type: 'end', handoffData: '{"reason":"saved"}' });
    assert.equal(store.list().length, 1);
  } finally {
    ws.terminate();
  }
  await reject(signature);
  const callback = await post('/voice/finished', { HandoffData: '{"reason":"human"}' });
  assert.match(await callback.text(), /human callback[\s\S]*<Dial[^>]*>\+12025550121/);
  const unavailable = await post('/voice/desk', { DialCallStatus: 'no-answer' });
  assert.match(await unavailable.text(), /desk is unavailable/);
});
