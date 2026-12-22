import test from 'node:test';
import assert from 'node:assert/strict';
import { createBridge } from './local-ai.mjs';

const image = { task: 'body', photo: '/9j/AA==' };
const result = { weightKg: 71.2, muscleKg: null, fatPercent: 18 };
async function setup(t, provider) {
  let clock = 0;
  const server = createBridge('test', provider, () => clock);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const send = (data = image, headers = {}) => fetch('http://127.0.0.1:' + server.address().port + '/ask', {
    method: 'POST', headers: {
      origin: 'http://localhost:8081',
      authorization: 'Bearer test', 'content-type': 'application/json', ...headers,
    }, body: JSON.stringify(data),
  });
  return { send, advance: ms => { clock += ms; } };
}

test('rejects unauthorized callers, malformed data and oversized images before inference', async t => {
  let calls = 0;
  const { send } = await setup(t, () => { calls++; });
  assert.equal((await send(image, { origin: 'http://localhost:8081.evil' })).status, 403);
  assert.equal((await send(image, { authorization: 'Bearer wrong' })).status, 403);
  assert.equal((await send({ ...image, extra: 'unexpected' })).status, 400);
  assert.equal((await send({ task: 'coach', question: 'x'.repeat(401) })).status, 400);
  assert.equal((await send({ ...image, photo: 'x'.repeat(2200000) })).status, 413);
  assert.equal(calls, 0);
});

test('validates output and deduplicates without charging a second call', async t => {
  let calls = 0;
  const { send, advance } = await setup(t, () => ++calls === 1 ? result : { ...result, weightKg: 900 });
  assert.deepEqual(await (await send()).json(), result);
  assert.deepEqual(await (await send()).json(), result);
  assert.equal(calls, 1);
  assert.equal((await send({ ...image, task: 'food' })).status, 429);
  advance(300001);
  assert.equal((await send()).status, 502);
});
test('enforces rolling quotas including failed calls', async t => {
  const { send, advance } = await setup(t, () => { throw Error(); });
  for (let hour = 0; hour < 4; hour++) {
    for (let i = 0; i < 5; i++) {
      assert.equal((await send()).status, 502);
      advance(15000);
    }
    assert.equal((await send()).status, 429);
    advance(3600000);
  }
  assert.equal((await send()).status, 429);
  advance(86400000);
  assert.equal((await send()).status, 502);
});
test('food and coaching requests use distinct response contracts', async t => {
  const item = { name: 'Rice', grams: 100, kcal: 130, protein_g: 3, carb_g: 28, fat_g: 0, sugar_g: 0 };
  const { send, advance } = await setup(t, data => data.task === 'food' ? { items: [item] } : { answer: 'OK' });
  assert.deepEqual(await (await send({ ...image, task: 'food' })).json(), { items: [item] });
  advance(15001);
  assert.deepEqual(await (await send({ task: 'coach', question: 'Lunch?', goal: null,
    target: item, remaining: item, slot: 'lunch' })).json(), { answer: 'OK' });
});
