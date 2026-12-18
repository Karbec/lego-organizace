import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { LDrawLoader } from './vendor/LDrawLoader.js';
import { LDrawConditionalLineMaterial } from './vendor/LDrawConditionalLineMaterial.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

const $ = s => document.querySelector(s);

// ---------- jednoduché heslo (jen zábrana pro náhodné návštěvníky, ne zabezpečení dat) ----------
// SHA-256 ručně: crypto.subtle funguje jen přes HTTPS/localhost, ne na http hotspotu
function sha256(str) {
  const K = [], H = [], isPrime = n => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
  for (let n = 2, k = 0; k < 64; n++) if (isPrime(n)) { if (k < 8) H[k] = (Math.pow(n, 1 / 2) * 2 ** 32) | 0; K[k++] = (Math.pow(n, 1 / 3) * 2 ** 32) | 0; }
  const bytes = [...new TextEncoder().encode(str)], len = bytes.length * 8;
  bytes.push(0x80); while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i > 3 ? 0 : (len >>> (i * 8)) & 255);
  const ror = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < bytes.length; o += 64) {
    const w = [];
    for (let i = 0; i < 64; i++) {
      if (i < 16) w[i] = (bytes[o + i * 4] << 24) | (bytes[o + i * 4 + 1] << 16) | (bytes[o + i * 4 + 2] << 8) | bytes[o + i * 4 + 3];
      else { const a = w[i - 15], b = w[i - 2]; w[i] = (w[i - 16] + (ror(a, 7) ^ ror(a, 18) ^ (a >>> 3)) + w[i - 7] + (ror(b, 17) ^ ror(b, 19) ^ (b >>> 10))) | 0; }
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      [h, g, f, e, d, c, b, a] = [g, f, e, (d + t1) | 0, c, b, a, (t1 + t2) | 0];
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => H[i] = (H[i] + v) | 0);
  }
  return H.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
}
const PW_HASH = window.APP_CONFIG?.passwordHash, AUTH_KEY = 'lego-organizace-auth';
const authed = () => { try { return localStorage.getItem(AUTH_KEY) === PW_HASH; } catch { return false; } };
if (PW_HASH && !authed()) {
  $('#gate').hidden = false; $('#gatePw').focus();
  await new Promise(resolve => $('#gateForm').addEventListener('submit', e => {
    e.preventDefault();
    if (sha256('lego-organizace:' + $('#gatePw').value) === PW_HASH) {
      try { localStorage.setItem(AUTH_KEY, PW_HASH); } catch {}
      $('#gate').hidden = true; resolve();
    } else { $('#gateMsg').textContent = 'Špatné heslo.'; $('#gatePw').select(); }
  }));
}
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => (s ?? '').toString().replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const norm = s => (s || '').toString().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const cmp = (a, b) => a.localeCompare(b, 'cs', { numeric: true });
const ICON = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;

// ---------- barvy: LDraw tabulka + české názvy běžných barev ----------
const CZ_COLORS = { 0:'černá', 1:'modrá', 2:'zelená', 4:'červená', 14:'žlutá', 15:'bílá', 19:'béžová', 25:'oranžová',
  28:'tmavě béžová', 70:'hnědá', 71:'světle šedá', 72:'tmavě šedá', 80:'stříbrná', 27:'limetková', 22:'fialová',
  191:'jasně oranžová', 321:'tmavě azurová', 322:'azurová', 26:'purpurová', 85:'tmavě fialová', 47:'průhledná' };
const COLORS = Object.fromEntries(Object.entries(window.LDCOLORS).map(([k, [n, hex]]) => [k, [CZ_COLORS[k] || n, hex]]));
const PALETTE = [71, 72, 0, 15, 4, 1, 14, 2, 25, 19, 28, 321, 191, 27, 22, 70, 80].filter(c => COLORS[c]);

// ---------- data ----------
const PARTS = window.PARTS, SETS = window.SETS;
const CATS = Object.fromEntries(window.CATEGORIES);
const SETNAME = Object.fromEntries(SETS.map(s => [s.id, s.name]));
// české výrazy k anglickým názvům, aby šlo hledat česky
const CZ = [
  [/beam|liftarm/i,'nosník'],[/axle/i,'osa'],[/\bpin\b/i,'kolík čep'],[/gear/i,'ozubené kolo převod'],[/bevel/i,'kuželové'],
  [/worm/i,'šnek'],[/wheel|rim/i,'kolo disk'],[/tyre|tire/i,'pneumatika guma'],[/tread|chain/i,'pás řetěz'],[/panel|fairing/i,'panel kryt'],
  [/connector|joiner|block/i,'spojka blok'],[/bush/i,'průchodka'],[/turntable/i,'otočný stůl'],[/motor/i,'motor'],[/sensor/i,'senzor'],
  [/cable/i,'kabel'],[/pneumatic/i,'pneumatika vzduch'],[/cylinder/i,'válec'],[/shock absorber/i,'tlumič pružina'],[/steering/i,'řízení'],
  [/universal joint/i,'kardan kloub'],[/ball/i,'koule kloub'],[/differential/i,'diferenciál'],[/rack/i,'hřeben'],[/hose/i,'hadice'],
  [/bent/i,'lomený úhlový'],[/thin|0\.5/i,'tenký poloviční'],[/frame|open center/i,'rám'],[/triangle/i,'trojúhelník'],
  [/^brick/i,'kostka'],[/^plate/i,'deska destička'],[/^tile/i,'dlaždice'],[/^slope/i,'střecha šikmá'],[/minifig/i,'figurka'],
];
function indexPart(p) {
  p.title = p.name || p.en;
  const cz = CZ.filter(([rx]) => rx.test(p.en || '')).map(([, w]) => w).join(' ');
  p._s = norm([p.name, p.en, cz, p.part, p.bl, p.element, CATS[p.cat], COLORS[p.color]?.[0],
    Object.keys(p.sets).map(s => s + ' ' + SETNAME[s]).join(' ')].join(' '));
}
PARTS.forEach(indexPart);

// ---------- evidence: v prohlížeči + sdílená přes soukromý GitHub repozitář (nebo server.py doma) ----------
const LS = { items:'lego-organizace-v1', custom:'lego-organizace-custom-v1', meta:'lego-organizace-meta-v1', gh:'lego-organizace-github' };
const readLS = k => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch { return {}; } };
let store = readLS(LS.items), custom = readLS(LS.custom), meta = readLS(LS.meta), online = false;
meta.owned ??= Object.fromEntries(SETS.map(s => [s.id, s.owned]));
const saveLocal = () => { try { for (const [k, v] of [[LS.items, store], [LS.custom, custom], [LS.meta, meta]]) localStorage.setItem(k, JSON.stringify(v)); } catch {} };

// --- GitHub: evidence.json v soukromém repozitáři, přístup tokenem uloženým jen v tomto zařízení ---
let gh = readLS(LS.gh); // { repo: 'vlastnik/nazev', token }
const ghOn = () => !!(gh.repo && gh.token);
const ghState = { last: null, error: null, busy: false };
const pending = new Map(); // 'items:id' → { kind, id, value } – změny čekající na odeslání
let ghTimer = null;
const ghFetch = (url, opt = {}) => fetch('https://api.github.com/repos/' + gh.repo + url, { cache: 'no-store', ...opt,
  headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + gh.token, 'X-GitHub-Api-Version': '2022-11-28', ...(opt.headers || {}) } });
const ghError = st => ({ 401: 'neplatný nebo prošlý token', 403: 'token nemá právo zápisu (Contents: Read and write) nebo je vyčerpaný limit',
  404: 'repozitář nenalezen – zkontroluj název a že token má k němu přístup' })[st] || 'GitHub vrátil chybu ' + st;
const b64dec = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
function b64enc(str) {
  const b = new TextEncoder().encode(str); let bin = '';
  for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function ghRead() {
  const r = await ghFetch('/contents/evidence.json?t=' + Date.now());
  if (r.status === 404) {
    const repo = await ghFetch('');
    if (!repo.ok) throw new Error(ghError(repo.status));
    return { data: { items: {}, custom: {}, meta: {} }, sha: null }; // repozitář je, soubor ještě ne
  }
  if (!r.ok) throw new Error(ghError(r.status));
  const j = await r.json();
  const data = JSON.parse(b64dec(j.content) || '{}');
  for (const k of ['items', 'custom', 'meta']) data[k] ??= {};
  return { data, sha: j.sha };
}
async function ghWrite(data, sha, message) {
  const r = await ghFetch('/contents/evidence.json', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, content: b64enc(JSON.stringify(data, null, 1)), ...(sha ? { sha } : {}) }) });
  if (r.status === 409 || r.status === 422) return null; // mezitím zapsalo jiné zařízení
  if (!r.ok) throw new Error(ghError(r.status));
  return true;
}
function applyTo(data, entries) {
  for (const { kind, id, value } of entries) {
    if (kind === 'meta') { data.meta[id] = value; continue; }
    if (value == null) delete data[kind][id]; else data[kind][id] = value;
  }
}
function adopt(data) {
  store = data.items; custom = data.custom;
  if (data.meta?.owned) meta.owned = data.meta.owned;
  if (data.meta?.guide) meta.guide = data.meta.guide;
  applyTo({ items: store, custom, meta }, [...pending.values()]); // neodeslané změny zůstanou vidět
  saveLocal(); Object.values(custom).forEach(addCustom); byIdRefresh();
  if (!$('.modal.open')) render();
}
async function ghFlush() {
  if (!ghOn() || !pending.size) return;
  if (ghState.busy) { ghTimer = setTimeout(ghFlush, 800); return; }
  ghState.busy = true; renderSync();
  const batch = [...pending.entries()];
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const { data, sha } = await ghRead();
      applyTo(data, batch.map(([, e]) => e));
      const n = batch.length;
      if (await ghWrite(data, sha, `Evidence: ${n} ${n === 1 ? 'změna' : 'změn'} (${navigator.userAgent.includes('Mobile') ? 'telefon' : 'počítač'})`)) {
        for (const [k, e] of batch) if (pending.get(k) === e) pending.delete(k);
        ghState.last = new Date(); ghState.error = null;
        adopt(data);
        break;
      }
    }
  } catch (e) { ghState.error = e.message; ghTimer = setTimeout(ghFlush, 15000); }
  ghState.busy = false; renderSync();
  if (pending.size && !ghState.error) ghTimer = setTimeout(ghFlush, 1500);
}
async function ghPull() {
  if (!ghOn() || ghState.busy) return;
  if (pending.size) return ghFlush(); // odeslání si stejně načte nejnovější verzi
  try { adopt((await ghRead()).data); ghState.last = new Date(); ghState.error = null; }
  catch (e) { ghState.error = e.message; }
  renderSync();
}
async function ghConnect(repo, token) {
  const prev = gh; gh = { repo: repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, ''), token: token.trim() };
  try {
    const { data, sha } = await ghRead();
    const remoteEmpty = !Object.keys(data.items).length && !Object.keys(data.custom).length;
    if (remoteEmpty && (Object.keys(store).length || Object.keys(custom).length)) {
      // první připojení: nahraj evidenci z tohoto zařízení
      if (!await ghWrite({ items: store, custom, meta }, sha, 'Evidence: první nahrání')) throw new Error('konflikt při zápisu, zkus znovu');
    } else adopt(data);
    try { localStorage.setItem(LS.gh, JSON.stringify(gh)); } catch {}
    ghState.last = new Date(); ghState.error = null; renderSync();
    return true;
  } catch (e) { gh = prev; throw e; }
}
function ghDisconnect() { gh = {}; pending.clear(); try { localStorage.removeItem(LS.gh); } catch {} renderSync(); }
function renderSync() {
  const el = $('#syncState'); if (!el) return;
  const t = d => d.toLocaleTimeString('cs', { hour: '2-digit', minute: '2-digit' });
  el.textContent = !ghOn() ? (online ? ' · sdíleno přes server' : '')
    : ghState.error ? ' · synchronizace selhala' : ghState.busy || pending.size ? ' · ukládám…' : ghState.last ? ' · uloženo ' + t(ghState.last) : '';
  el.classList.toggle('err', !!(ghOn() && ghState.error));
  if ($('#moreDlg.open')) refreshGhBox();
}

// --- server.py doma (sdílení v místní síti), když GitHub není nastavený ---
const post = (kind, id, value) => online && fetch('api/' + kind, { method:'POST', headers:{ 'Content-Type':'application/json' },
  body: JSON.stringify({ id, value: value ?? null }) }).catch(() => {});
function queue(kind, id, value) {
  if (ghOn()) { pending.set(kind + ':' + id, { kind, id, value: value ?? null }); clearTimeout(ghTimer); ghTimer = setTimeout(ghFlush, 1500); renderSync(); }
  else post(kind, id, value);
}
const postTimers = {};
const saveItem = id => { saveLocal(); clearTimeout(postTimers[id]); postTimers[id] = setTimeout(() => queue('items', id, store[id]), 400); };
const saveMeta = () => { saveLocal(); queue('meta', 'owned', meta.owned); };
async function saveAll() {
  saveLocal();
  if (ghOn()) { try { const { sha } = await ghRead(); await ghWrite({ items: store, custom, meta }, sha, 'Evidence: import ze souboru'); } catch (e) { ghState.error = e.message; } renderSync(); }
  else if (online) fetch('api/store', { method:'PUT', body: JSON.stringify({ items:store, custom, meta }) }).catch(() => {});
}
async function sync() {
  // server.py běží? (zpětná vazba, záložní rozpoznávání, sdílení doma)
  try {
    const r = await fetch('api/store', { cache:'no-store' });
    if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) throw 0;
    const d = await r.json();
    const first = !online; online = true;
    if (!ghOn()) {
      if (first && !Object.keys(d.items).length && !Object.keys(d.custom).length && (Object.keys(store).length || Object.keys(custom).length)) { saveAll(); return; }
      store = d.items; custom = d.custom;
      if (d.meta?.owned) meta.owned = d.meta.owned;
      if (d.meta?.guide) meta.guide = d.meta.guide;
      saveLocal(); Object.values(custom).forEach(addCustom);
      if (!$('.modal.open')) render();
    }
  } catch { online = false; }
  if (ghOn()) await ghPull();
  renderSync();
}
const rec = p => store[p.id] || {};
const setQty = p => Object.entries(p.sets).reduce((s, [id, n]) => s + n * (meta.owned[id] || 0), 0);
const qtyOf = p => rec(p).qty ?? setQty(p);

// vlastní dílky přidané z rozpoznání (mimo katalog) – mají jen obrázek, ne 3D
function addCustom(c) {
  if (PARTS.some(p => p.id === c.id)) return;
  const p = { ...c, sets:{}, color: c.color ?? 71, part: null, custom: true };
  indexPart(p); PARTS.push(p);
}
Object.values(custom).forEach(addCustom);

// ---------- filtry ----------
const state = { q:'', src:'vse', cat:'', sort:'cat', limit:80 };
// ---------- hlídání minima ----------
const isLow = p => rec(p).min > 0 && qtyOf(p) < rec(p).min;
const missing = p => Math.max(0, (rec(p).min || 0) - qtyOf(p));
function srcOptions() {
  const low = PARTS.filter(isLow).length;
  const o = [['vse','Vše'], ['mam','Co mám'], ['bez','Bez krabičky'], ['low', `Doobjednat (${low})`]];
  for (const s of SETS) o.push(['set:' + s.id, (s.fll ? 'FLL ' + s.season + ' – ' : '') + s.name + (meta.owned[s.id] ? ` (${meta.owned[s.id]}×)` : '')]);
  o.push(['technic','Technic katalog'], ['vlastni','Vlastní (z rozpoznání)']);
  return o;
}
function matchSrc(p) {
  const s = state.src;
  if (s === 'mam') return qtyOf(p) > 0;
  if (s === 'bez') return qtyOf(p) > 0 && !rec(p).loc;
  if (s === 'low') return isLow(p);
  if (s.startsWith('set:')) return !!p.sets[s.slice(4)];
  if (s === 'technic') return p.id.startsWith('ld-');
  if (s === 'vlastni') return !!p.custom;
  return true;
}
function filtered() {
  const terms = norm(state.q).split(/\s+/).filter(Boolean);
  const list = PARTS.filter(p => {
    if (!matchSrc(p) || (state.cat && p.cat !== state.cat)) return false;
    if (!terms.length) return true;
    const hay = p._s + ' ' + norm(rec(p).loc) + ' ' + norm(rec(p).note);
    // čísla hledáme od začátku slova, aby „15“ nenašlo element 4153718
    return terms.every(t => /^\d+$/.test(t) ? (' ' + hay.replace(/[^a-z0-9]+/g, ' ')).includes(' ' + t) : hay.includes(t));
  });
  const order = window.CATEGORIES.map(c => c[0]);
  const by = {
    cat: (a, b) => (qtyOf(b) > 0) - (qtyOf(a) > 0) || order.indexOf(a.cat) - order.indexOf(b.cat) || cmp(a.title, b.title),
    name: (a, b) => cmp(a.title, b.title),
    qty: (a, b) => qtyOf(b) - qtyOf(a) || cmp(a.title, b.title),
    loc: (a, b) => cmp(rec(a).loc || '~', rec(b).loc || '~') || cmp(a.title, b.title),
  }[state.sort];
  return list.sort(by);
}

// ---------- miniatury: foto elementu → obrázek Rebrickable → vykreslení z 3D ----------
const imgOk = new Map(); // id -> funkční url
function thumbSources(p) {
  const s = [];
  if (p.imgUrl) s.push(p.imgUrl);
  if (p.element) s.push(`https://cdn.rebrickable.com/media/parts/elements/${p.element}.jpg`);
  for (const n of new Set([p.bl, p.part].filter(Boolean))) s.push(`https://cdn.rebrickable.com/media/parts/ldraw/${p.color}/${n}.png`);
  return s;
}
function thumbHtml(p) {
  if (imgOk.has(p.id)) return `<img alt="" src="${esc(imgOk.get(p.id))}">`;
  if (thumbCache.has(p.id)) return `<img alt="" src="${thumbCache.get(p.id)}">`;
  const src = thumbSources(p);
  if (!src.length) return p.part ? `<span class="ph" data-render="${esc(p.id)}">kreslím…</span>` : '<span class="ph">bez obrázku</span>';
  return `<img loading="lazy" alt="" data-id="${esc(p.id)}" data-i="0" src="${esc(src[0])}">`;
}
document.addEventListener('load', e => { const im = e.target; if (im.tagName === 'IMG' && im.dataset.id) imgOk.set(im.dataset.id, im.src); }, true);
document.addEventListener('error', e => {
  const im = e.target; if (im.tagName !== 'IMG' || !im.dataset.id) return;
  const p = byId.get(im.dataset.id), src = thumbSources(p), i = +im.dataset.i + 1;
  if (i < src.length) { im.dataset.i = i; im.src = src[i]; return; }
  const ph = Object.assign(document.createElement('span'), { className:'ph', textContent: p.part ? 'kreslím…' : 'bez obrázku' });
  if (p.part) { ph.dataset.render = p.id; thumbObserver.observe(ph); }
  im.replaceWith(ph);
}, true);
const byId = new Map(PARTS.map(p => [p.id, p]));
function byIdRefresh() { for (const p of PARTS) if (!byId.has(p.id)) byId.set(p.id, p); }
const getPart = id => byId.get(id) || PARTS.find(p => p.id === id);

// ---------- výpis ----------
function renderFilters() {
  $('#src').innerHTML = srcOptions().map(([k, n]) => `<option value="${esc(k)}" ${k === state.src ? 'selected' : ''}>${esc(n)}</option>`).join('');
  const counts = {}; PARTS.filter(matchSrc).forEach(p => counts[p.cat] = (counts[p.cat] || 0) + 1);
  $('#cat').innerHTML = `<option value="">Všechny kategorie</option>` + window.CATEGORIES.filter(([k]) => counts[k])
    .map(([k, n]) => `<option value="${k}" ${k === state.cat ? 'selected' : ''}>${n} (${counts[k]})</option>`).join('');
}
function render() {
  renderGuide();
  const list = filtered(), shown = list.slice(0, state.limit);
  $('#grid').innerHTML = shown.length ? shown.map(p => {
    const q = qtyOf(p), r = rec(p);
    return `<button class="card" data-id="${esc(p.id)}">
      ${q > 0 || isLow(p) ? `<span class="badge ${isLow(p) ? 'low' : ''}" ${isLow(p) ? `title="pod minimem ${rec(p).min}"` : ''}>${q}×</span>` : ''}
      <div class="thumb">${thumbHtml(p)}</div>
      <div class="nm">${esc(p.title)}</div>
      <div class="meta">#${esc(p.bl || p.part || '')}${p.element ? ' · ' + COLORS[p.color]?.[0] : ''}</div>
      ${r.loc ? `<span class="loc"><svg class="ic sm" aria-hidden="true"><use href="#i-box"/></svg>${esc(r.loc)}</span>` : ''}
    </button>`;
  }).join('') : '<div class="empty">Nic nenalezeno.</div>';
  $('#more').hidden = list.length <= state.limit;
  $('#more').textContent = `Zobrazit další (${list.length - state.limit})`;
  const kinds = PARTS.filter(p => qtyOf(p) > 0);
  $('#stats').innerHTML = `${list.length} dílků · mám ${kinds.length} druhů, ${kinds.reduce((s, p) => s + qtyOf(p), 0)} ks<span id="syncState"></span>`;
  renderSync();
  $$('#grid [data-render]').forEach(el => thumbObserver.observe(el));
  renderFilters();
}
let qTimer;
$('#q').addEventListener('input', e => { clearTimeout(qTimer); qTimer = setTimeout(() => { state.q = e.target.value; state.limit = 80; render(); }, 150); });
$('#src').onchange = e => { state.src = e.target.value; state.cat = ''; state.limit = 80; render(); };
$('#cat').onchange = e => { state.cat = e.target.value; state.limit = 80; render(); };
$('#sort').onchange = e => { state.sort = e.target.value; render(); };
$('#more').onclick = () => { state.limit += 200; render(); };
$('#grid').addEventListener('click', e => { const c = e.target.closest('.card'); if (c) openPart(getPart(c.dataset.id)); });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  ({ home: () => { closeAll(); scrollTo({ top:0, behavior:'smooth' }); $('#q').focus(); },
     boxes: () => { closeAll(); openBoxes(); }, sets: () => { closeAll(); openSets(); },
     cam: () => { closeAll(); openCam(); }, more: () => { closeAll(); openMore(); },
     feedback: () => openFeedback(), guide: () => { closeAll(); openGuide(); } })[b.dataset.act]?.();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { const m = $$('.modal.open').pop(); if (m) closeModal(m); }
  if (e.key === '/' && document.activeElement !== $('#q') && !$('.modal.open')) { e.preventDefault(); $('#q').focus(); }
});

// ---------- okna (tlačítko Zpět na telefonu zavře okno) ----------
function openModal(m) {
  if (!m.classList.contains('open')) { m.classList.add('open'); history.pushState({ modal: m.id }, ''); }
}
function closeModal(m, fromHistory) {
  if (!m.classList.contains('open')) return;
  m.classList.remove('open');
  if (m.id === 'partDlg') loadToken++;
  if (m.id === 'camDlg') stopLive();
  if (!fromHistory && history.state?.modal === m.id) history.back();
  if (!$('.modal.open')) render();
}
const closeAll = () => $$('.modal.open').forEach(m => closeModal(m));
if (history.state?.modal) history.replaceState(null, ''); // po obnovení stránky žádné okno není otevřené
addEventListener('popstate', () => { const m = $$('.modal.open').pop(); if (m) closeModal(m, true); });
$$('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) closeModal(m); }));

// ---------- 3D ----------
const view = $('#view');
const loader = new LDrawLoader();
loader.setConditionalLineMaterial(LDrawConditionalLineMaterial);
loader.setPartsLibraryPath('ldraw/');
loader.smoothNormals = true;
const materialsReady = loader.preloadMaterials('ldraw/LDConfig.ldr');
const loadPart = (part, color) => materialsReady.then(() => new Promise((res, rej) =>
  loader.parse(`0 wrapper\n1 ${color} 0 0 0 1 0 0 0 1 0 0 0 1 ${part}.dat\n`, g => { g.rotation.x = Math.PI; res(g); }, rej))); // LDraw má osu Y dolů
function makeScene(r) {
  const s = new THREE.Scene();
  s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
  const sun = new THREE.DirectionalLight(0xffffff, 1.2); sun.position.set(1, 2, 1.5); s.add(sun);
  return s;
}
function fitCamera(cam, obj, target) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3()).length() || 1, c = box.getCenter(new THREE.Vector3());
  target?.copy(c);
  cam.position.copy(c).add(new THREE.Vector3(0.7, 0.55, 1).normalize().multiplyScalar(size * 1.15));
  cam.near = size / 100; cam.far = size * 100; cam.lookAt(c); cam.updateProjectionMatrix();
}
let renderer, scene, camera, controls, model, viewerOk, loadToken = 0;
function init3D() {
  if (viewerOk !== undefined) return viewerOk;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return viewerOk = false; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  view.prepend(renderer.domElement);
  scene = makeScene(renderer);
  camera = new THREE.PerspectiveCamera(40, 1, 0.1, 10000);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.autoRotate = true; controls.autoRotateSpeed = 2;
  new ResizeObserver(resize).observe(view);
  renderer.setAnimationLoop(() => { if (!$('#partDlg.open')) return; controls.update(); renderer.render(scene, camera); });
  return viewerOk = true;
}
function resize() {
  const w = view.clientWidth, h = view.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
const frame = () => model && fitCamera(camera, model, controls.target);
async function show3D(part, color) {
  const token = ++loadToken;
  $('#vmsg').textContent = 'Načítám 3D model…'; $('#vmsg').hidden = false;
  if (!init3D()) { $('#vmsg').textContent = 'Prohlížeč nepodporuje WebGL – 3D náhled nelze zobrazit.'; return; }
  resize();
  if (model) { scene.remove(model); model = null; }
  try {
    const g = await loadPart(part, color);
    if (token !== loadToken) return;
    model = g; scene.add(g); frame(); $('#vmsg').hidden = true;
  } catch (err) {
    if (token === loadToken) { console.error(err); $('#vmsg').textContent = '3D model se nepodařilo načíst.'; }
  }
}
$('#rot').onclick = () => { if (controls) controls.autoRotate = !controls.autoRotate; };
$('#reset').onclick = frame;

// náhledy z 3D pro dílky bez obrázku
const thumbCache = new Map();
let thumbR, thumbScene, thumbCam, thumbBusy = Promise.resolve();
function renderThumb(p) {
  if (thumbR === undefined) {
    try {
      thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      thumbR.setSize(240, 180); thumbR.toneMapping = THREE.ACESFilmicToneMapping;
      thumbScene = makeScene(thumbR); thumbCam = new THREE.PerspectiveCamera(35, 240 / 180, 0.1, 10000);
    } catch { thumbR = null; }
  }
  if (!thumbR) return Promise.resolve(null);
  return thumbBusy = thumbBusy.then(async () => {
    const g = await loadPart(p.part, p.color);
    thumbScene.add(g); fitCamera(thumbCam, g); thumbR.render(thumbScene, thumbCam);
    const url = thumbR.domElement.toDataURL('image/webp', 0.85);
    thumbScene.remove(g);
    return url;
  }).catch(() => null);
}
const thumbObserver = new IntersectionObserver(entries => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const el = e.target, p = getPart(el.dataset.render);
    thumbObserver.unobserve(el);
    renderThumb(p).then(url => {
      if (url) { thumbCache.set(p.id, url); el.replaceWith(Object.assign(new Image(), { src: url, alt: '' })); }
      else el.textContent = 'klikni pro 3D';
    });
  }
}, { rootMargin: '200px' });

// ---------- detail dílku ----------
let cur = null, viewColor = 71;
function openPart(p) {
  cur = p; const r = rec(p);
  $('#dName').textContent = p.title;
  $('#dEn').textContent = p.name ? p.en : CATS[p.cat];
  const inSets = Object.entries(p.sets);
  $('#dMeta').innerHTML = [
    ['Číslo dílu', p.bl || p.part || '—'],
    p.part && p.bl && p.part !== p.bl && ['LDraw', p.part],
    p.element && ['Element ID', p.element],
    ['Barva', COLORS[p.color]?.[0] || p.color],
    ['Kategorie', CATS[p.cat]],
    ...inSets.map(([id, n]) => [id.replace(/-1$/, ''), `${n}× v ${esc(SETNAME[id])}`]),
  ].filter(Boolean).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('');
  $('#dQty').value = qtyOf(p);
  updateQtyHint();
  $('#dNote').value = r.note || '';
  $('#saved').textContent = '';
  fillLocLists();
  const [lc, lp] = splitLoc(r.loc);
  $('#dCase').value = lc; $('#dComp').value = lp;
  showSuggest();
  $('#dBox').hidden = !r.loc;
  const q = encodeURIComponent(p.bl || p.part || p.element || '');
  $('#dLinks').innerHTML = q ? `<a href="https://rebrickable.com/search/?q=${q}" target="_blank" rel="noopener">Rebrickable</a><a href="https://www.bricklink.com/v2/search.page?q=${q}" target="_blank" rel="noopener">BrickLink</a>` : '';
  viewColor = p.color;
  renderSwatches();
  openModal($('#partDlg'));
  if (p.part) show3D(p.part, viewColor);
  else {
    loadToken++; if (model && scene) { scene.remove(model); model = null; }
    $('#vmsg').hidden = false;
    const src = imgOk.get(p.id) || thumbSources(p)[0];
    $('#vmsg').innerHTML = src ? `<img src="${esc(src)}" alt="">` : 'Pro tento díl není 3D model.';
  }
}
$('#dMin').addEventListener('input', e => { update('min', Math.max(0, parseInt(e.target.value) || 0)); render(); });
function updateQtyHint() {
  $('#dMin').value = rec(cur).min || '';
  $('#dMinHint').textContent = isLow(cur) ? `Chybí ${missing(cur)} ks do minima – je v seznamu Doobjednat.` : '';
  const s = setQty(cur), manual = rec(cur).qty != null;
  $('#dQtyHint').innerHTML = manual ? `Upraveno ručně (ze sad by bylo ${s}) · <a href="#" id="qtyReset">vrátit</a>` : s ? `Spočítáno z tvých sad` : '';
}
$('#dQtyHint').addEventListener('click', e => { if (e.target.id === 'qtyReset') { e.preventDefault(); update('qty', null); $('#dQty').value = qtyOf(cur); updateQtyHint(); } });
function renderSwatches() {
  const list = [...new Set([cur.color, ...PALETTE])];
  $('#dColors').innerHTML = list.map(c => `<button class="sw ${c === viewColor ? 'on' : ''}" data-c="${c}" title="${esc(COLORS[c]?.[0] || c)}" style="background:${COLORS[c]?.[1] || '#ccc'}"></button>`).join('');
}
$('#dColors').addEventListener('click', e => {
  const b = e.target.closest('.sw'); if (!b || !cur?.part) return;
  viewColor = +b.dataset.c; renderSwatches(); show3D(cur.part, viewColor);
});
function setRec(p, field, value) {
  const r = store[p.id] = { ...rec(p), [field]: value };
  for (const k of ['loc', 'note', 'min']) if (!r[k]) delete r[k];
  if (r.qty == null || r.qty === setQty(p)) delete r.qty;
  if (!Object.keys(r).length) delete store[p.id];
  saveItem(p.id);
}
function update(field, value) {
  setRec(cur, field, value);
  $('#saved').textContent = online ? 'Uloženo (sdíleno přes server)' : 'Uloženo';
  $('#dBox').hidden = !rec(cur).loc;
  updateQtyHint();
}
const setQ = v => { $('#dQty').value = Math.max(0, v); update('qty', +$('#dQty').value); };
$('#dQty').addEventListener('input', e => update('qty', Math.max(0, parseInt(e.target.value) || 0)));
$('#minus').onclick = () => setQ((+$('#dQty').value || 0) - 1);
$('#plus').onclick = () => setQ((+$('#dQty').value || 0) + 1);
function fillLocLists() {
  const cases = caseNames();
  $('#cases').innerHTML = [...new Set([...cases.map(([c]) => c), ...SCHEME.map(r => r[0])])].map(c => `<option value="${esc(c)}">`).join('');
  $('#comps').innerHTML = [...new Set([...cases.flatMap(([, cs]) => [...cs]), ...SCHEME.map(r => r[1]).filter(Boolean)])].map(c => `<option value="${esc(c)}">`).join('');
}
const locInput = () => { update('loc', joinLoc($('#dCase').value.trim(), $('#dComp').value.trim())); showSuggest(); };
$('#dCase').addEventListener('input', locInput);
$('#dComp').addEventListener('input', locInput);
function showSuggest() {
  const sg = suggestLoc(cur), el = $('#dSuggest');
  if (rec(cur).loc) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `Kam s ním: <b>${esc(sg.loc.replace(SEP, ' › '))}</b> <span class="muted">(${sg.why})</span> <button class="btn" id="useSuggest">Použít</button>`;
  $('#useSuggest').onclick = () => { const [c, p] = splitLoc(sg.loc); $('#dCase').value = c; $('#dComp').value = p; locInput(); };
}
$('#dNote').addEventListener('input', e => update('note', e.target.value));
$('#dLabel').onclick = () => openLabel({ kind:'part', p: cur });
$('#dBox').onclick = () => { const l = rec(cur).loc; closeModal($('#partDlg')); openBox(l); };

// ---------- moje sady ----------
// ---------- průvodce postupem: co je hotové a co dál ----------
meta.guide ??= {};
const guideMark = (k, v = true) => { if (meta.guide[k] === v) return; meta.guide[k] = v; saveLocal(); queue('meta', 'guide', meta.guide); };
function guideSteps() {
  const owned = PARTS.filter(p => qtyOf(p) > 0), placed = owned.filter(p => rec(p).loc);
  const comps = boxNames().map(([l]) => l), labeled = comps.filter(l => meta.guide['lbl:' + l]);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  return [
    { id: 'sets', title: 'Zkontroluj svoje sady', text: 'Kolik kusů které sady máš (EV3, FLL). Z toho se spočítají počty dílků.',
      done: !!meta.guide.sets, act: 'sets', btn: 'Sady' },
    { id: 'share', title: 'Sdílená evidence', text: 'Připoj soukromý GitHub repozitář (nebo doma server.py), ať telefon i počítač vidí totéž.',
      done: ghOn() || online, act: 'more', btn: 'Připojit' },
    { id: 'install', title: 'Aplikace v telefonu', text: 'Přidej si stránku na plochu telefonu – pak jde i offline.',
      done: !!(standalone || meta.guide.installed), act: 'more', btn: 'Jak na to' },
    { id: 'boxes', title: 'Založ krabice a přihrádky', text: 'Vyfoť obsah přihrádky v okně Rozpoznat, nebo použij Návrh třídění.',
      done: comps.length > 0, act: 'cam', btn: 'Vyfotit' },
    { id: 'sort', title: 'Roztřiď dílky', text: `Místo má ${placed.length} z ${owned.length} druhů dílků, které máš.`,
      done: owned.length > 0 && placed.length === owned.length, progress: pct(placed.length, owned.length), act: 'scheme', btn: 'Návrh třídění' },
    { id: 'labels', title: 'Vytiskni štítky', text: comps.length ? `Štítek má ${labeled.length} z ${comps.length} přihrádek.` : 'Až budou přihrádky.',
      done: comps.length > 0 && labeled.length === comps.length, progress: pct(labeled.length, comps.length), act: 'boxes', btn: 'Štítky' },
  ];
}
function guideTotal(steps) { return Math.round(steps.reduce((s, st) => s + (st.done ? 100 : st.progress || 0), 0) / steps.length); }
function renderGuide() {
  const steps = guideSteps(), total = guideTotal(steps), next = steps.find(s => !s.done), el = $('#guideCard');
  if (meta.guide.hidden || !next) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `<div class="gh" data-act="guide"><b>Průvodce: hotovo ${total} %</b><span class="muted">${steps.filter(s => s.done).length}/${steps.length} kroků</span></div>
    <div class="bar"><i style="width:${total}%"></i></div>
    <div class="next"><span>Další krok: <b>${esc(next.title)}</b></span><button class="btn" data-guide-go="${next.id}">${esc(next.btn)}</button>
      <button class="btn" data-guide-hide title="Skrýt průvodce (vrátíš ho v ⋯)">Skrýt</button></div>`;
}
function openGuide() {
  const steps = guideSteps(), total = guideTotal(steps);
  $('#guideBody').innerHTML = `<div><b>Hotovo ${total} %</b><div class="bar"><i style="width:${total}%"></i></div></div>
    <div>${steps.map((st, i) => `<div class="step ${st.done ? 'done' : ''}">
      <span class="dot">${st.done ? ICON('check').replace('class="ic"', 'class="ic sm" style="margin:0"') : i + 1}</span>
      <span class="tx"><b>${esc(st.title)}</b><span class="muted">${esc(st.text)}</span>
        ${st.progress != null && !st.done ? `<div class="bar"><i style="width:${st.progress}%"></i></div>` : ''}</span>
      ${st.done ? '' : `<button class="btn" data-guide-go="${st.id}">${esc(st.btn)}</button>`}</div>`).join('')}</div>
    <div class="row">${meta.guide.hidden ? '<button class="btn" data-guide-show>Ukazovat na hlavní stránce</button>' : ''}
      ${!steps.find(s => s.id === 'install').done ? '<button class="btn" data-guide-installed>Aplikaci už mám v telefonu</button>' : ''}</div>`;
  openModal($('#guideDlg'));
}
document.addEventListener('click', e => {
  const go = e.target.closest('[data-guide-go]');
  if (go) {
    e.stopPropagation();
    const st = guideSteps().find(s => s.id === go.dataset.guideGo);
    closeAll();
    if (st.act === 'scheme') { openBoxes(); openScheme(); }
    else ({ sets: openSets, more: openMore, cam: openCam, boxes: openBoxes })[st.act]();
    return;
  }
  if (e.target.closest('[data-guide-hide]')) { e.stopPropagation(); guideMark('hidden'); renderGuide(); }
  if (e.target.closest('[data-guide-show]')) { guideMark('hidden', false); renderGuide(); openGuide(); }
  if (e.target.closest('[data-guide-installed]')) { guideMark('installed'); openGuide(); }
}, true);

function openSets() {
  guideMark('sets');
  const row = s => {
    const n = PARTS.reduce((a, p) => a + (p.sets[s.id] || 0), 0);
    return `<div class="setrow"><div class="tx"><b>${esc(s.name)}</b><span class="muted">${s.id}${s.fll ? ' · sezóna ' + s.season : ' · ' + (s.year || '')} · ${n} dílků ·
      <a href="#" data-show="${s.id}">zobrazit</a></span></div>
      <div class="stepper"><button class="btn" data-set="${s.id}" data-d="-1">−</button><span>${meta.owned[s.id] || 0}</span><button class="btn" data-set="${s.id}" data-d="1">+</button></div></div>`;
  };
  const ev3 = SETS.filter(s => !s.fll), fll = SETS.filter(s => s.fll);
  $('#setBody').innerHTML = `<h3>Mindstorms EV3</h3><div class="list">${ev3.map(row).join('')}</div>` +
    (fll.length ? `<h3>FIRST LEGO League – soutěžní sady</h3><div class="list">${fll.map(row).join('')}</div>` : '');
  openModal($('#setDlg'));
}
$('#setBody').addEventListener('click', e => {
  const b = e.target.closest('[data-set]');
  if (b) { meta.owned[b.dataset.set] = Math.max(0, (meta.owned[b.dataset.set] || 0) + +b.dataset.d); saveMeta(); openSets(); return; }
  const a = e.target.closest('[data-show]');
  if (a) { e.preventDefault(); state.src = 'set:' + a.dataset.show; state.cat = ''; closeModal($('#setDlg')); }
});

// ---------- krabice a přihrádky ----------
// Umístění se ukládá jako „Krabice / Přihrádka“ (přihrádka je nepovinná).
const SEP = ' / ';
const splitLoc = l => { const i = (l || '').indexOf(SEP); return i < 0 ? [l || '', ''] : [l.slice(0, i), l.slice(i + SEP.length)]; };
const joinLoc = (c, p) => c && p ? c + SEP + p : (c || p || '');
const boxContents = name => PARTS.filter(p => rec(p).loc === name).sort((a, b) => cmp(a.title, b.title));
const caseContents = c => PARTS.filter(p => splitLoc(rec(p).loc)[0] === c);
const pcs = list => list.reduce((s, p) => s + qtyOf(p), 0);
function boxNames() {
  const m = new Map();
  for (const id in store) { const l = store[id].loc; if (l) m.set(l, (m.get(l) || 0) + 1); }
  return [...m].sort((a, b) => cmp(a[0], b[0]));
}
function caseNames() {
  const m = new Map();
  for (const [l] of boxNames()) { const [c, comp] = splitLoc(l); if (!m.has(c)) m.set(c, new Set()); if (comp) m.get(c).add(comp); }
  return [...m].sort((a, b) => cmp(a[0], b[0]));
}

// ---------- návrh třídění (podle fotek tvých krabic) ----------
const pn = p => (p.part || p.bl || '').replace(/[a-z]$/, '');
const axleLen = p => +((p.en || '').match(/Axle\s+(\d+)/) || [])[1] || 0;
const IN = (...ids) => p => ids.includes(pn(p));
const SCHEME = [
  ['Kufr Osy', 'Osy s dorazem', p => p.cat === 'osy' && /Stop/.test(p.en)],
  ['Kufr Osy', 'Osy 2', p => p.cat === 'osy' && axleLen(p) === 2],
  ['Kufr Osy', 'Osy 3–6', p => p.cat === 'osy' && axleLen(p) >= 3 && axleLen(p) <= 6 && !/Stud/.test(p.en)],
  ['Kufr Osy', 'Osy dlouhé 7+', p => p.cat === 'osy' && axleLen(p) >= 7],
  ['Kufr Osy', 'Osy s čepem a kolíky s osou', p => IN('6587', '3749', '6562', '11214', '18651')(p) || (p.cat === 'osy' && /Stud|Pin/.test(p.en))],
  ['Kufr Osy', 'Průchodky', p => /\bBush\b/.test(p.en) && !/Three Axles|Pin/.test(p.en)],
  ['Kufr Kolíky', 'Černé kolíky s třením', IN('2780', '4459')],
  ['Kufr Kolíky', 'Modré kolíky 3L', IN('6558')],
  ['Kufr Kolíky', 'Modré kolíky s osou', IN('43093')],
  ['Kufr Kolíky', 'Béžové kolíky', p => p.cat === 'cepy' && [19, 28].includes(p.color)],
  ['Kufr Kolíky', 'Kulové čepy', p => /Tow ?ball|Ball/i.test(p.en) && /Pin|Axle/.test(p.en)],
  ['Kufr Kolíky', 'Šedé kolíky bez tření', p => p.cat === 'cepy' && [71, 7, 72].includes(p.color)],
  ['Kufr Kolíky', 'Ostatní kolíky', p => p.cat === 'cepy'],
  ['Kufr Spojky', 'Úhlové spojky a spojky os', p => /Angle Connector|Axle Joiner|Connector \(Axle/.test(p.en)],
  ['Kufr Spojky', 'Křížové bloky', p => /Cross Block|Pin Connector|Pin Long with Pin Hole|Perpendicular/.test(p.en)],
  ['Kufr Spojky', 'Malé nosníky a páčky', p => p.cat === 'nosniky' && /0\.5|Beam\s+[1-4]\b(?! x)/.test(p.en)],
  ['Přepravka Rámy a panely', 'Rámy', p => /Open Center|Frame/.test(p.en)],
  ['Přepravka Rámy a panely', 'Panely', p => p.cat === 'panely'],
  ['Přepravka Nosníky', 'Nosníky lomené', p => p.cat === 'nosniky' && /Bent|Triangle|T-shaped|L-Shape/.test(p.en)],
  ['Přepravka Nosníky', 'Nosníky rovné', p => p.cat === 'nosniky'],
  ['Přepravka Kola', 'Malá kola, řemenice a pásy', p => /Wedge Belt|Pulley|Tread|Chain|Track|Tyre .*(14|17|18|20|21|24|30)\b|Rim .*(14|18|24)\b/.test(p.en)],
  ['Přepravka Kola', 'Velká kola a pneumatiky', p => p.cat === 'kola'],
  ['Kufr Převody', 'Ozubená kola', p => p.cat === 'ozubeni'],
  ['Elektronika', '', p => p.cat === 'elektronika'],
  ['Přepravka Ostatní', '', () => true],
];
const schemeLoc = p => { const r = SCHEME.find(([, , t]) => t(p)); return joinLoc(r[0], r[1]); };
// kam s dílkem: kde už leží, kde leží stejný dílek v jiné barvě, jinak podle návrhu
function suggestLoc(p) {
  if (rec(p).loc) return { loc: rec(p).loc, why: 'tady už je' };
  const same = PARTS.filter(x => x !== p && pn(x) === pn(p) && rec(x).loc);
  if (same.length) {
    const c = new Map(); same.forEach(x => c.set(rec(x).loc, (c.get(rec(x).loc) || 0) + 1));
    return { loc: [...c].sort((a, b) => b[1] - a[1])[0][0], why: 'tam máš stejný dílek v jiné barvě' };
  }
  return { loc: schemeLoc(p), why: 'podle návrhu třídění' };
}

function boxRow(label, sub, data) {
  return `<button class="boxcard" ${data}><b>${ICON('box').replace('class="ic"', 'class="ic sm"')}${esc(label)}</b><span class="muted">${sub}</span></button>`;
}
function openBoxes() {
  $('#boxTitle').textContent = 'Krabice';
  const cases = caseNames();
  $('#boxBody').innerHTML = `
    <div class="row"><button class="btn" id="schemeBtn">${ICON('layers')}Návrh třídění</button>
      ${cases.length ? `<button class="btn" id="allLabels">${ICON('download')}Štítky všech přihrádek</button>` : ''}</div>
    ${cases.length ? `<div class="boxes" style="margin-top:12px">${cases.map(([c, comps]) => {
      const list = caseContents(c);
      return boxRow(c, `${comps.size ? comps.size + ' přihrádek · ' : ''}${list.length} druhů · ${pcs(list)} ks`, `data-case="${esc(c)}"`);
    }).join('')}</div>`
    : '<div class="muted" style="margin-top:12px">Zatím žádné krabice. Otevři dílek a vyplň „Krabice“ a „Přihrádka“, nebo použij Návrh třídění či vyfoť obsah přihrádky v okně Rozpoznat.</div>'}`;
  openModal($('#boxDlg'));
}
function openCase(c) {
  const comps = boxNames().filter(([l]) => splitLoc(l)[0] === c);
  $('#boxTitle').textContent = c;
  $('#boxBody').innerHTML = `
    <div class="row">
      <button class="btn" data-back>${ICON('back')}Krabice</button>
      <button class="btn primary" id="caseLabel">${ICON('tag')}Štítek krabice</button>
      <button class="btn" id="caseRename">${ICON('pencil')}Přejmenovat</button>
    </div>
    <div class="boxes" style="margin-top:12px">${comps.map(([l, n]) => {
      const comp = splitLoc(l)[1];
      return boxRow(comp || '(bez přihrádky)', `${n} druhů · ${pcs(boxContents(l))} ks`, `data-box="${esc(l)}"`);
    }).join('')}</div>`;
  $('#caseLabel').onclick = () => openLabel({ kind:'case', name: c });
  $('#caseRename').onclick = () => {
    const nn = prompt('Nový název krabice:', c)?.trim();
    if (!nn || nn === c) return;
    caseContents(c).forEach(p => setRec(p, 'loc', joinLoc(nn, splitLoc(rec(p).loc)[1])));
    openCase(nn);
  };
  openModal($('#boxDlg'));
}
function openBox(name) {
  const list = boxContents(name), [c, comp] = splitLoc(name);
  $('#boxTitle').textContent = comp ? `${c} › ${comp}` : c;
  $('#boxBody').innerHTML = `
    <div class="row">
      <button class="btn" ${comp ? `data-case="${esc(c)}"` : 'data-back'}>${ICON('back')}${esc(comp ? c : 'Krabice')}</button>
      <button class="btn primary" id="boxLabel">${ICON('tag')}Štítek</button>
      <button class="btn" id="boxPrint">${ICON('printer')}Seznam</button>
      <button class="btn" id="boxRename">${ICON('pencil')}Přejmenovat</button>
    </div>
    <div class="muted" style="margin:10px 0">${list.length} druhů · ${pcs(list)} kusů</div>
    <div class="list">${list.map(p => `<button class="li" data-id="${esc(p.id)}">
      <span class="im">${thumbHtml(p)}</span>
      <span class="tx"><b>${esc(p.title)}</b><span class="muted">#${esc(p.bl || p.part || '')} · ${esc(COLORS[p.color]?.[0] || '')}${rec(p).note ? ' · ' + esc(rec(p).note) : ''}</span></span>
      <span class="q">${qtyOf(p)}×</span></button>`).join('') || '<div class="li muted">Přihrádka je prázdná.</div>'}</div>`;
  $$('#boxBody [data-render]').forEach(el => thumbObserver.observe(el));
  $('#boxLabel').onclick = () => openLabel({ kind:'box', name });
  $('#boxPrint').onclick = () => printList(name, list);
  $('#boxRename').onclick = () => {
    const nn = prompt('Nový název přihrádky (nebo „Krabice / Přihrádka“):', comp || c)?.trim();
    if (!nn) return;
    const target = nn.includes(SEP.trim()) ? nn.split('/').map(x => x.trim()).join(SEP) : (comp ? joinLoc(c, nn) : nn);
    if (target === name) return;
    list.forEach(p => setRec(p, 'loc', target));
    openBox(target);
  };
  openModal($('#boxDlg'));
}
// návrh: kam by šly dílky, které mám a ještě nemají místo
function openScheme() {
  const groups = new Map();
  for (const p of PARTS) {
    if (!(qtyOf(p) > 0)) continue;
    const l = schemeLoc(p);
    if (!groups.has(l)) groups.set(l, { all: [], free: [] });
    groups.get(l).all.push(p); if (!rec(p).loc) groups.get(l).free.push(p);
  }
  const order = [...new Set(SCHEME.map(([c, comp]) => joinLoc(c, comp)))].filter(l => groups.has(l));
  const freeTotal = [...groups.values()].reduce((s, g) => s + g.free.length, 0);
  $('#boxTitle').textContent = 'Návrh třídění';
  $('#boxBody').innerHTML = `
    <div class="row"><button class="btn" data-back>${ICON('back')}Krabice</button>
      <button class="btn primary" id="schemeAll" ${freeTotal ? '' : 'disabled'}>${ICON('check')}Použít pro všechny bez místa (${freeTotal})</button></div>
    <div class="muted" style="margin:10px 0">Rozdělení podle tvých fotek: kufr na osy a průchodky, červené přihrádky na kolíky a spojky,
      přepravky na nosníky, rámy a panely, kola. Dílky, které už místo mají, se nemění. Názvy pak můžeš přejmenovat.</div>
    <div class="list">${order.map(l => {
      const g = groups.get(l), [c, comp] = splitLoc(l);
      return `<div class="li" style="cursor:default"><span class="tx"><b>${esc(comp || c)}</b>
        <span class="muted">${esc(comp ? c : '')}${comp ? ' · ' : ''}${g.all.length} druhů, ${pcs(g.all)} ks · např. ${esc(g.all.slice(0, 3).map(shortName).join(', '))}</span></span>
        ${g.free.length ? `<button class="btn" data-apply="${esc(l)}">Sem ${g.free.length}</button>` : `<span class="muted">hotovo</span>`}</div>`;
    }).join('')}</div>`;
  openModal($('#boxDlg'));
}
function applyScheme(only) {
  let n = 0;
  for (const p of PARTS) if (qtyOf(p) > 0 && !rec(p).loc) { const l = schemeLoc(p); if (!only || l === only) { setRec(p, 'loc', l); n++; } }
  return n;
}
$('#boxBody').addEventListener('click', e => {
  const b = e.target.closest('[data-box]'); if (b) return openBox(b.dataset.box);
  const cs = e.target.closest('[data-case]'); if (cs) return openCase(cs.dataset.case);
  if (e.target.closest('[data-back]')) return openBoxes();
  if (e.target.closest('#schemeBtn')) return openScheme();
  const ap = e.target.closest('[data-apply]'); if (ap) { applyScheme(ap.dataset.apply); return openScheme(); }
  if (e.target.closest('#schemeAll')) { const n = applyScheme(); alert(`Umístěno ${n} druhů dílků.`); return openBoxes(); }
  if (e.target.closest('#allLabels')) return downloadAllBoxLabels();
  const li = e.target.closest('.li[data-id]');
  if (li) openPart(getPart(li.dataset.id));
});
function printList(name, list) {
  const w = window.open('', '_blank'); if (!w) return alert('Povol vyskakovací okna pro tisk.');
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Krabička ${esc(name)}</title>
    <style>body{font:13px system-ui,sans-serif;margin:12mm}h1{font-size:20px}table{border-collapse:collapse;width:100%}
    td,th{border-bottom:1px solid #ccc;padding:4px 6px;text-align:left}td:last-child,th:last-child{text-align:right}img{height:28px}</style>
    <h1>Krabička ${esc(name)}</h1><p>${list.length} druhů · ${list.reduce((s, p) => s + qtyOf(p), 0)} kusů · ${new Date().toLocaleDateString('cs')}</p>
    <table><tr><th></th><th>Dílek</th><th>Číslo</th><th>Barva</th><th>Počet</th></tr>
    ${list.map(p => `<tr><td>${imgOk.has(p.id) ? `<img src="${esc(imgOk.get(p.id))}">` : ''}</td><td>${esc(p.title)}</td><td>${esc(p.bl || p.part || '')}</td><td>${esc(COLORS[p.color]?.[0] || '')}</td><td>${qtyOf(p)}×</td></tr>`).join('')}
    </table><script>onload=()=>setTimeout(()=>print(),400)<\/script>`);
  w.document.close();
}

// ---------- štítky 30 × 20 mm (Katasymbol T50M Pro, 203 dpi = 8 px/mm) ----------
const LBL_W = 240, LBL_H = 160;
let baseUrl = location.origin + location.pathname;
fetch('api/info').then(r => r.json()).then(d => {
  // počítač s server.py běží na localhost – QR musí vést na adresu v síti, kterou otevře telefon
  if (/^(localhost|127\.)/.test(location.hostname) && d.lan) baseUrl = d.lan;
}).catch(() => {});
// krátký kód místo dlouhého názvu s diakritikou → řidší QR, lépe čitelný z malého štítku
const shortCode = str => { let h = 2166136261; for (const ch of str) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
const shortName = p => (p.title || '').replace(/^Technic /, '').replace(/\s+/g, ' ');
let lblTarget = null;
function labelSpec(t, mode) {
  if (t.kind === 'box' || t.kind === 'case') {
    const list = t.kind === 'box' ? boxContents(t.name) : caseContents(t.name), [c, comp] = splitLoc(t.name);
    return { url: baseUrl + (t.kind === 'box' ? '#b=' : '#c=') + shortCode(t.name), title: comp || c,
      sub: (comp ? c + ' · ' : '') + `${list.length} druhů · ${pcs(list)} ks`,
      lines: mode === 'list' ? list.map(p => `${qtyOf(p)}× ${shortName(p)}`) : null };
  }
  const p = t.p;
  return { url: baseUrl + '#p=' + encodeURIComponent(p.id), title: shortName(p), small: true,
    sub: '#' + (p.bl || p.part || '') + (rec(p).loc ? ' · ' + rec(p).loc : ''),
    lines: mode === 'list' && rec(p).note ? [rec(p).note] : null };
}
function wrap(ctx, text, maxW) {
  const out = []; let line = '';
  for (const word of text.split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (ctx.measureText(t).width <= maxW || !line) line = t; else { out.push(line); line = word; }
  }
  if (line) out.push(line);
  return out;
}
function drawLabel(spec, rotate) {
  const c = document.createElement('canvas'); c.width = LBL_W; c.height = LBL_H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, LBL_W, LBL_H); ctx.fillStyle = '#000';
  // QR vlevo z celých bodů tiskárny, okraj ~1,2 mm kvůli nepřesnosti výseku
  const qr = qrcode(0, 'M'); qr.addData(spec.url); qr.make();
  const n = qr.getModuleCount(), mod = Math.floor((LBL_H - 20) / n), qs = n * mod, qy = Math.round((LBL_H - qs) / 2), qx = 10;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) ctx.fillRect(qx + x * mod, qy + y * mod, mod, mod);
  const x0 = qx + qs + 8, tw = LBL_W - x0 - 10;
  let y = 10;
  ctx.textBaseline = 'top';
  const font = (sz, b) => `${b ? 'bold ' : ''}${sz}px system-ui, "DejaVu Sans", Arial, sans-serif`;
  const maxLines = spec.lines ? 2 : (spec.small ? 4 : 3), maxH = spec.lines ? 50 : LBL_H - 16 - 32;
  let sz = spec.lines ? 22 : (spec.small ? 20 : 48), tl;
  for (;; sz--) {
    ctx.font = font(sz, true); tl = wrap(ctx, spec.title, tw);
    if ((tl.length <= maxLines && tl.length * sz * 1.08 <= maxH && tl.every(l => ctx.measureText(l).width <= tw)) || sz <= 11) break;
  }
  for (const l of tl.slice(0, maxLines)) { ctx.fillText(l, x0, y); y += sz * 1.08; }
  ctx.font = font(13, false);
  if (spec.lines) {
    y += 2;
    const ls = spec.lines.map(l => wrap(ctx, l, tw)[0]), room = Math.floor((LBL_H - 10 - y) / 15);
    const show = ls.length > room ? [...ls.slice(0, room - 1), `+ další ${ls.length - room + 1}…`] : ls;
    for (const l of show) { ctx.fillText(l, x0, y); y += 15; }
  } else {
    const sl = wrap(ctx, spec.sub, tw).slice(0, 2);
    sl.forEach((l, i) => ctx.fillText(l, x0, LBL_H - 10 - 15 * (sl.length - i)));
  }
  // čistě černobílý obraz – tiskárna tiskne jen 1 bit
  const im = ctx.getImageData(0, 0, LBL_W, LBL_H), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const v = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11 < 150 ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  ctx.putImageData(im, 0, 0);
  if (!rotate) return c;
  const r = document.createElement('canvas'); r.width = LBL_H; r.height = LBL_W;
  const rc = r.getContext('2d'); rc.translate(LBL_H, 0); rc.rotate(Math.PI / 2); rc.drawImage(c, 0, 0);
  return r;
}
const lblMode = () => $('[name=lblMode]:checked').value;
const lblFile = t => 'stitek-' + (t.kind === 'part' ? (t.p.bl || t.p.part || t.p.id) : t.name).replace(/[^\w\-]+/g, '_') + '.png';
function refreshLabel() {
  const spec = labelSpec(lblTarget, lblMode()), c = drawLabel(spec, $('#lblRot').checked), out = $('#lblCanvas');
  out.width = c.width; out.height = c.height; out.getContext('2d').drawImage(c, 0, 0);
  out.style.width = Math.round(c.width * 1.25) + 'px';
  $('#lblUrl').textContent = 'QR vede na: ' + spec.url;
}
function openLabel(t) { lblTarget = t; refreshLabel(); openModal($('#lblDlg')); }
$$('[name=lblMode]').forEach(r => r.onchange = refreshLabel);
$('#lblRot').onchange = refreshLabel;
const canvasBlob = c => new Promise(res => c.toBlob(res, 'image/png'));
function downloadBlob(blob, name) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const markLabel = t => { if (t.kind === 'box') guideMark('lbl:' + t.name); else if (t.kind === 'case') boxNames().forEach(([l]) => splitLoc(l)[0] === t.name && guideMark('lbl:' + l)); };
$('#lblDown').onclick = async () => { markLabel(lblTarget); downloadBlob(await canvasBlob($('#lblCanvas')), lblFile(lblTarget)); };
$('#lblShare').onclick = async () => {
  markLabel(lblTarget);
  const file = new File([await canvasBlob($('#lblCanvas'))], lblFile(lblTarget), { type:'image/png' });
  if (navigator.canShare?.({ files:[file] })) navigator.share({ files:[file] }).catch(() => {});
  else { alert('Sdílení tu není dostupné (funguje na telefonu přes HTTPS, např. na GitHub Pages). Stahuji PNG.'); downloadBlob(file, file.name); }
};
$('#lblPrint').onclick = () => {
  markLabel(lblTarget);
  const rot = $('#lblRot').checked, w = window.open('', '_blank'); if (!w) return alert('Povol vyskakovací okna pro tisk.');
  const [mw, mh] = rot ? [20, 30] : [30, 20];
  w.document.write(`<!doctype html><title>Štítek</title><style>@page{size:${mw}mm ${mh}mm;margin:0}body{margin:0}
    img{width:${mw}mm;height:${mh}mm;display:block;image-rendering:pixelated}</style>
    <img src="${$('#lblCanvas').toDataURL('image/png')}"><script>onload=()=>print()<\/script>`);
  w.document.close();
};
async function downloadAllBoxLabels() {
  for (const [n] of boxNames()) {
    const t = { kind:'box', name:n };
    markLabel(t);
    downloadBlob(await canvasBlob(drawLabel(labelSpec(t, lblMode()), $('#lblRot').checked)), lblFile(t));
    await new Promise(r => setTimeout(r, 300));
  }
}

// ---------- rozpoznání dílku (Brickognize) ----------
let stream = null, camResults = [], camViews = [], camColors = [];
const TIPS = {
  one: 'Tip: jeden dílek na světlém jednobarevném podkladu, ostře a zblízka.',
  many: 'Tip: rozlož dílky na světlý jednobarevný podklad (papír) tak, aby se nedotýkaly, a vyfoť shora.',
  bin: 'Tip: vyfoť plnou přihrádku shora, ať je vidět co nejvíc dílků. Zjistí se, co v ní je, a uloží se to jako její obsah.',
};
let camMode = 'one';
function resetCam() {
  $('#camMore').hidden = true; camViews = [];
  $('#camRes').hidden = true; $('#multiRes').hidden = true; $('#binRes').hidden = true; $('#camOverlay').hidden = true;
  $('#camStatus').textContent = ''; $('#camPrev').style.display = 'none';
}
$('#camMode').onclick = e => {
  const b = e.target.closest('[data-mode]'); if (!b) return;
  camMode = b.dataset.mode;
  $$('#camMode button').forEach(x => x.classList.toggle('on', x === b));
  $('#camTip').textContent = TIPS[camMode]; resetCam();
};
function openCam() {
  resetCam();
  fillLocLists();
  $('#liveBtn').hidden = !(window.isSecureContext && navigator.mediaDevices?.getUserMedia);
  openModal($('#camDlg'));
}
function stopLive() {
  stream?.getTracks().forEach(t => t.stop()); stream = null;
  $('#camVideo').style.display = 'none'; $('#snapBtn').hidden = true;
}
$('#liveBtn').onclick = async () => {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
    const v = $('#camVideo'); v.srcObject = stream; v.style.display = 'block'; await v.play();
    $('#snapBtn').hidden = false; $('#camPrev').style.display = 'none';
  } catch (e) { $('#camStatus').textContent = 'Kameru se nepodařilo spustit: ' + e.message; }
};
$('#snapBtn').onclick = () => {
  const v = $('#camVideo'), c = document.createElement('canvas');
  c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
  c.toBlob(b => { stopLive(); recognize(b); }, 'image/jpeg', 0.9);
};
async function shrink(file, max = 1024) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(res, 'image/jpeg', 0.9));
}
// dílky z katalogu k číslu z Brickognize (LDraw občas přidává písmeno, např. 32556 → 32556a)
// čísla BrickLink (Brickognize), která má katalog pod jiným číslem
const BL_ALIAS = { '6538c': '59443', '4265c': '32123a', '32123': '32123a', '3648': '3648b', '4185': '4185a', '32556': '32556a',
  '33299': '33299a', '6628a': '6628', '6628b': '6628', '74695': '60483', '40147': '60483', '6590': '3713', '42798': '3713' };
// „všechny barvy“ = barvy, které mám (když žádnou, tak všechny z katalogu)
const ownedOrAll = list => { const own = list.filter(p => qtyOf(p) > 0); return own.length ? own : list; };
const catalogMatches = id => {
  const ids = new Set([id, BL_ALIAS[id], id.replace(/[a-z]$/, '')].filter(Boolean));
  return PARTS.filter(p => ids.has(p.bl) || ids.has(p.part) || (p.part && ids.has(p.part.replace(/[a-z]$/, ''))));
};
$$('[data-cam]').forEach(inp => inp.onchange = () => {
  const files = Array.from(inp.files || []); inp.value = '';
  if (files.length > 1) return recognizeFiles(files);
  if (files[0]) recognize(files[0]);
});
$('#camMoreInput').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) { f.__extraView = true; recognize(f); } };
// deník posledních rozpoznávání (pro zpětnou vazbu)
const recogLog = [];
let curRecog = null;
// Brickognize: víc kandidátů (přeřadí se podle sbírky), odhad barvy, a víc pohledů téhož dílku najednou
const PREDICT_QS = '?predict_color=true&top_k_colors=3&top_k_items=20&min_similarity_items=0.3';
async function predict(blobs) {
  const t0 = performance.now(), calls = curRecog ? curRecog.calls : [];
  const views = [].concat(blobs);
  const attempt = async (url, via) => {
    const fd = new FormData(); views.forEach((b, i) => fd.append('query_image', b, `foto${i}.jpg`));
    const r = await fetch(url + PREDICT_QS, { method:'POST', body: fd });
    if (!r.ok) throw new Error(via + ' HTTP ' + r.status);
    const d = await r.json();
    const items = (d.items || []).filter(i => !i.type || i.type === 'part');
    items.colors = d.colors || []; items.listing = d.listing_id;
    return items;
  };
  const blob = views[0];
  try {
    const items = await attempt('https://api.brickognize.com/predict/parts/', 'přímo');
    calls.push({ via: 'přímo', ms: Math.round(performance.now() - t0), bytes: blob.size, views: views.length, top: items.slice(0, 3).map(i => `${i.id} ${Math.round(i.score * 100)}%`), colors: items.colors.map(c => `${c.name} ${Math.round(c.score * 100)}%`) });
    return items;
  } catch (e1) {
    calls.push({ via: 'přímo', error: String(e1), bytes: blob.size });
    if (!online) throw e1;
    // telefon nedosáhne na internet přímo → přes server na počítači
    const items = await attempt('api/recognize', 'přes server');
    calls.push({ via: 'přes server', ms: Math.round(performance.now() - t0), top: items.slice(0, 3).map(i => `${i.id} ${Math.round(i.score * 100)}%`) });
    return items;
  }
}
// barvy z Brickognize (názvy BrickLink) → kódy LDraw z katalogu
const BL_COLOR_ALIAS = { 'tan': 19, 'dark tan': 28, 'light bluish gray': 71, 'dark bluish gray': 72, 'light gray': 7, 'dark gray': 8,
  'reddish brown': 70, 'lime': 27, 'medium azure': 322, 'dark azure': 321, 'bright light orange': 191, 'flat silver': 179,
  'pearl gold': 297, 'trans clear': 47, 'medium blue': 73, 'sand green': 378, 'dark red': 320, 'dark orange': 484, 'magenta': 26 };
const normColor = n => n.toLowerCase().replace(/grey/g, 'gray').replace(/[_-]+/g, ' ').trim();
const LD_BY_NAME = Object.fromEntries(Object.entries(window.LDCOLORS).map(([k, [n]]) => [normColor(n), +k]));
const blColor = name => { const k = normColor(name || ''); return BL_COLOR_ALIAS[k] ?? LD_BY_NAME[k] ?? null; };
// z dílků katalogu vyber ten v rozpoznané barvě, jinak ten, který mám, jinak první
function pickColorPart(matches, colors = []) {
  for (const c of colors) {
    const code = blColor(c.name);
    const hit = code != null && matches.find(p => p.color === code);
    if (hit) return hit;
  }
  return matches.find(p => qtyOf(p) > 0) || matches[0] || null;
}
const colorText = colors => colors.length ? colors.slice(0, 2).map(c => `${COLORS[blColor(c.name)]?.[0] || c.name} ${Math.round(c.score * 100)} %`).join(', ') : '';
// přeřazení: dílky ze sbírky dostanou malou přednost (původní shoda se ukazuje dál)
function rerank(items) {
  const scored = items.map(it => {
    const m = catalogMatches(it.id), owned = m.some(p => qtyOf(p) > 0);
    return { it, m, owned, rank: it.score + (m.length ? 0.04 : 0) + (owned ? 0.08 : 0) };
  });
  return scored.sort((a, b) => b.rank - a.rank);
}
async function photoForLog(file, max = 1280) {
  try {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return { dataUrl: c.toDataURL('image/jpeg', 0.82), width: img.width, height: img.height };
  } catch (e) { return { error: String(e) }; }
}
async function recognize(file) {
  curRecog = { time: new Date().toISOString(), mode: camMode, file: { type: file.type, size: file.size, name: file.name }, calls: [] };
  recogLog.push(curRecog); if (recogLog.length > 6) recogLog.shift();
  const entry = curRecog;
  photoForLog(file).then(ph => { entry.photo = ph; });
  try {
    await recognizeMode(file);
  } catch (e) {
    entry.error = String(e && e.stack || e); console.error('Rozpoznání:', e);
    $('#camStatus').textContent = 'Chyba: ' + e.message;
  } finally {
    entry.status = $('#camStatus').textContent;
    entry.results = $$('#camRes .tx b, #multiList .tx b, #binList .tx b').map(b => b.textContent).slice(0, 20);
    entry.overlay = !$('#camOverlay').hidden ? $('#camOverlay').toDataURL('image/jpeg', 0.7) : null;
  }
}
async function recognizeMode(file) {
  if (!navigator.onLine) { $('#camStatus').textContent = 'Rozpoznávání potřebuje internet – jsi offline.'; return; }
  if (camMode === 'many') return recognizeMany(file);
  if (camMode === 'bin') return recognizeBin(file);
  const extra = file.__extraView;
  if (!extra) camViews = [];
  camViews.push(await shrink(file));
  if (!extra) { $('#camPrev').src = URL.createObjectURL(file); $('#camPrev').style.display = ''; }
  $('#camRes').hidden = true; $('#camMore').hidden = true;
  $('#camStatus').textContent = camViews.length > 1 ? `Rozpoznávám ze ${camViews.length} pohledů…` : 'Rozpoznávám…';
  try {
    const items = await predict(camViews);
    camColors = items.colors;
    camResults = rerank(items).slice(0, 6);
    if (!camResults.length) { $('#camStatus').textContent = 'Nepodařilo se rozpoznat. Zkus jinou fotku (víc světla, jednobarevné pozadí, dílek zblízka).'; $('#camMore').hidden = false; return; }
    const best = camResults[0];
    $('#camStatus').innerHTML = (best.it.score < 0.6 ? 'Nejisté – zkus přidat pohled z jiné strany. ' : 'Nejpravděpodobnější výsledky – vyber správný. ')
      + (camColors.length ? `Barva: <b>${esc(colorText(camColors))}</b>` : '')
      + (camViews.length > 1 ? ` · z ${camViews.length} pohledů` : '');
    $('#camRes').innerHTML = camResults.map(({ it, m }, i) => {
      const p = pickColorPart(m, camColors), have = m.reduce((s, x) => s + qtyOf(x), 0);
      return `<div class="li" style="cursor:default">
        <span class="im"><img src="${esc(it.img_url)}" alt=""></span>
        <span class="tx"><b>${esc(it.name)}</b><span class="score">#${esc(it.id)} · shoda ${Math.round(it.score * 100)} %${m.length ? `<span class="tag">mám ${have} ks</span>` : ''}${p ? ` · ${esc(COLORS[p.color]?.[0] || '')}` : ''}</span>${whereHtml(p ? [p] : m)}</span>
        <span class="row"><button class="btn" data-i="${i}" data-a="open">Otevřít</button><button class="btn" data-i="${i}" data-a="plus"><svg class="ic" aria-hidden="true"><use href="#i-plus"/></svg>1</button></span></div>`;
    }).join('');
    $('#camRes').hidden = false; $('#camMore').hidden = camViews.length >= 4;
    if (!extra) {
      // na fotce je víc dílků? nabídni rozpoznat všechny
      try {
        const objs = detectObjects(await createImageBitmap(file, { imageOrientation: 'from-image' }));
        if (objs.length >= 3) {
          const hint = document.createElement('button');
          hint.className = 'btn primary'; hint.style.marginTop = '8px';
          hint.innerHTML = `${ICON('layers')}Na fotce je asi ${objs.length} dílků – rozpoznat všechny`;
          hint.onclick = () => { $('#camMode [data-mode=many]').click(); recognize(file); };
          $('#camStatus').append(document.createElement('br'), hint);
        }
      } catch {}
    }
  } catch (err) {
    $('#camStatus').textContent = 'Rozpoznání selhalo (' + err.message + '). Jsi připojený k internetu?';
  }
}
function partForResult(it, colors = []) {
  const m = catalogMatches(it.id);
  if (m.length) return pickColorPart(m, colors);
  const c = { id: 'bl-' + it.id, bl: it.id, en: it.name, name: null, imgUrl: it.img_url, cat: 'ostatni' };
  custom[c.id] = c; addCustom(c); byId.set(c.id, getPart(c.id)); saveLocal(); queue('custom', c.id, c);
  return getPart(c.id);
}
$('#camRes').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const p = partForResult(camResults[+b.dataset.i].it, camColors);
  if (b.dataset.a === 'plus') { setRec(p, 'qty', qtyOf(p) + 1); b.innerHTML = `<svg class="ic" aria-hidden="true"><use href="#i-check"/></svg>${qtyOf(p)}×`; return; }
  openPart(p);
});

// ---------- hromadné rozpoznání: najde dílky na fotce a rozpozná každý zvlášť ----------
// Pozadí nemusí být jednobarevné (stůl, dřevo, stín): každý bod se porovná s rozmazaným okolím
// (místní pozadí), práh se zvolí automaticky (Otsu), drobný šum se odfiltruje a souvislé oblasti
// se stanou výřezy. Velké oblasti dotýkající se okraje (myš, hrana stolu, stín) se zahodí.
function boxBlur(src, w, h, r, mask) {
  // průměr v okně (2r+1)² přes sumovanou tabulku; s maskou se počítají jen body pozadí
  const W = w + 1, sum = new Float64Array(W * (h + 1)), cnt = new Float64Array(W * (h + 1)), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let rs = 0, rc = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x, m = mask ? mask[i] : 1;
      rs += src[i] * m; rc += m;
      sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + rs; cnt[(y + 1) * W + x + 1] = cnt[y * W + x + 1] + rc;
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    const S = sum[y1 * W + x1] - sum[y0 * W + x1] - sum[y1 * W + x0] + sum[y0 * W + x0];
    const C = cnt[y1 * W + x1] - cnt[y0 * W + x1] - cnt[y1 * W + x0] + cnt[y0 * W + x0];
    out[y * w + x] = C > 0 ? S / C : NaN;
  }
  return out;
}
function morph(m, w, h, dilate) {
  const o = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = dilate ? 0 : 1;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      const b = xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : m[yy * w + xx];
      if (dilate ? b : !b) { v = dilate ? 1 : 0; }
    }
    o[y * w + x] = v;
  }
  return o;
}
function detectObjects(bmp, debug) {
  const k = Math.min(1, 420 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k), n = w * h;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(bmp, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const ch = [0, 1, 2].map(o => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = d[i * 4 + o]; return a; });
  const R = Math.round(Math.max(w, h) / 9);
  // 1) místní pozadí, 2) znovu bez bodů, které vypadají jako dílky
  let mask = null, diff = new Float32Array(n), T = 30;
  for (let pass = 0; pass < 2; pass++) {
    const bg = ch.map(a => boxBlur(a, w, h, R, mask));
    for (let i = 0; i < n; i++) {
      const dr = ch[0][i] - bg[0][i], dg = ch[1][i] - bg[1][i], db = ch[2][i] - bg[2][i];
      const lum = (dr + dg + db) / 3;
      // barevný rozdíl váží víc než jas (stín a kresba dřeva mění hlavně jas)
      diff[i] = isNaN(dr) ? 0 : Math.hypot(dr - lum, dg - lum, db - lum) * 1.6 + Math.abs(lum) * 0.8;
    }
    // Otsu
    const hist = new Float64Array(256); for (let i = 0; i < n; i++) hist[Math.min(255, diff[i] | 0)]++;
    let sumAll = 0; for (let t = 0; t < 256; t++) sumAll += t * hist[t];
    let wB = 0, sB = 0, best = 0;
    for (let t = 0; t < 256; t++) {
      wB += hist[t]; if (!wB) continue; const wF = n - wB; if (!wF) break;
      sB += t * hist[t]; const mB = sB / wB, mF = (sumAll - sB) / wF, v = wB * wF * (mB - mF) ** 2;
      if (v > best) { best = v; T = t; }
    }
    // práh z šumu pozadí (medián + 4 × MAD) – Otsu sám bývá u výrazně barevných dílků moc vysoko a bílé/šedé by vypadly
    const sorted = Float32Array.from(diff).sort(), med = sorted[n >> 1];
    const mad = Float32Array.from(diff, v => Math.abs(v - med)).sort()[n >> 1];
    const tNoise = Math.min(60, Math.max(18, med + 6 * 1.4826 * mad));
    T = Math.min(Math.max(T, 18), tNoise);
    mask = new Uint8Array(n); for (let i = 0; i < n; i++) mask[i] = diff[i] > T ? 0 : 1; // 1 = pozadí
  }
  let fg = new Uint8Array(n); for (let i = 0; i < n; i++) fg[i] = mask[i] ? 0 : 1;
  fg = morph(morph(fg, w, h, false), w, h, true);           // otevření: pryč zrnitý šum
  fg = morph(morph(fg, w, h, true), w, h, false);           // uzavření: díry v dílku (malé, ať se nespojí sousedé)
  // souvislé oblasti
  // vyhlazené barvy; sousední body se spojí jen při podobné barvě → dotýkající se dílky různých barev se oddělí
  const sm = ch.map(a => boxBlur(a, w, h, 1, null));
  // bod se přidá, když se barvou blíží průměru dosud nalezené oblasti (ne jen sousedovi – přes přechody by se oblast „přelila“)
  let mR = 0, mG = 0, mB = 0;
  const similar = (i, j) => Math.abs(sm[0][j] - mR) + Math.abs(sm[1][j] - mG) + Math.abs(sm[2][j] - mB) < 100;
  const seen = new Uint8Array(n), label = new Int32Array(n), boxes = [], stack = [];
  let nextId = 0;
  for (let s0 = 0; s0 < n; s0++) {
    if (!fg[s0] || seen[s0]) continue;
    let x0 = w, y0 = h, x1 = 0, y1 = 0, area = 0, cr = 0, cg = 0, cb = 0, border = 0, sr = 0, sg = 0, sb = 0;
    const id = ++nextId;
    mR = sm[0][s0]; mG = sm[1][s0]; mB = sm[2][s0];
    stack.push(s0); seen[s0] = 1;
    while (stack.length) {
      const j = stack.pop(), x = j % w, y = (j / w) | 0;
      label[j] = id; cr += d[j * 4]; cg += d[j * 4 + 1]; cb += d[j * 4 + 2];
      sr += sm[0][j]; sg += sm[1][j]; sb += sm[2][j];
      if (x <= 2 || y <= 2 || x >= w - 3 || y >= h - 3) border++;
      area++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if ((area & 31) === 0) { mR = sr / area; mG = sg / area; mB = sb / area; } // průběžný průměr barvy
      if (x > 0 && fg[j - 1] && !seen[j - 1] && similar(j, j - 1)) { seen[j - 1] = 1; stack.push(j - 1); }
      if (x < w - 1 && fg[j + 1] && !seen[j + 1] && similar(j, j + 1)) { seen[j + 1] = 1; stack.push(j + 1); }
      if (y > 0 && fg[j - w] && !seen[j - w] && similar(j, j - w)) { seen[j - w] = 1; stack.push(j - w); }
      if (y < h - 1 && fg[j + w] && !seen[j + w] && similar(j, j + w)) { seen[j + w] = 1; stack.push(j + w); }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, touches = (x0 <= 2) + (y0 <= 2) + (x1 >= w - 3) + (y1 >= h - 3);
    if (debug && area >= n * 0.0006) debug.push({ comp: id, x0, y0, x1, y1, area, touches, border, col: [cr / area, cg / area, cb / area].map(Math.round) });
    if (area < n * 0.0006 || Math.max(bw, bh) < 8) continue;           // šum
    if (bw * bh > n * 0.45) continue;                                     // celé pozadí
    if (touches && border > Math.max(25, 0.35 * Math.max(bw, bh) * 3)) continue; // leží podél okraje: myš, hrana stolu, stín
    boxes.push({ x0, y0, x1, y1, area, ids: [id], col: [cr / area, cg / area, cb / area] });
  }
  // kousky téhož dílku (bílý nosník rozdělený otvory): blízko u sebe a stejné barvy → spojit
  const near = (a, b, gap) => a.x0 - gap <= b.x1 && b.x0 - gap <= a.x1 && a.y0 - gap <= b.y1 && b.y0 - gap <= a.y1;
  const sameCol = (a, b) => Math.hypot(a.col[0] - b.col[0], a.col[1] - b.col[1], a.col[2] - b.col[2]) < 60;
  for (let merged = true; merged;) {
    merged = false;
    outer: for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (!near(a, b, 3) || !sameCol(a, b)) continue;
      // jen když se opravdu dotýkají body (ne jen obdélníky): hledej sousední pixely obou oblastí
      let touch = false;
      const xs = Math.max(a.x0, b.x0) - 3, xe = Math.min(a.x1, b.x1) + 3, ys = Math.max(a.y0, b.y0) - 3, ye = Math.min(a.y1, b.y1) + 3;
      for (let y = Math.max(0, ys); y <= Math.min(h - 1, ye) && !touch; y++) for (let x = Math.max(0, xs); x <= Math.min(w - 1, xe) && !touch; x++) {
        if (!a.ids.includes(label[y * w + x])) continue;
        for (let dy = -3; dy <= 3 && !touch; dy++) for (let dx = -3; dx <= 3; dx++) {
          const yy = y + dy, xx = x + dx;
          if (yy >= 0 && yy < h && xx >= 0 && xx < w && b.ids.includes(label[yy * w + xx])) { touch = true; break; }
        }
      }
      if (!touch) continue;
      const A = a.area + b.area;
      boxes[i] = { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1), area: A,
        ids: a.ids.concat(b.ids), col: a.col.map((v, q) => (v * a.area + b.col[q] * b.area) / A) };
      boxes.splice(j, 1); merged = true; break outer;
    }
  }
  // malý kousek ležící celý uvnitř většího dílku (odlesk, rozdělený bílý nosník) se k němu přidá;
  // šikmé dlouhé dílky se jen překrývají obdélníkem, ty zůstanou zvlášť
  boxes.sort((a, b) => b.area - a.area);
  for (let i = boxes.length - 1; i > 0; i--) {
    const b = boxes[i];
    const host = boxes.slice(0, i).find(a => {
      const ix = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), iy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      return ix > 0 && iy > 0 && ix * iy > (b.x1 - b.x0) * (b.y1 - b.y0) * 0.85 && b.area < a.area * 0.25 && sameCol(a, b);
    });
    if (host) { host.x0 = Math.min(host.x0, b.x0); host.y0 = Math.min(host.y0, b.y0); host.x1 = Math.max(host.x1, b.x1); host.y1 = Math.max(host.y1, b.y1); host.ids = host.ids.concat(b.ids); boxes.splice(i, 1); }
  }
  if (debug) {
    const mc = document.createElement('canvas'); mc.width = w; mc.height = h; const mx = mc.getContext('2d'), im = mx.createImageData(w, h);
    for (let i = 0; i < n; i++) { const v = fg[i] ? 255 : Math.min(255, diff[i] * 2); im.data[i * 4] = v; im.data[i * 4 + 1] = fg[i] ? 0 : v; im.data[i * 4 + 2] = fg[i] ? 0 : v; im.data[i * 4 + 3] = 255; }
    mx.putImageData(im, 0, 0);
    debug.push({ T, tNoiseInfo: true, R, w, h, fgShare: fg.reduce((a, b) => a + b, 0) / n, mask: mc.toDataURL() });
  }
  const rows = Math.max(1, h / 6);
  return boxes.sort((a, b) => Math.floor(a.y0 / rows) - Math.floor(b.y0 / rows) || a.x0 - b.x0).slice(0, 40).map(b => {
    const pad = Math.max(6, 0.12 * Math.max(b.x1 - b.x0, b.y1 - b.y0)) / k;
    const x = Math.max(0, b.x0 / k - pad), y = Math.max(0, b.y0 / k - pad);
    const box = { x, y, w: Math.min(bmp.width, b.x1 / k + pad) - x, h: Math.min(bmp.height, b.y1 / k + pad) - y };
    // maska jen tohoto dílku (rozšířená o 3 body), ať ve výřezu nejsou sousední dílky
    const mx0 = Math.floor(x * k), my0 = Math.floor(y * k), mw = Math.ceil(box.w * k) + 1, mh = Math.ceil(box.h * k) + 1;
    const mc = document.createElement('canvas'); mc.width = mw; mc.height = mh;
    const mctx = mc.getContext('2d'), mi = mctx.createImageData(mw, mh), ids = new Set(b.ids);
    for (let yy = 0; yy < mh; yy++) for (let xx = 0; xx < mw; xx++) {
      let on = 0;
      for (let dy = -3; dy <= 3 && !on; dy++) for (let dx = -3; dx <= 3; dx++) {
        const X = mx0 + xx + dx, Y = my0 + yy + dy;
        if (X >= 0 && Y >= 0 && X < w && Y < h && ids.has(label[Y * w + X])) { on = 1; break; }
      }
      mi.data[(yy * mw + xx) * 4 + 3] = on ? 255 : 0;
    }
    mctx.putImageData(mi, 0, 0);
    box.mask = mc; box.maskScale = k; box.maskOrigin = [mx0, my0];
    return box;
  });
}
window.__detect = detectObjects; // pro ladění
function cropBlob(bmp, b, max = 640) {
  const k = Math.min(1, max / Math.max(b.w, b.h));
  const c = document.createElement('canvas'); c.width = Math.round(b.w * k); c.height = Math.round(b.h * k);
  const cx = c.getContext('2d');
  cx.drawImage(bmp, b.x, b.y, b.w, b.h, 0, 0, c.width, c.height);
  if (b.mask) {
    // okolí dílku vybělit (sousední dílky by mátly rozpoznávání)
    const s = k / b.maskScale, [mx0, my0] = b.maskOrigin;
    cx.globalCompositeOperation = 'destination-in';
    cx.imageSmoothingEnabled = true;
    cx.drawImage(b.mask, (mx0 - b.x * b.maskScale) * s, (my0 - b.y * b.maskScale) * s, b.mask.width * s, b.mask.height * s);
    cx.globalCompositeOperation = 'destination-over';
    cx.fillStyle = '#f4f4f4'; cx.fillRect(0, 0, c.width, c.height);
    cx.globalCompositeOperation = 'source-over';
  }
  return new Promise(res => c.toBlob(bl => res({ blob: bl, url: c.toDataURL('image/jpeg', 0.7) }), 'image/jpeg', 0.9));
}
// jistota → barva a slovo (zelená jistý, oranžová spíš ano, červená nejistý)
const confLevel = sc => sc == null ? { col: '#8a8f98', word: '…' } : sc >= 0.8 ? { col: '#16a34a', word: 'jistý' }
  : sc >= 0.6 ? { col: '#ea8a00', word: 'spíš ano' } : { col: '#d01012', word: 'nejistý' };
let overlayCtx = null; // { bmp, boxes } pro překreslení po rozpoznání
function drawOverlay(bmp, boxes, results = []) {
  overlayCtx = { bmp, boxes };
  const k = Math.min(1, 900 / Math.max(bmp.width, bmp.height)), c = $('#camOverlay');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const ctx = c.getContext('2d'); ctx.drawImage(bmp, 0, 0, c.width, c.height);
  const lw = Math.max(2, c.width / 250), fs = Math.max(12, c.width / 45);
  boxes.forEach((b, i) => {
    const res = results[i], sc = res?.items?.[res.choice ?? 0]?.score ?? (res?.items && !res.items.length ? 0 : null);
    const { col } = confLevel(sc);
    ctx.strokeStyle = col; ctx.lineWidth = res && !res.inc ? lw * 0.6 : lw;
    ctx.setLineDash(res && !res.inc ? [lw * 3, lw * 2] : []);
    ctx.strokeRect(b.x * k, b.y * k, b.w * k, b.h * k);
    ctx.setLineDash([]);
    // štítek: číslo a jistota
    const label = `${i + 1}${sc != null ? '  ' + Math.round(sc * 100) + ' %' : ''}`;
    ctx.font = `bold ${fs}px system-ui, sans-serif`;
    const tw = ctx.measureText(label).width + fs * 0.8, th = fs * 1.4;
    const lx = Math.min(b.x * k, c.width - tw), ly = b.y * k > th ? b.y * k - th : b.y * k;
    ctx.fillStyle = col; ctx.fillRect(lx, ly, tw, th);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(label, lx + fs * 0.4, ly + th / 2 + 1);
  });
  c.hidden = false;
}
const redrawOverlay = () => overlayCtx && drawOverlay(overlayCtx.bmp, overlayCtx.boxes, multi);
// klepnutí na obdélník → skok na řádek v seznamu
$('#camOverlay').addEventListener('click', e => {
  if (!overlayCtx) return;
  const c = $('#camOverlay'), r = c.getBoundingClientRect(), k = Math.min(1, 900 / Math.max(overlayCtx.bmp.width, overlayCtx.bmp.height));
  const x = (e.clientX - r.left) * c.width / r.width / k, y = (e.clientY - r.top) * c.height / r.height / k;
  const hits = overlayCtx.boxes.map((b, i) => ({ i, a: b.w * b.h, in: x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h })).filter(h => h.in);
  if (!hits.length) return;
  const row = $(`#multiList [data-k="${hits.sort((a, b) => a.a - b.a)[0].i}"]`);
  row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  row?.animate([{ background: 'var(--chip)' }, { background: 'transparent' }], { duration: 1200 });
});
// proč může být výsledek nejistý a co s tím
function improveTip(m, i) {
  const b = overlayCtx?.boxes[i], bmp = overlayCtx?.bmp, sc = m.items?.[m.choice]?.score ?? 0;
  if (!b || sc >= 0.8) return '';
  const tips = [];
  const edge = Math.min(b.x, b.y, bmp.width - b.x - b.w, bmp.height - b.y - b.h) < Math.max(bmp.width, bmp.height) * 0.01;
  const small = Math.max(b.w, b.h) < Math.max(bmp.width, bmp.height) * 0.08;
  const overlap = overlayCtx.boxes.some((o, j) => j !== i && Math.min(b.x + b.w, o.x + o.w) - Math.max(b.x, o.x) > b.w * 0.25 && Math.min(b.y + b.h, o.y + o.h) - Math.max(b.y, o.y) > b.h * 0.25);
  if (edge) tips.push('je u okraje fotky – posuň ho doprostřed');
  if (small) tips.push('je na fotce malý – foť blíž');
  if (overlap && sc < 0.7) tips.push('leží u jiného dílku – odděl je');
  if (m.items?.length > 1 && m.items[1].score > sc - 0.08) tips.push(`váhá mezi „${m.items[0].name}“ a „${m.items[1].name}“ – vyber ze seznamu`);
  if (!tips.length) tips.push('vyfoť ho samostatně nebo z jiné strany');
  return tips.join('; ');
}
let multi = [];
async function recognizeMany(file) {
  resetCam();
  $('#camStatus').textContent = 'Hledám dílky na fotce…';
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const boxes = detectObjects(bmp);
  drawOverlay(bmp, boxes);
  if (!boxes.length) { $('#camStatus').textContent = 'Na fotce jsem nenašel žádné dílky. Zkus světlý jednobarevný podklad a víc světla.'; return; }
  multi = await Promise.all(boxes.map(async b => ({ ...(await cropBlob(bmp, b)), items: null, choice: 0, part: null, inc: true })));
  renderMulti();
  $('#multiRes').hidden = false; $('#multiAdd').disabled = false;
  let done = 0, next = 0;
  const status = () => $('#camStatus').textContent = done < multi.length ? `Nalezeno ${multi.length} dílků · rozpoznávám ${done}/${multi.length}…` : `Nalezeno ${multi.length} dílků. Zkontroluj výsledky a odškrtni, co nesedí.`;
  status();
  const worker = async () => {
    while (next < multi.length) {
      const m = multi[next++];
      try { const r = await predict(m.blob); m.colors = r.colors; m.items = rerank(r).slice(0, 5).map(x => x.it); } catch { m.items = []; }
      if (!m.items.length) m.inc = false;
      else { m.inc = m.items[0].score >= 0.6; m.part = defaultPartId(m.items[0], m.colors); } // nejisté výsledky nezaškrtávat
      done++; status(); renderMultiRow(multi.indexOf(m)); redrawOverlay();
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  const sure = multi.filter(m => (m.items?.[0]?.score ?? 0) >= 0.8).length, unsure = multi.filter(m => (m.items?.[0]?.score ?? 0) < 0.6).length;
  $('#camStatus').innerHTML = `Nalezeno ${multi.length} dílků: <b style="color:#16a34a">${sure} jistých</b>, ${multi.length - sure - unsure} spíš ano, <b style="color:var(--accent)">${unsure} nejistých</b>.`
    + (unsure ? ' U nejistých je rada, jak to zlepšit, a tlačítko Přefotit. Klepnutím na obdélník skočíš na dílek.' : ' Zkontroluj výsledky a odškrtni, co nesedí.');
}
// víc fotek najednou (z galerie): každá se zpracuje podle režimu, výsledky jsou v jednom seznamu
async function recognizeFiles(files) {
  if (!navigator.onLine) { $('#camStatus').textContent = 'Rozpoznávání potřebuje internet – jsi offline.'; return; }
  resetCam();
  overlayCtx = null; multi = [];
  $('#multiRes').hidden = false; $('#multiAdd').disabled = true;
  $('#camPrev').style.display = 'none';
  const many = camMode === 'many';
  for (let fi = 0; fi < files.length; fi++) {
    $('#camStatus').textContent = `Připravuji fotku ${fi + 1} z ${files.length}…`;
    try {
      const bmp = await createImageBitmap(files[fi], { imageOrientation: 'from-image' });
      const parts = many ? detectObjects(bmp) : [{ x: 0, y: 0, w: bmp.width, h: bmp.height }];
      for (const b of parts) multi.push({ ...(await cropBlob(bmp, b)), items: null, choice: 0, part: null, inc: true, photo: fi + 1 });
    } catch (e) { console.warn('Fotka ' + (fi + 1), e); }
  }
  if (!multi.length) { $('#camStatus').textContent = 'Na vybraných fotkách jsem nenašel žádné dílky.'; return; }
  renderMulti();
  let done = 0, next = 0;
  const status = () => $('#camStatus').textContent = `Rozpoznávám ${done}/${multi.length} dílků z ${files.length} fotek…`;
  status();
  const worker = async () => {
    while (next < multi.length) {
      const m = multi[next++];
      try { const r = await predict(m.blob); m.colors = r.colors; m.items = rerank(r).slice(0, 5).map(x => x.it); } catch { m.items = []; }
      if (!m.items.length) m.inc = false;
      else { m.inc = m.items[0].score >= 0.6; m.part = defaultPartId(m.items[0], m.colors); }
      done++; status(); renderMultiRow(multi.indexOf(m));
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  const sure = multi.filter(m => (m.items?.[0]?.score ?? 0) >= 0.8).length, unsure = multi.filter(m => (m.items?.[0]?.score ?? 0) < 0.6).length;
  $('#camStatus').innerHTML = `Z ${files.length} fotek je ${multi.length} dílků: <b style="color:#16a34a">${sure} jistých</b>, <b style="color:var(--accent)">${unsure} nejistých</b>. Zkontroluj a odškrtni, co nesedí.`;
  $('#multiAdd').disabled = false;
}
// „kam s tím“ pro rozpoznaný dílek
const whereHtml = matches => { const p = matches.find(x => qtyOf(x) > 0) || matches[0]; return p ? `<span class="where">Patří do: ${esc(suggestLoc(p).loc.replace(SEP, ' › '))}</span>` : ''; };
// výchozí barva: ta, kterou už mám, jinak první z katalogu
const defaultPartId = (it, colors) => pickColorPart(catalogMatches(it.id), colors)?.id || '';
function multiRowHtml(m, i) {
  const it = m.items?.[m.choice];
  const head = `<span class="num">${i + 1}</span>`;
  if (!m.items) return `<span class="im"><img src="${m.url}" alt=""></span><span class="tx"><b>${head}Rozpoznávám…</b></span>`;
  if (!it) return `<span class="im"><img src="${m.url}" alt=""></span><span class="tx"><b>${head}Nerozpoznáno</b><span class="tip">Jak zlepšit: ${esc(improveTip({ items: [{ score: 0 }], choice: 0 }, i))}</span>
    <label class="btn retake">${ICON('camera')}Přefotit jen tento dílek<input type="file" accept="image/*" capture="environment" hidden data-retake="${i}"></label></span>`;
  const matches = catalogMatches(it.id);
  return `<span class="im"><img src="${m.url}" alt=""></span>
    <span class="tx"><b>${head}${esc(it.name)}</b>
      <span class="score">#${esc(it.id)} · <b style="color:${confLevel(it.score).col}">${Math.round(it.score * 100)} % ${confLevel(it.score).word}</b>${m.retaken ? ' · přefoceno' : ''}</span>
      ${improveTip(m, i) ? `<span class="tip">Jak zlepšit: ${esc(improveTip(m, i))}</span>` : ''}
      ${it.score < 0.8 ? `<label class="btn retake">${ICON('camera')}Přefotit jen tento dílek<input type="file" accept="image/*" capture="environment" hidden data-retake="${i}"></label>` : ''}
      ${m.part ? `<span class="where">Patří do: ${esc(suggestLoc(getPart(m.part)).loc.replace(SEP, ' › '))}</span>` : ''}
      ${m.items.length > 1 ? `<select data-f="choice" aria-label="Jiný dílek">${m.items.map((x, j) => `<option value="${j}" ${j === m.choice ? 'selected' : ''}>${esc(x.name)} (${Math.round(x.score * 100)} %)</option>`).join('')}</select>` : ''}
      <select data-f="part" aria-label="Barva">${matches.length
        ? matches.map(p => `<option value="${esc(p.id)}" ${p.id === m.part ? 'selected' : ''}>${esc(COLORS[p.color]?.[0] || p.color)}${qtyOf(p) ? ` · mám ${qtyOf(p)}` : ''}</option>`).join('')
        : '<option value="">nový dílek (není v katalogu)</option>'}</select>
    </span>
    <input type="checkbox" data-f="inc" ${m.inc ? 'checked' : ''} aria-label="Přidat">`;
}
function renderMulti() {
  $('#multiList').innerHTML = multi.map((m, i) => `<div class="li mrow ${m.inc ? '' : 'off'}" data-k="${i}">${multiRowHtml(m, i)}</div>`).join('');
  updateMultiBtn();
}
function renderMultiRow(i) {
  const row = $(`#multiList [data-k="${i}"]`); if (!row) return;
  row.innerHTML = multiRowHtml(multi[i], i); row.classList.toggle('off', !multi[i].inc); updateMultiBtn();
}
const updateMultiBtn = () => { $('#multiAdd span').textContent = `Přidat do evidence (${multi.filter(m => m.inc && m.items?.length).length} ks)`; };
$('#multiList').addEventListener('change', async e => {
  if (e.target.dataset.retake != null) {
    const i = +e.target.dataset.retake, f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const m = multi[i]; m.items = null; renderMultiRow(i);
    try {
      const r = await predict(await shrink(f));
      m.colors = r.colors; m.items = rerank(r).slice(0, 5).map(x => x.it); m.choice = 0; m.retaken = true;
      m.url = URL.createObjectURL(f);
      if (m.items.length) { m.inc = m.items[0].score >= 0.6; m.part = defaultPartId(m.items[0], m.colors); } else m.inc = false;
    } catch { m.items = []; }
    renderMultiRow(i); redrawOverlay(); return;
  }
  const row = e.target.closest('[data-k]'); if (!row) return;
  const m = multi[+row.dataset.k], f = e.target.dataset.f;
  if (f === 'inc') m.inc = e.target.checked;
  if (f === 'choice') { m.choice = +e.target.value; m.part = defaultPartId(m.items[m.choice], m.colors); }
  if (f === 'part') m.part = e.target.value;
  renderMultiRow(+row.dataset.k); redrawOverlay();
});
$('#multiAdd').onclick = () => {
  const box = joinLoc($('#multiCase').value.trim(), $('#multiComp').value.trim()), counts = new Map();
  for (const m of multi) {
    if (!m.inc || !m.items?.length) continue;
    const p = m.part ? getPart(m.part) : partForResult(m.items[m.choice], m.colors);
    counts.set(p, (counts.get(p) || 0) + 1);
  }
  for (const [p, n] of counts) {
    const target = box || suggestLoc(p).loc;
    setRec(p, 'qty', qtyOf(p) + n);
    setRec(p, 'loc', target);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  $('#camStatus').textContent = `Přidáno ${total} ks (${counts.size} druhů)` + (box ? ` do ${box.replace(SEP, ' › ')}.` : ', každý do svého navrženého místa.');
  $('#multiAdd').disabled = true;
};

// ---------- obsah přihrádky: plná přihrádka → co v ní je ----------
// Brickognize pozná jen jeden dílek na snímek, proto se fotka rozřeže na překrývající se výřezy
// a hlasy z nich se sečtou (celá fotka má dvojnásobnou váhu).
let binItems = [];
function tiles(bmp) {
  const cols = 3, rows = Math.max(2, Math.round(cols * bmp.height / bmp.width));
  const w = bmp.width / cols * 1.3, h = bmp.height / rows * 1.3, out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    out.push({ x: Math.max(0, Math.min(bmp.width - w, c * bmp.width / cols - (w - bmp.width / cols) / 2)),
               y: Math.max(0, Math.min(bmp.height - h, r * bmp.height / rows - (h - bmp.height / rows) / 2)), w, h });
  }
  return out;
}
async function recognizeBin(file) {
  resetCam();
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  drawOverlay(bmp, []);
  const jobs = [{ x: 0, y: 0, w: bmp.width, h: bmp.height, weight: 2 }, ...tiles(bmp).map(t => ({ ...t, weight: 1 }))];
  let done = 0, next = 0;
  const votes = new Map();
  const status = () => $('#camStatus').textContent = `Prohlížím přihrádku… ${done}/${jobs.length}`;
  status();
  const worker = async () => {
    while (next < jobs.length) {
      const j = jobs[next++];
      try {
        const items = await predict((await cropBlob(bmp, j, 800)).blob);
        items.slice(0, 3).forEach(it => {
          const v = votes.get(it.id) || { it, score: 0 };
          v.score += it.score * j.weight; votes.set(it.id, v);
        });
      } catch {}
      done++; status();
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  const sorted = [...votes.values()].sort((a, b) => b.score - a.score);
  if (!sorted.length) { $('#camStatus').textContent = 'Nepodařilo se nic rozpoznat. Zkus ostřejší fotku s víc světlem.'; return; }
  const max = sorted[0].score;
  binItems = sorted.filter(v => v.score >= max * 0.12).slice(0, 12)
    .map(v => ({ ...v, inc: v.score >= max * 0.3, part: ownedOrAll(catalogMatches(v.it.id)).length > 1 ? '*' : defaultPartId(v.it) }));
  renderBin();
  const topM = catalogMatches(binItems[0].it.id), top = topM.find(p => qtyOf(p) > 0) || topM[0];
  const [c, comp] = splitLoc(top ? suggestLoc(top).loc : '');
  $('#binCase').value = c; $('#binComp').value = comp;
  $('#binRes').hidden = false; $('#binSave').disabled = false;
  $('#camStatus').textContent = 'V přihrádce je nejspíš (seřazeno podle četnosti). Odškrtni, co tam není, a zkontroluj barvu:';
}
function renderBin() {
  const max = binItems[0].score;
  $('#binList').innerHTML = binItems.map((v, i) => {
    const matches = catalogMatches(v.it.id);
    return `<div class="li mrow ${v.inc ? '' : 'off'}" data-k="${i}">
      <span class="im"><img src="${esc(v.it.img_url)}" alt=""></span>
      <span class="tx"><b>${esc(v.it.name)}</b>
        <span class="score">#${esc(v.it.id)} · ${Math.round(v.score / max * 100)} % (podle četnosti)</span>
        <select data-f="part" aria-label="Barva">${ownedOrAll(matches).length > 1 ? `<option value="*" ${v.part === '*' ? 'selected' : ''}>všechny moje barvy (${ownedOrAll(matches).length})</option>` : ''}${matches.length
          ? matches.map(p => `<option value="${esc(p.id)}" ${p.id === v.part ? 'selected' : ''}>${esc(COLORS[p.color]?.[0] || p.color)}${qtyOf(p) ? ` · mám ${qtyOf(p)}` : ''}${rec(p).loc ? ' · teď v ' + esc(rec(p).loc.replace(SEP, ' › ')) : ''}</option>`).join('')
          : '<option value="">nový dílek (není v katalogu)</option>'}</select>
      </span>
      <input type="checkbox" data-f="inc" ${v.inc ? 'checked' : ''} aria-label="Je v přihrádce">
    </div>`;
  }).join('');
  $('#binSave span').textContent = `Uložit jako obsah přihrádky (${binItems.filter(v => v.inc).length} druhů)`;
}
$('#binList').addEventListener('change', e => {
  const row = e.target.closest('[data-k]'); if (!row) return;
  const v = binItems[+row.dataset.k];
  if (e.target.dataset.f === 'inc') v.inc = e.target.checked;
  if (e.target.dataset.f === 'part') v.part = e.target.value;
  renderBin();
});
$('#binSave').onclick = () => {
  const loc = joinLoc($('#binCase').value.trim(), $('#binComp').value.trim());
  if (!loc) { alert('Vyplň aspoň krabici.'); return; }
  const chosen = binItems.filter(v => v.inc);
  for (const v of chosen) {
    const targets = v.part === '*' ? ownedOrAll(catalogMatches(v.it.id)) : [v.part ? getPart(v.part) : partForResult(v.it)];
    targets.forEach(p => setRec(p, 'loc', loc));
  }
  $('#camStatus').textContent = `Uloženo ${chosen.length} druhů do ${loc.replace(SEP, ' › ')}. Počty kusů se nemění – uprav je v detailu dílku.`;
  $('#binSave').disabled = true;
};

// ---------- zpětná vazba: pošle stav stránky na server (feedback/) ----------
function openFeedback() {
  const n = recogLog.filter(r => r.photo?.dataUrl).length;
  $('#fbPhotosLbl').textContent = n ? `Přiložit fotky z rozpoznávání (${n})` : 'Žádné fotky z rozpoznávání';
  $('#fbPhotos').disabled = !n; $('#fbStatus').textContent = ''; $('#fbSend').disabled = false;
  openModal($('#fbDlg'));
}
async function collectFeedback() {
  const photos = $('#fbPhotos').checked;
  let cached = null;
  try { cached = { keys: await caches.keys(), sw: !!navigator.serviceWorker?.controller }; } catch {}
  return {
    note: $('#fbNote').value.trim(),
    when: new Date().toISOString(),
    page: { url: location.href, baseUrl, online: navigator.onLine, server: online, secure: window.isSecureContext,
      standalone: matchMedia('(display-mode: standalone)').matches, cached },
    device: { ua: navigator.userAgent, lang: navigator.language, screen: `${screen.width}x${screen.height}@${devicePixelRatio}`,
      viewport: `${innerWidth}x${innerHeight}`, memory: navigator.deviceMemory, cores: navigator.hardwareConcurrency,
      webgl: viewerOk, camera: !!navigator.mediaDevices?.getUserMedia },
    ui: { state, camMode, open: $$('.modal.open').map(m => m.id), status: $('#camStatus').textContent },
    recognitions: recogLog.map(r => ({ ...r, photo: photos ? r.photo : (r.photo ? { ...r.photo, dataUrl: undefined } : null), overlay: photos ? r.overlay : null })),
    log: window.__log,
    data: { items: store, custom, meta, parts: PARTS.length },
  };
}
$('#fbSend').onclick = async () => {
  $('#fbSend').disabled = true; $('#fbStatus').textContent = 'Odesílám…';
  const payload = await collectFeedback();
  try {
    const r = await fetch('api/feedback', { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify(payload) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    $('#fbStatus').textContent = `Odesláno (${d.id}). Díky!`; $('#fbNote').value = '';
  } catch (e) {
    // bez serveru (např. GitHub Pages) – ulož jako soubor
    downloadBlob(new Blob([JSON.stringify(payload)], { type:'application/json' }), `lego-zpetna-vazba-${Date.now()}.json`);
    $('#fbStatus').textContent = 'Server není dostupný – zpětná vazba se stáhla jako soubor.';
    $('#fbSend').disabled = false;
  }
};

// ---------- nákupy: BrickLink Wanted List (XML) a CSV z dílků pod minimem ----------
// barvy LDraw → BrickLink (pro import do BrickLinku)
const LD_TO_BL = { 0: 11, 1: 7, 2: 6, 3: 39, 4: 5, 5: 47, 7: 9, 8: 10, 10: 36, 14: 3, 15: 1, 19: 2, 25: 4, 26: 71, 27: 34, 28: 69,
  29: 104, 30: 157, 31: 154, 33: 14, 34: 20, 35: 108, 36: 17, 37: 50, 40: 13, 42: 16, 43: 15, 46: 19, 47: 12, 52: 51, 57: 98,
  70: 88, 71: 86, 72: 85, 73: 42, 80: 67, 84: 150, 85: 89, 92: 28, 179: 95, 191: 110, 212: 105, 226: 103, 272: 63, 288: 80,
  297: 115, 308: 120, 320: 59, 321: 153, 322: 156, 323: 152, 326: 158, 330: 155, 353: 220, 378: 48 };
const blId = p => p.bl || (p.part || '').replace(/[a-z]$/, '');
function shoppingList() { return PARTS.filter(isLow).map(p => ({ p, need: missing(p) })); }
function renderShopping() {
  const list = shoppingList();
  $('#shopInfo').textContent = list.length ? `Pod minimem je ${list.length} druhů, celkem chybí ${list.reduce((s, x) => s + x.need, 0)} ks.`
    : 'Nic nechybí. Minimum nastavíš v detailu dílku (pole „Minimum“).';
  $('#shopXml').disabled = $('#shopCsv').disabled = $('#shopShow').disabled = !list.length;
}
$('#shopShow').onclick = () => { state.src = 'low'; state.cat = ''; closeAll(); render(); };
$('#shopXml').onclick = () => {
  const x = s => String(s).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
  const xml = '<INVENTORY>\n' + shoppingList().map(({ p, need }) =>
    `  <ITEM><ITEMTYPE>P</ITEMTYPE><ITEMID>${x(blId(p))}</ITEMID>${LD_TO_BL[p.color] != null ? `<COLOR>${LD_TO_BL[p.color]}</COLOR>` : ''}<MINQTY>${need}</MINQTY></ITEM>`).join('\n') + '\n</INVENTORY>\n';
  downloadBlob(new Blob([xml], { type: 'application/xml' }), `bricklink-wanted-${new Date().toISOString().slice(0, 10)}.xml`);
};
$('#shopCsv').onclick = () => {
  const q = s => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const csv = ['Díl;Název;Barva;Mám;Minimum;Chybí;Krabice'].concat(shoppingList().map(({ p, need }) =>
    [blId(p), p.title, COLORS[p.color]?.[0] || p.color, qtyOf(p), rec(p).min, need, (rec(p).loc || '').replace(SEP, ' › ')].map(q).join(';'))).join('\r\n');
  downloadBlob(new Blob(['\ufeff' + csv], { type: 'text/csv' }), `nakup-${new Date().toISOString().slice(0, 10)}.csv`);
};

// ---------- data: export / import ----------
// ---------- aplikace do telefonu a offline režim ----------
const MODELS_CACHE = 'ldraw-v1';
let installPrompt = null;
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(err => console.warn('Service worker:', err));
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; $('#installBtn').hidden = false; });
addEventListener('appinstalled', () => { installPrompt = null; $('#installBtn').hidden = true; });
$('#installBtn').onclick = async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; $('#installBtn').hidden = true; };
const mb = n => (n / 1048576).toFixed(0) + ' MB';
async function refreshPwaInfo() {
  const sw = 'serviceWorker' in navigator && window.isSecureContext;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  let txt = standalone ? 'Běží jako nainstalovaná aplikace. ' : '';
  if (!sw) {
    txt += 'Offline režim a instalace potřebují HTTPS (např. GitHub Pages).';
  } else {
    const cached = (await (await caches.open(MODELS_CACHE)).keys()).length;
    const total = (await (await fetch('data/ldraw-files.json')).json()).length;
    const est = await navigator.storage?.estimate?.();
    txt += `Stránka funguje i bez internetu (kromě rozpoznávání). 3D modely offline: ${cached} z ${total} souborů` +
      (est ? ` · zabráno ${mb(est.usage)} z ${mb(est.quota)}.` : '.');
    $('#offlineBtn').hidden = cached >= total;
    $('#offlineClear').hidden = !cached;
    if (!standalone && /iPhone|iPad/.test(navigator.userAgent)) txt += ' Na iPhonu aplikaci přidáš přes Sdílet → Přidat na plochu.';
  }
  $('#pwaInfo').textContent = txt;
}
$('#offlineBtn').onclick = async () => {
  const btn = $('#offlineBtn'), prog = $('#offlineProg');
  btn.disabled = true; prog.hidden = false;
  try {
    await navigator.storage?.persist?.(); // ať prohlížeč offline data sám nesmaže
    const files = await (await fetch('data/ldraw-files.json')).json();
    const cache = await caches.open(MODELS_CACHE), have = new Set((await cache.keys()).map(r => new URL(r.url).pathname));
    const base = new URL('ldraw/parts/', location.href);
    const todo = files.map(f => new URL(f, base)).filter(u => !have.has(u.pathname));
    prog.max = todo.length; prog.value = 0;
    for (let i = 0; i < todo.length; i += 40) {
      await cache.addAll(todo.slice(i, i + 40).map(u => u.href));
      prog.value = Math.min(todo.length, i + 40);
    }
  } catch (e) { alert('Stahování se přerušilo: ' + e.message + '. Zkus to znovu, pokračuje se tam, kde skončilo.'); }
  btn.disabled = false; prog.hidden = true; refreshPwaInfo();
};
$('#offlineClear').onclick = async () => {
  if (!confirm('Smazat stažené 3D modely a obrázky? Evidence zůstane.')) return;
  await caches.delete(MODELS_CACHE); await caches.delete('images-v1'); refreshPwaInfo();
};

function drawPhoneQr() {
  const qr = qrcode(0, 'M'); qr.addData(baseUrl); qr.make();
  const c = $('#phoneQr'), ctx = c.getContext('2d'), n = qr.getModuleCount(), m = Math.floor(c.width / (n + 4)), o = Math.floor((c.width - n * m) / 2);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) ctx.fillRect(o + x * m, o + y * m, m, m);
  $('#phoneUrl').innerHTML = `Naskenuj fotoaparátem telefonu. Telefon musí být ve stejné Wi-Fi (nebo na hotspotu z tohoto počítače – <code>./hotspot.sh start</code>).<br><b>${esc(baseUrl)}</b>`;
}
$('#logoutBtn').onclick = () => { try { localStorage.removeItem(AUTH_KEY); } catch {} location.reload(); };
// ---------- připojení ke sdílené evidenci ----------
function refreshGhBox() {
  const on = ghOn();
  $('#ghForm').hidden = on; $('#ghActions').hidden = !on;
  if (!on) { $('#ghRepo').value ||= window.APP_CONFIG?.dataRepo || ''; $('#ghQrRow').hidden = true; }
  const t = d => d.toLocaleString('cs', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
  $('#ghStatus').innerHTML = !on
    ? 'Zadej soukromý repozitář a token s právem <b>Contents: Read and write</b> jen k němu. Postup je v README.'
    : `Připojeno k <b>${esc(gh.repo)}</b>. ` + (ghState.error ? `<span style="color:var(--accent)">Chyba: ${esc(ghState.error)}</span>`
      : pending.size ? `Čeká na uložení: ${pending.size} změn.` : ghState.last ? `Naposledy synchronizováno ${t(ghState.last)}.` : '');
}
$('#ghConnectBtn').onclick = async () => {
  const repo = $('#ghRepo').value, token = $('#ghToken').value;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '')) || !token.trim()) {
    $('#ghStatus').textContent = 'Vyplň repozitář ve tvaru vlastník/název a token.'; return;
  }
  $('#ghConnectBtn').disabled = true; $('#ghStatus').textContent = 'Připojuji…';
  try { await ghConnect(repo, token); $('#ghToken').value = ''; refreshGhBox(); render(); }
  catch (e) { $('#ghStatus').textContent = 'Nepodařilo se připojit: ' + e.message; }
  $('#ghConnectBtn').disabled = false;
};
$('#ghSyncBtn').onclick = () => sync();
$('#ghOffBtn').onclick = () => {
  if (!confirm('Odpojit toto zařízení od sdílené evidence? Data v repozitáři zůstanou, tady zůstane poslední stav.')) return;
  ghDisconnect(); refreshGhBox();
};
$('#ghQrBtn').onclick = () => {
  // připojení se předá v části adresy za #, která se na server neposílá
  const link = baseUrl + '#gh=' + btoa(JSON.stringify({ r: gh.repo, t: gh.token })).replace(/=+$/, '');
  const qr = qrcode(0, 'L'); qr.addData(link); qr.make();
  const c = $('#ghQr'), ctx = c.getContext('2d'), n = qr.getModuleCount(), m = Math.floor(c.width / (n + 4)), o = Math.floor((c.width - n * m) / 2);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) ctx.fillRect(o + x * m, o + y * m, m, m);
  $('#ghQrRow').hidden = !$('#ghQrRow').hidden;
};
async function connectFromLink(b64) {
  try {
    const { r, t } = JSON.parse(atob(b64));
    if (ghOn() && gh.repo === r && gh.token === t) return;
    await ghConnect(r, t);
    alert('Připojeno ke sdílené evidenci ' + r + '.');
  } catch (e) { alert('Připojení z odkazu se nepodařilo: ' + e.message); }
}
function openMore() {
  $('#logoutRow').hidden = !PW_HASH;
  refreshPwaInfo(); drawPhoneQr(); refreshGhBox(); renderShopping();
  $('#syncInfo').textContent = ghOn() ? 'Evidence je sdílená přes GitHub. Export se hodí jako záloha.'
    : online ? 'Evidence se sdílí přes místní server (server.py).'
    : 'Evidence je jen v tomto prohlížeči. Pro sdílení připoj GitHub výše, nebo přenes export.';
  openModal($('#moreDlg'));
}
$('#exp').onclick = () => downloadBlob(new Blob([JSON.stringify({ items: store, custom, meta }, null, 1)], { type:'application/json' }),
  `lego-evidence-${new Date().toISOString().slice(0, 10)}.json`);
$('#imp').onclick = () => $('#impf').click();
$('#impf').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!confirm('Nahradit současnou evidenci načteným souborem?')) return;
    store = d.items || {}; custom = d.custom || {}; if (d.meta?.owned) meta.owned = d.meta.owned;
    Object.values(custom).forEach(addCustom); PARTS.forEach(p => byId.set(p.id, p));
    saveAll(); closeAll(); render();
  } catch { alert('Soubor se nepodařilo načíst.'); }
};

// ---------- odkazy z QR kódů: #box=… / #part=… ----------
function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (!h) return;
  history.replaceState(null, '', location.pathname); // aby Zpět nevracel na štítek
  if (h.startsWith('gh=')) connectFromLink(h.slice(3));
  else if (h === 'cam') openCam();
  else if (h === 'boxes') openBoxes();
  else if (h.startsWith('box=')) openBox(h.slice(4));
  else if (h.startsWith('case=')) openCase(h.slice(5));
  else if (h.startsWith('b=')) { const l = boxNames().find(([n]) => shortCode(n) === h.slice(2)); l ? openBox(l[0]) : alert('Tahle přihrádka v evidenci na tomto zařízení není.'); }
  else if (h.startsWith('c=')) { const c = caseNames().find(([n]) => shortCode(n) === h.slice(2)); c ? openCase(c[0]) : alert('Tahle krabice v evidenci na tomto zařízení není.'); }
  else if (h.startsWith('p=')) { const p = getPart(h.slice(2)); if (p) openPart(p); }
  else if (h.startsWith('part=')) { const p = getPart(h.slice(5)); if (p) openPart(p); }
}
addEventListener('hashchange', route);
addEventListener('focus', () => (online || ghOn()) && sync());
addEventListener('online', () => ghOn() && ghFlush());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && pending.size) { clearTimeout(ghTimer); ghFlush(); } });
setInterval(() => (online || ghOn()) && document.visibilityState === 'visible' && sync(), 20000);

// ---------- otevřeno z hotspotu (okno „přihlásit se k síti“) ----------
if (/[?&]portal=1/.test(location.search)) {
  const bar = document.createElement('div');
  bar.className = 'portalbar';
  const url = location.origin + location.pathname;
  bar.innerHTML = `<span>Otevřeno z hotspotu LEGO-dilky. Kamera a instalace aplikace fungují až v prohlížeči.</span>
    <button class="btn primary" id="portalDone">${ICON('check')}Pokračovat v prohlížeči</button>`;
  $('main').prepend(bar);
  history.replaceState(null, '', location.pathname + location.hash);
  $('#portalDone').onclick = async () => {
    try { await fetch('api/portal-done', { method: 'POST' }); } catch {}
    bar.innerHTML = `<span>Hotovo. Teď otevři v prohlížeči (Chrome / Safari) adresu <b>${esc(url)}</b> – můžeš ji zkopírovat.</span>
      <button class="btn" id="portalCopy">Kopírovat adresu</button>`;
    $('#portalCopy').onclick = () => navigator.clipboard?.writeText(url).then(() => { $('#portalCopy').textContent = 'Zkopírováno'; }, () => {});
  };
}

render();
sync().finally(route);
