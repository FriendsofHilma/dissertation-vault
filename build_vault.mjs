#!/usr/bin/env node
// Build encrypted static payload for dissertation vault (Node 18+ WebCrypto).
// Usage: node build_vault.mjs --password "..." --source ../knowledge/dissertation --out .
import fs from 'node:fs';
import path from 'node:path';
import { webcrypto } from 'node:crypto';

const crypto = webcrypto;

function arg(name, def=null) {
  const i = process.argv.indexOf(`--${name}`);
  if (i >= 0 && process.argv[i+1]) return process.argv[i+1];
  return def;
}
function loadJsonl(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file,'utf8').split(/\r?\n/).filter(Boolean).flatMap(line => {
    try { const o = JSON.parse(line); return o && typeof o === 'object' ? [o] : []; } catch { return []; }
  });
}
const password = arg('password');
const source = arg('source', '../knowledge/dissertation');
const out = arg('out', '.');
if (!password) { console.error('Missing --password'); process.exit(2); }

const pages = loadJsonl(path.join(source,'pages.jsonl')).map(p => ({page_no: p.page_no ?? p.page ?? p.page_number ?? null, text: p.text ?? p.content ?? ''}));
const chunks = loadJsonl(path.join(source,'chunks.jsonl')).map(c => ({chunk_id: c.chunk_id ?? c.id ?? null, page_no: c.page_no ?? c.start_page ?? c.page ?? null, text: c.text ?? c.content ?? ''}));
const figures = loadJsonl(path.join(source,'figures.jsonl')).map(f => ({figure_id: f.figure_id ?? f.id ?? null, page_no: f.page_no ?? f.page ?? null, caption: f.caption ?? f.text ?? ''}));
const payload = {version:1, title:'Rachel Villari Dissertation', pages, chunks, figures};
const plain = new TextEncoder().encode(JSON.stringify(payload));

const salt = crypto.getRandomValues(new Uint8Array(16));
const nonce = crypto.getRandomValues(new Uint8Array(12));
const baseKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey({name:'PBKDF2', salt, iterations:200000, hash:'SHA-256'}, baseKey, {name:'AES-GCM', length:256}, false, ['encrypt']);
const ct = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM', iv: nonce}, key, plain));

const blob = {
  version:1,
  kdf:{name:'PBKDF2-SHA256', iterations:200000, salt_b64: Buffer.from(salt).toString('base64')},
  cipher:{name:'AES-GCM', nonce_b64: Buffer.from(nonce).toString('base64')},
  ciphertext_b64: Buffer.from(ct).toString('base64')
};
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'data.enc.json'), JSON.stringify(blob));
console.log(JSON.stringify({ok:true,pages:pages.length,chunks:chunks.length,figures:figures.length,out:path.join(out,'data.enc.json')}));
