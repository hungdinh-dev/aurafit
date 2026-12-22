import assert from 'node:assert/strict';
import test from 'node:test';
import { pairing, receiver, sendMessage } from '../src/features/ai/relay.mjs';

test('encrypted photo survives reordered chunks, duplicates and replay', async () => {
  const { key, topic } = await pairing('0123456789abcdef12345678');
  const other = await pairing('000000000000000000000000');
  assert.notEqual(topic, other.topic);
  const frames = [];
  const channel = { send: async frame => { frames.push(frame); return 'ok'; } };
  const data = { input:{ task:'food', photo:'/9j/' + 'a'.repeat(2099996) } };
  await sendMessage(channel, key, 'ask', data);
  assert.equal(frames.length, 14);
  const received = [];
  const accept = receiver(key, 'ask', value => received.push(value));
  const wrong = receiver(other.key, 'ask', value => received.push(value));
  const reflection = receiver(key, 'reply', value => received.push(value));
  for (const frame of frames.reverse()) {
    assert.ok(JSON.stringify(frame).length < 250000);
    await wrong(frame);
    await reflection(frame);
    await accept({ payload:{ ...frame.payload, at:frame.payload.at + 1 } });
  }
  assert.equal(received.length, 0);
  for (const frame of frames) {
    await accept(frame);
    await accept(frame);
  }
  for (const frame of frames) await accept(frame);
  assert.deepEqual(received, [data]);
});
