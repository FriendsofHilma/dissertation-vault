# Dissertation Vault

Static, password-protected (client-side encrypted) reader for a dissertation corpus.

## What it does

- `build_vault.mjs` reads local `pages.jsonl` / `chunks.jsonl` / `figures.jsonl` and creates `data.enc.json`.
- Encryption: PBKDF2-SHA256 (200k iterations) + AES-256-GCM (WebCrypto).
- `index.html` shows a login/password form. After unlock, decryption happens locally in the browser and search runs locally.
- No server-side auth. No network API. Works as a static site.

## Important

- This is **client-side encryption**, not real server authentication.
- Do **not** publish the dissertation content unless you have the right to do so.
- Do **not** commit `data.enc.json` unless you intend to publish that encrypted content.
- Choose a strong password and share it through a safe channel.

## Build

```bash
node build_vault.mjs --password "STRONG_PASSWORD" --source ../knowledge/dissertation --out .
```

This creates `data.enc.json` locally.

## Run locally

Serve the folder with any static server, then open `index.html`:

```bash
python -m http.server 8000
# open http://localhost:8000/dissertation-vault/
```

## Files

- `index.html` – login + search UI
- `app.js` – decrypt/search logic
- `style.css` – styles
- `build_vault.mjs` – encrypts local dissertation data into `data.enc.json`
- `data.enc.json` – generated locally (ignored by git)