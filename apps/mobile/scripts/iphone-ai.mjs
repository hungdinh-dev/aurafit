import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createBridge } from './local-ai.mjs';
import { pairing, receiver, sendMessage } from '../src/features/ai/relay.mjs';

const folder = join(homedir(), '.aurafit');
const file = join(folder, 'pairing.txt');
await mkdir(folder, { recursive:true, mode:0o700 });
if (process.argv.includes('--code')) {
  console.log((await readFile(file,'utf8')).trim());
  process.exit(0);
}
const localSecret = randomBytes(24).toString('hex');
const bridge = createBridge(localSecret);
await new Promise(resolve => bridge.listen(48731, '127.0.0.1', resolve));
let pin;
try {
  pin = (await readFile(file,'utf8')).trim();
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
}
if (!pin || process.argv.includes('--rotate')) {
  pin = randomBytes(12).toString('hex');
  await writeFile(file, pin, { mode:0o600 });
}
const { topic, key } = await pairing(pin);
const client = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  { auth:{ persistSession:false, autoRefreshToken:false, detectSessionInUrl:false } });
const channel = client.channel(topic, { config:{ broadcast:{ ack:true } } });
const challenges = new Map();
channel.on('broadcast', { event:'ask' }, receiver(key, 'ask', async ({ requestId, input }) => {
  if (typeof requestId !== 'string' || requestId.length !== 36) return;
  const reply = (status, data = {}) => sendMessage(channel, key, 'reply', { requestId, status, data });
  for (const [id, until] of challenges) if (until < Date.now()) challenges.delete(id);
  if (!input) {
    if (challenges.size >= 5) return;
    challenges.set(requestId, Date.now() + 45000);
    return reply(100);
  }
  if (!challenges.delete(requestId)) return;
  const res = await fetch('http://127.0.0.1:48731/ask', {
    method:'POST', headers:{ origin:'http://localhost:8092', authorization:'Bearer ' + localSecret,
      'content-type':'application/json' }, body:JSON.stringify(input),
  });
  await reply(res.status, await res.json());
})).subscribe(status => console.log('AuraFit iPhone:', status));
