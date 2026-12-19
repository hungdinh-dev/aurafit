#!/usr/bin/env node
/**
 * Makes the VAPID key pair of Web Push (NTF-03, RFC 8292): one P-256 key pair, made once per
 * environment. No account, certificate or review at Apple / Google is involved – the public key
 * identifies this server to their push services, the private key signs each request.
 *
 *   node supabase/scripts/generate-vapid-keys.mjs            → prints both keys once
 *   node supabase/scripts/generate-vapid-keys.mjs --out FILE → writes them to FILE (keep it out of git)
 *
 * Where they go (supabase/README.md §5b):
 *   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT → Supabase Edge Function secrets
 *   EXPO_PUBLIC_VAPID_PUBLIC_KEY (the same public key)  → apps/mobile/.env and Cloudflare Pages
 *
 * The private key is a secret: never commit it, never paste it into a chat or a ticket. Replacing
 * the pair later makes every registered device subscribe again (the app does that at its next start).
 */
import { generateKeyPairSync } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pub = publicKey.export({ format: 'jwk' });
const priv = privateKey.export({ format: 'jwk' });
const bytes = (value) => Buffer.from(value, 'base64url');

// Public key: uncompressed point 0x04 || X || Y (65 bytes → 87 chars). Private key: d (32 bytes → 43 chars).
const vapidPublic = Buffer.concat([Buffer.from([4]), bytes(pub.x), bytes(pub.y)]).toString('base64url');
const vapidPrivate = bytes(priv.d).toString('base64url');

const text = [
  '# Supabase → Project Settings → Edge Functions → Secrets',
  `VAPID_PUBLIC_KEY=${vapidPublic}`,
  `VAPID_PRIVATE_KEY=${vapidPrivate}`,
  '# A contact the push services can reach: mailto:someone@your-domain or an https:// URL',
  'VAPID_SUBJECT=mailto:CHANGE-ME@example.com',
  '',
  '# apps/mobile/.env and Cloudflare Pages → Settings → Variables (Production and Preview)',
  `EXPO_PUBLIC_VAPID_PUBLIC_KEY=${vapidPublic}`,
  '',
].join('\n');

const outIdx = process.argv.indexOf('--out');
if (outIdx > 0 && process.argv[outIdx + 1]) {
  writeFileSync(process.argv[outIdx + 1], text, { mode: 0o600, flag: 'wx' });
  console.log(`VAPID keys written to ${process.argv[outIdx + 1]} – keep that file out of git and delete it once the secrets are set.`);
} else {
  console.log(text);
}
