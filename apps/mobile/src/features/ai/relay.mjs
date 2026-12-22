const encoder = new TextEncoder();
const decoder = new TextDecoder();
const chunkSize = 160000;
const encode = bytes => {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
};
const decode = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

// Separate topic discovery from message authentication. The random pairing code never leaves the devices.
export async function pairing(pin) {
  if (!/^[a-f0-9]{24}$/.test(pin)) throw Error('code');
  const digest = label => crypto.subtle.digest('SHA-256', encoder.encode('AuraFit/v1/' + label + '/' + pin));
  const topic = 'af-' + Array.from(new Uint8Array(await digest('room')), b => b.toString(16).padStart(2,'0')).join('');
  const key = await crypto.subtle.importKey('raw', await digest('key'), 'AES-GCM', false, ['encrypt','decrypt']);
  return { topic, key };
}

export async function sendMessage(channel, key, event, data) {
  const bytes = encoder.encode(JSON.stringify(data));
  const count = Math.ceil(bytes.length / chunkSize);
  if (count > 14) throw Error('size');
  const id = crypto.randomUUID();
  const at = Date.now();
  for (let i = 0; i < count; i++) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const additionalData = encoder.encode(JSON.stringify([event,id,at,i,count]));
    const encrypted = await crypto.subtle.encrypt({ name:'AES-GCM', iv, additionalData }, key,
      bytes.subarray(i * chunkSize, (i + 1) * chunkSize));
    const status = await channel.send({ type:'broadcast', event,
      payload:{ id, at, i, count, nonce:encode(iv), body:encode(new Uint8Array(encrypted)) } });
    if (status !== 'ok') throw Error('send');
  }
}

export function receiver(key, event, onMessage) {
  const pending = new Map();
  const seen = new Map();
  return async ({ payload }) => {
    try {
      const { id, at, i, count, nonce, body } = payload;
      if (typeof id !== 'string' || id.length !== 36 || !Number.isSafeInteger(at) ||
          Math.abs(Date.now() - at) > 120000 || !Number.isInteger(count) || count < 1 || count > 14 ||
          !Number.isInteger(i) || i < 0 || i >= count || nonce.length !== 16 || body.length > 214000) return;
      const additionalData = encoder.encode(JSON.stringify([event,id,at,i,count]));
      const bytes = await crypto.subtle.decrypt({ name:'AES-GCM', iv:decode(nonce), additionalData }, key, decode(body));
      for (const [k, until] of seen) if (until < Date.now()) seen.delete(k);
      for (const [k, part] of pending) if (part.until < Date.now()) pending.delete(k);
      if (seen.has(id) || (!pending.has(id) && pending.size >= 3)) return;
      const part = pending.get(id) ?? { parts:new Map(), until:Date.now()+30000 };
      pending.set(id, part);
      part.parts.set(i, new Uint8Array(bytes));
      if (part.parts.size !== count) return;
      pending.delete(id);
      seen.set(id, at + 120000);
      const full = new Uint8Array(count * chunkSize);
      for (const [index, chunk] of part.parts) full.set(chunk, index * chunkSize);
      const size = (count - 1) * chunkSize + part.parts.get(count - 1).length;
      await onMessage(JSON.parse(decoder.decode(full.subarray(0, size))));
    } catch { /* Ignore invalid or unauthenticated messages. */ }
  };
}

export async function askRemote(client, pin, input, signal) {
  const { topic, key } = await pairing(pin);
  const channel = client.channel(topic, { config:{ broadcast:{ ack:true } } });
  const requestId = crypto.randomUUID();
  let timer, cancel;
  try {
    return await new Promise((resolve, reject) => {
      cancel = () => reject(Error('offline'));
      if (signal.aborted) return cancel();
      signal.addEventListener('abort', cancel, { once:true });
      timer = setTimeout(cancel, 15000);
      let sent = false;
      channel.on('broadcast', { event:'reply' }, receiver(key, 'reply', async reply => {
        if (reply.requestId !== requestId) return;
        if (reply.status === 100 && !sent) {
          sent = true;
          clearTimeout(timer);
          timer = setTimeout(cancel, 115000);
          await sendMessage(channel, key, 'ask', { requestId, input }).catch(cancel);
        } else if (sent && reply.status >= 200) {
          resolve(new Response(JSON.stringify(reply.data), { status:reply.status }));
        }
      })).subscribe(status => {
        if (status === 'SUBSCRIBED' && !sent) sendMessage(channel, key, 'ask', { requestId }).catch(cancel);
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') cancel();
      });
    });
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
    await client.removeChannel(channel);
  }
}
