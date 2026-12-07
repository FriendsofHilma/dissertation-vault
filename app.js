(() => {
  const $ = (id) => document.getElementById(id);
  const state = { payload: null, hits: [] };

  function setMsg(text, bad=false) {
    const el = $('loginMsg');
    el.textContent = text;
    el.style.color = bad ? '#8a1f1f' : '';
  }
  function esc(s) { return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
  function norm(s) { return String(s || '').replace(/\s+/g,' ').trim(); }
  function b64ToBytes(b64) { const bin = atob(b64); const out = new Uint8Array(bin.length); for (let i=0;i<bin.length;i++) out[i]=bin.charCodeAt(i); return out; }

  async function deriveKey(password, saltB64, iterations) {
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name:'PBKDF2', salt: b64ToBytes(saltB64), iterations, hash:'SHA-256' },
      baseKey,
      { name:'AES-GCM', length:256 },
      false,
      ['decrypt']
    );
  }

  async function decryptPayload(blob, password) {
    const key = await deriveKey(password, blob.kdf.salt_b64, blob.kdf.iterations);
    const plainBuf = await crypto.subtle.decrypt(
      { name:'AES-GCM', iv: b64ToBytes(blob.cipher.nonce_b64) },
      key,
      b64ToBytes(blob.ciphertext_b64)
    );
    return JSON.parse(new TextDecoder().decode(new Uint8Array(plainBuf)));
  }

  function score(text, q) {
    const t = String(text || '').toLowerCase();
    let s = 0;
    for (const term of q.toLowerCase().match(/\p{L}[\p{L}\p{N}_-]{1,}/gu) || []) {
      let idx = 0;
      while (true) { idx = t.indexOf(term, idx); if (idx === -1) break; s++; idx += term.length; }
    }
    return s;
  }

  function showPage(pageNo) {
    const page = (state.payload.pages || []).find(p => Number(p.page_no) === Number(pageNo));
    $('pageTitle').textContent = `Sida ${pageNo}`;
    $('pageMeta').textContent = page ? `Citat: Rachel Villari dissertation p.${pageNo}` : 'Sidan hittades inte.';
    $('pageText').textContent = page ? (page.text || '') : '';
  }

  function renderResults(hits) {
    const el = $('results');
    if (!hits.length) { el.innerHTML = '<div class="muted">Inga träffar.</div>'; return; }
    el.innerHTML = hits.map((h, i) => `
      <div class="hit" data-i="${i}">
        <div class="title">${esc(h.citation)} <span class="muted">(score ${h.score})</span></div>
        <div class="snip">${esc(h.snippet)}</div>
      </div>`).join('');
    el.querySelectorAll('.hit').forEach(node => node.addEventListener('click', () => {
      const h = hits[Number(node.dataset.i)];
      if (h && h.page_no != null) showPage(h.page_no);
    }));
  }

  function search() {
    const q = $('q').value.trim();
    if (!q || !state.payload) { renderResults([]); return; }
    const scope = document.querySelector('input[name="scope"]:checked')?.value || 'chunks';
    const src = scope === 'pages' ? (state.payload.pages || []) : (state.payload.chunks || []);
    const hits = [];
    for (const item of src) {
      const text = String(item.text || '');
      const s = score(text, q);
      if (s <= 0) continue;
      const n = norm(text);
      const terms = q.toLowerCase().match(/\p{L}[\p{L}\p{N}_-]{1,}/gu) || [];
      let pos = 0;
      for (const t of terms) { const p = n.toLowerCase().indexOf(t); if (p >= 0) { pos = p; break; } }
      const start = Math.max(0, pos - 140);
      const end = Math.min(n.length, pos + 320);
      const pageNo = item.page_no ?? item.page ?? null;
      hits.push({
        score: s,
        page_no: pageNo,
        citation: pageNo != null ? `Rachel Villari dissertation p.${pageNo}` : 'Rachel Villari dissertation',
        snippet: (start>0?'... ':'') + n.slice(start,end) + (end<n.length?' ...':'')
      });
    }
    hits.sort((a,b) => b.score - a.score || (a.page_no||99999)-(b.page_no||99999));
    state.hits = hits.slice(0, 30);
    renderResults(state.hits);
    if (state.hits[0] && state.hits[0].page_no != null) showPage(state.hits[0].page_no);
  }

  function lock() {
    state.payload = null;
    state.hits = [];
    $('appView').classList.add('hidden');
    $('loginView').classList.remove('hidden');
    $('password').value = '';
    $('q').value = '';
    $('results').innerHTML = '<div class="muted">Sök för att se träffar.</div>';
    $('pageText').textContent = '';
    $('pageMeta').textContent = 'Välj en träff.';
    setMsg('Låst.');
  }

  async function unlock(ev) {
    ev.preventDefault();
    const password = $('password').value;
    if (!password) return;
    setMsg('Läser krypterad fil...');
    try {
      const res = await fetch('data.enc.json', { cache: 'no-store' });
      if (!res.ok) throw new Error(`Kunde inte läsa data.enc.json (${res.status})`);
      const blob = await res.json();
      setMsg('Dekrypterar lokalt...');
      const payload = await decryptPayload(blob, password);
      state.payload = payload;
      $('docTitle').textContent = payload.title || 'Avhandling';
      $('stats').textContent = `${(payload.pages||[]).length} sidor · ${(payload.chunks||[]).length} chunks · ${(payload.figures||[]).length} figurer`;
      $('loginView').classList.add('hidden');
      $('appView').classList.remove('hidden');
      setMsg('Upplåst.');
      $('q').focus();
    } catch (err) {
      console.error(err);
      setMsg('Fel lösenord eller skadad fil.', true);
    }
  }

  $('loginForm').addEventListener('submit', unlock);
  $('searchBtn').addEventListener('click', search);
  $('q').addEventListener('keydown', (e) => { if (e.key === 'Enter') search(); });
  $('lockBtn').addEventListener('click', lock);
})();
