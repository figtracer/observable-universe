// A photograph's page: the zoomable picture with its markers, the table of objects, and the single-frame comparison.
// The page names its photograph with <body data-photo="…">; everything else comes from catalog.js.
import { objects as O, photos } from './catalog.js';

const slug = document.body.dataset.photo, im = photos[slug], model = im.model;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (sel, el = document) => el.querySelector(sel);

/* ---------- sky coordinates ---------- */
const D2R = Math.PI / 180;
function fwd(p, ra, dec) {
  const a = ra * D2R, d = dec * D2R, a0 = p.ra0 * D2R, d0 = p.dec0 * D2R;
  const c = Math.sin(d0) * Math.sin(d) + Math.cos(d0) * Math.cos(d) * Math.cos(a - a0);
  const x = Math.cos(d) * Math.sin(a - a0) / c;
  const y = (Math.cos(d0) * Math.sin(d) - Math.sin(d0) * Math.cos(d) * Math.cos(a - a0)) / c;
  let X = -x * p.flip, Y = -y; const f = 1 + p.k * (X * X + Y * Y); X *= f; Y *= f;
  return [p.M[0][0] * X + p.M[0][1] * Y + p.M[0][2], p.M[1][0] * X + p.M[1][1] * Y + p.M[1][2]];
}
function inv(p, fx, fy) {
  const M = p.M, det = M[0][0] * M[1][1] - M[0][1] * M[1][0];
  const u = fx - M[0][2], v = fy - M[1][2];
  const Xd = (M[1][1] * u - M[0][1] * v) / det, Yd = (-M[1][0] * u + M[0][0] * v) / det;
  let X = Xd, Y = Yd;
  for (let i = 0; i < 6; i++) { const f = 1 + p.k * (X * X + Y * Y); X = Xd / f; Y = Yd / f; }
  const x = -X / p.flip, y = -Y, rho = Math.hypot(x, y), d0 = p.dec0 * D2R, a0 = p.ra0 * D2R;
  if (rho < 1e-12) return [p.ra0, p.dec0];
  const c = Math.atan(rho);
  const dec = Math.asin(Math.cos(c) * Math.sin(d0) + y * Math.sin(c) * Math.cos(d0) / rho);
  const ra = a0 + Math.atan2(x * Math.sin(c), rho * Math.cos(d0) * Math.cos(c) - y * Math.sin(d0) * Math.sin(c));
  return [((ra / D2R) % 360 + 360) % 360, dec / D2R];
}
const fmtRA = ra => { const h = ra / 15, hh = Math.floor(h), mm = Math.floor((h - hh) * 60); return `${hh}h ${String(mm).padStart(2, '0')}m`; };
const fmtDec = d => { const s = d < 0 ? '−' : '+', a = Math.abs(d), dd = Math.floor(a), mm = Math.floor((a - dd) * 60); return `${s}${dd}° ${String(mm).padStart(2, '0')}′`; };

// Objects nearest first; the Milky Way, which we are inside, leads. The table and Previous/Next share this order.
const order = Object.keys(im.spots).sort((a, b) => (O[a].dist ?? 0) - (O[b].dist ?? 0));

/* ---------- explorer ---------- */
const TICKS = 'M15 1v9M15 20v9M1 15h9M20 15h9';
const root = $('#explore');
root.innerHTML = `
  <div class="stage-wrap">
    <div class="stage" tabindex="0" aria-label="Photograph of the night sky. Drag to pan, scroll or pinch to zoom, arrow keys to move.">
      <div class="world">
        <img alt="${im.alt}" draggable="false">
        <svg class="lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg>
        <div class="spots"></div>
      </div>
      <div class="hud hud-top">
        <button class="btn" id="t-labels" aria-pressed="true">Labels</button>
        <button class="btn" id="t-lines" aria-pressed="true">Lines</button>
        <button class="btn tour" id="t-tour" aria-pressed="false">Tour</button>
      </div>
      <p class="hint">Drag to look around · click, then scroll to zoom · select a marker</p>
      <div class="hud hud-bottom">
        <div class="zoom">
          <button id="z-full" aria-label="Explore full screen" aria-pressed="false"></button>
          <button id="z-in" aria-label="Zoom in">+</button>
          <button id="z-out" aria-label="Zoom out">−</button>
          <button id="z-reset" aria-label="Reset view"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M12 1.8v2.6H9.4"/></svg></button>
        </div>
        <div class="readout">
          <span class="moon"><i></i><span>Full Moon<br>to scale</span></span>
          <span class="coord">RA <b id="ra">—</b><br>Dec <b id="dec">—</b></span>
        </div>
      </div>
    </div>
    <aside class="card" aria-live="polite" hidden>
      <div class="tour-bar"><i></i></div>
      <button class="card-close" aria-label="Close details">×</button>
      <div class="wrap"><div class="card-in"></div></div>
    </aside>
  </div>`;
const wrap = $('.stage-wrap', root), stage = $('.stage', root), world = $('.world', root), photo = $('.world > img', root);
const spotsEl = $('.spots', root), linesEl = $('.lines', root), hint = $('.hint', root);
const card = $('.card', root), cardIn = $('.card-in', root), prog = $('.tour-bar i', root);
const moon = $('.moon i', root), raEl = $('#ra'), decEl = $('#dec');
const tbody = $('#objects tbody');
let Wb = 0, Hb = 0, s = 1, tx = 0, ty = 0, minS = 1, coverS = 1, maxS = 8, selected = null, anim = null;

function layout() {
  const r = stage.getBoundingClientRect(), a = model.aspect;
  if (r.width / r.height > a) { Hb = r.height; Wb = Hb * a; } else { Wb = r.width; Hb = Wb / a; }
  world.style.width = Wb + 'px'; world.style.height = Hb + 'px';
  minS = 1; coverS = Math.max(r.width / Wb, r.height / Hb);
  maxS = Math.max(6, (4800 / Wb) * 1.4);
}
function clamp() {
  const r = stage.getBoundingClientRect();
  s = Math.min(maxS, Math.max(minS, s));
  const w = Wb * s, h = Hb * s;
  tx = w <= r.width ? (r.width - w) / 2 : Math.min(0, Math.max(r.width - w, tx));
  ty = h <= r.height ? (r.height - h) / 2 : Math.min(0, Math.max(r.height - h, ty));
}
function apply() {
  world.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${s})`;
  world.style.setProperty('--inv', (1 / s).toFixed(4));
  const rel = s / coverS;
  spotsEl.querySelectorAll('.spot').forEach(d => d.classList.toggle('quiet', rel < (im.minz[d.dataset.id] || 0)));
  const a = fwd(model, model.ra0, model.dec0), b = fwd(model, model.ra0, model.dec0 + 0.52); // the Moon is about 0.52° wide
  const px = Math.hypot((b[0] - a[0]) * Wb, (b[1] - a[1]) * Hb) * s;
  moon.style.width = moon.style.height = Math.max(3, Math.min(60, px)) + 'px';
}
function zoomAt(f, cx, cy) {
  const ns = Math.min(maxS, Math.max(minS, s * f)), k = ns / s;
  tx = cx - (cx - tx) * k; ty = cy - (cy - ty) * k; s = ns; clamp(); apply();
}
const home = () => { const r = stage.getBoundingClientRect(); return { s: coverS, tx: (r.width - Wb * coverS) / 2, ty: (r.height - Hb * coverS) / 2 }; };
function centerOn(fx, fy, S) {
  const r = stage.getBoundingClientRect(), ns = Math.min(maxS, Math.max(minS, S));
  // On a wide screen the details card covers the right of the photo, so centre in what is left of it.
  const offX = matchMedia('(min-width: 960px)').matches && !card.hidden ? -180 : 0;
  return { s: ns, tx: r.width / 2 + offX - fx * Wb * ns, ty: r.height / 2 - fy * Hb * ns };
}
function flyTo(target, ms = 1700) {
  cancelAnim();
  // A function target is aimed again on every frame, so a flight to an object still lands on it
  // when the stage changes size on the way (the window is resized, or the web fonts arrive and move the header).
  const aim = typeof target === 'function' ? target : null;
  const centre = (g, r) => ({ x: (r.width / 2 - g.tx) / (Wb * g.s), y: (r.height / 2 - g.ty) / (Hb * g.s), s: g.s });
  if (reduce) { const g = aim ? aim() : target; s = g.s; tx = g.tx; ty = g.ty; clamp(); apply(); return Promise.resolve(); }
  const r0 = stage.getBoundingClientRect();
  const c0 = centre({ s, tx, ty }, r0);
  let c1 = centre(aim ? aim() : target, r0);
  const dist = Math.hypot(c1.x - c0.x, c1.y - c0.y);
  const dip = Math.min(0.85, dist * 2.2);
  stage.setAttribute('aria-busy', 'true'); // until the flight lands or is interrupted
  return new Promise(res => {
    const t0 = performance.now();
    const step = now => {
      const r = stage.getBoundingClientRect();
      if (aim) c1 = centre(aim(), r);
      const t = Math.min(1, (now - t0) / ms), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const ls = Math.log(c0.s) * (1 - e) + Math.log(c1.s) * e - dip * Math.sin(Math.PI * e) * Math.log(Math.max(c0.s, c1.s, 1.5));
      s = Math.max(minS, Math.exp(ls));
      const cx = c0.x + (c1.x - c0.x) * e, cy = c0.y + (c1.y - c0.y) * e;
      tx = r.width / 2 - cx * Wb * s;
      ty = r.height / 2 - cy * Hb * s;
      clamp(); apply();
      if (t < 1) anim = requestAnimationFrame(step); else { anim = null; stage.removeAttribute('aria-busy'); res(); }
    };
    anim = requestAnimationFrame(step);
  });
}
function cancelAnim() { if (anim) cancelAnimationFrame(anim); anim = null; stage.removeAttribute('aria-busy'); }

function buildSpots() {
  spotsEl.innerHTML = '';
  for (const [id, [fx, fy]] of Object.entries(im.spots)) {
    const o = O[id], d = document.createElement('div');
    d.className = 'spot' + (im.leftLabels.includes(id) ? ' left' : '');
    d.style.left = fx * 100 + '%'; d.style.top = fy * 100 + '%'; d.dataset.id = id;
    d.innerHTML = `<button type="button" aria-label="${o.name}"><svg viewBox="0 0 30 30" aria-hidden="true"><path class="under" d="${TICKS}"/><path class="over" d="${TICKS}"/></svg><span class="tag">${o.name}</span></button>`;
    $('button', d).addEventListener('click', e => { e.stopPropagation(); stopTour(); select(id, true); });
    spotsEl.appendChild(d);
  }
  // Constellation lines stop short of each star, as on an atlas, so they never cross a marker.
  // The line layer's units are percentages of each side, so the gap is measured in the photo's own proportions.
  const P = id => im.spots[id] || im.extra[id], gap = 1.5;
  linesEl.innerHTML = im.lines.map(([a, b]) => {
    const p = P(a), q = P(b), dx = (q[0] - p[0]) * 100 * model.aspect, dy = (q[1] - p[1]) * 100, len = Math.hypot(dx, dy);
    if (len <= gap * 2.5) return '';
    const ux = dx / len * gap / model.aspect, uy = dy / len * gap;
    return `<line x1="${p[0] * 100 + ux}" y1="${p[1] * 100 + uy}" x2="${q[0] * 100 - ux}" y2="${q[1] * 100 - uy}"/>`;
  }).join('');
}

function renderCard(id) {
  const o = O[id], i = order.indexOf(id);
  const elsewhere = Object.entries(photos).filter(([k, p]) => k !== slug && p.spots[id]);
  cardIn.innerHTML = `
    <p class="kind">${o.kind}</p>
    <h2>${o.name}</h2>
    <dl class="spec">
      <div><dt>Distance</dt><dd>${o.distLabel}</dd></div>
      ${o.coords ? `<div><dt>Position</dt><dd>${o.coords}</dd></div>` : ''}
    </dl>
    <p class="fact">${o.fact}</p>
    <div class="nav">
      <button class="btn" data-go="${order[(i - 1 + order.length) % order.length]}">← Previous</button>
      <button class="btn" data-go="${order[(i + 1) % order.length]}">Next →</button>
      ${elsewhere.map(([k, p]) => `<a class="btn" href="/${k}/#${id}">See it at ${p.focal}</a>`).join('')}
      <button class="btn" data-share>${canShare ? 'Share' : 'Copy link'}</button>
    </div>`;
  $('[data-share]', cardIn).addEventListener('click', e => shareLink(e.currentTarget, o));
  cardIn.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { stopTour(); select(b.dataset.go, true); }));
}
function select(id, fly) {
  selected = id;
  spotsEl.querySelectorAll('.spot').forEach(d => d.classList.toggle('on', d.dataset.id === id));
  tbody.querySelectorAll('tr').forEach(tr => tr.classList.toggle('on', tr.dataset.id === id));
  card.hidden = !id;
  writeHash();
  if (!id) { cardIn.innerHTML = ''; return Promise.resolve(); }
  renderCard(id); hint.classList.add('gone'); // the card can cover the hint, and the reader has found the markers

  const [fx, fy, z] = im.spots[id];
  return fly ? flyTo(() => centerOn(fx, fy, Math.min(z, maxS))) : Promise.resolve();
}

/* links: #m31 opens that object. Any other anchor, such as #objects, is left alone. */
function readHash() { // an object id, null for no object, undefined when the hash is not ours
  let raw; try { raw = decodeURIComponent(location.hash.slice(1)); } catch (e) { return undefined; }
  if (!raw) return null;
  return im.spots[raw] ? raw : undefined;
}
let linked = ''; // the object the address shows now
function writeHash() {
  if (touring) return; // the tour would rewrite the address every few seconds
  const h = selected || '';
  if (h === linked) return;
  linked = h; history.replaceState(null, '', h ? '#' + h : location.pathname + location.search);
}
const canShare = !!navigator.share && matchMedia('(pointer: coarse)').matches;
async function shareLink(btn, o) {
  const url = location.origin + location.pathname + '#' + o.id;
  if (canShare) { try { await navigator.share({ title: `${o.name} · ${im.title}`, url }); } catch (e) { /* share sheet dismissed */ } return; }
  try { await navigator.clipboard.writeText(url); btn.textContent = 'Link copied'; }
  catch (e) { btn.textContent = 'Copy it from the address bar'; }
  setTimeout(() => { if (btn.isConnected) btn.textContent = 'Copy link'; }, 1800);
}
const toStage = smooth => root.scrollIntoView({ behavior: smooth && !reduce ? 'smooth' : 'auto', block: 'start' });
// Open an object from elsewhere on the page (the table), bringing the photograph back on screen first.
function go(id) {
  stopTour();
  const r = stage.getBoundingClientRect();
  if (r.top < -40 || r.bottom > innerHeight + 40) toStage(true);
  select(id, true);
}

/* pointer: drag, pinch, wheel */
const pts = new Map(); let pinch0 = null, engaged = false;
const hideHint = () => hint.classList.add('gone');
stage.addEventListener('pointerdown', e => {
  if (e.target.closest('button')) return;
  engaged = true; stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  cancelAnim(); stopTour(); hideHint();
  if (pts.size === 1) stage.classList.add('dragging');
  if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), s }; }
});
stage.addEventListener('pointermove', e => {
  const r = stage.getBoundingClientRect();
  const fx = (e.clientX - r.left - tx) / (Wb * s), fy = (e.clientY - r.top - ty) / (Hb * s);
  if (fx >= 0 && fx <= 1 && fy >= 0 && fy <= 1) { const [ra, dec] = inv(model, fx, fy); raEl.textContent = fmtRA(ra); decEl.textContent = fmtDec(dec); }
  if (!pts.has(e.pointerId)) return;
  const p = pts.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y;
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pts.size === 1) { tx += dx; ty += dy; clamp(); apply(); }
  else if (pts.size === 2 && pinch0) {
    const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    zoomAt((pinch0.s * d / pinch0.d) / s, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
  }
});
const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch0 = null; if (!pts.size) stage.classList.remove('dragging'); };
stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
stage.addEventListener('pointerenter', () => { engaged = false; });
stage.addEventListener('pointerleave', () => { engaged = false; });
stage.addEventListener('focus', () => { engaged = true; });
stage.addEventListener('wheel', e => {
  // Scrolling the page must not get stuck on the photo, so the wheel zooms only after a click on it.
  if (!engaged && !e.ctrlKey) { hint.textContent = 'Click the photo first, then scroll to zoom'; hint.classList.remove('gone'); clearTimeout(hint._t); hint._t = setTimeout(hideHint, 1600); return; }
  e.preventDefault(); cancelAnim(); stopTour(); hideHint();
  const r = stage.getBoundingClientRect();
  zoomAt(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0018)), e.clientX - r.left, e.clientY - r.top);
}, { passive: false });
stage.addEventListener('dblclick', e => {
  if (e.target.closest('button')) return;
  const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, ns = Math.min(maxS, s * 2.2), k = ns / s;
  flyTo({ s: ns, tx: x - (x - tx) * k, ty: y - (y - ty) * k }, 600);
});
stage.addEventListener('keydown', e => {
  const r = stage.getBoundingClientRect(), step = 80;
  const map = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
  if (map[e.key]) { e.preventDefault(); stopTour(); tx += map[e.key][0]; ty += map[e.key][1]; clamp(); apply(); }
  else if (e.key === '+' || e.key === '=') zoomAt(1.4, r.width / 2, r.height / 2);
  else if (e.key === '-' || e.key === '_') zoomAt(1 / 1.4, r.width / 2, r.height / 2);
  else if (e.key === 'Escape') { stopTour(); select(null); }
});
const zc = f => { const r = stage.getBoundingClientRect(), ns = Math.min(maxS, Math.max(minS, s * f)), k = ns / s; flyTo({ s: ns, tx: r.width / 2 - (r.width / 2 - tx) * k, ty: r.height / 2 - (r.height / 2 - ty) * k }, 450); };
$('#z-in').onclick = () => { stopTour(); zc(1.8); };
$('#z-out').onclick = () => { stopTour(); zc(1 / 1.8); };
$('#z-reset').onclick = () => { stopTour(); flyTo(home(), 900); };
const fullBtn = $('#z-full');
const fullIcon = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4"/></svg>';
const doneIcon = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
function setFull(on) {
  wrap.classList.toggle('full', on); fullBtn.setAttribute('aria-pressed', String(on));
  fullBtn.setAttribute('aria-label', on ? 'Close full screen' : 'Explore full screen'); fullBtn.innerHTML = on ? doneIcon : fullIcon;
  document.documentElement.style.overflow = on ? 'hidden' : ''; document.body.style.overflow = on ? 'hidden' : '';
  if (!on) toStage(false);
}
fullBtn.innerHTML = fullIcon;
fullBtn.onclick = () => setFull(!wrap.classList.contains('full'));
addEventListener('keydown', e => { if (e.key === 'Escape' && wrap.classList.contains('full')) setFull(false); });
$('.card-close', root).onclick = () => { stopTour(); select(null); };
const toggle = (btn, cls) => { btn.onclick = () => { const on = btn.getAttribute('aria-pressed') !== 'true'; btn.setAttribute('aria-pressed', on); stage.classList.toggle(cls, !on); }; };
toggle($('#t-labels'), 'no-labels'); toggle($('#t-lines'), 'no-lines');

/* tour */
let touring = false, tourRaf = null;
const tourBtn = $('#t-tour');
tourBtn.onclick = () => touring ? stopTour() : startTour();
async function startTour() {
  touring = true; tourBtn.setAttribute('aria-pressed', 'true'); tourBtn.textContent = 'Stop tour'; hideHint();
  await flyTo(home(), 900);
  for (let i = 0; i < im.tour.length && touring; i++) {
    await select(im.tour[i], true);
    if (!touring) break;
    await hold(7000);
  }
  if (touring) { stopTour(); select(null); flyTo(home(), 1400); }
}
function hold(ms) {
  return new Promise(res => {
    const t0 = performance.now();
    const tick = now => { if (!touring) { prog.style.width = '0'; return res(); } const t = Math.min(1, (now - t0) / ms); prog.style.width = t * 100 + '%'; if (t < 1) tourRaf = requestAnimationFrame(tick); else { prog.style.width = '0'; res(); } };
    tourRaf = requestAnimationFrame(tick);
  });
}
function stopTour() {
  if (!touring) return; touring = false; cancelAnimationFrame(tourRaf); prog.style.width = '0';
  tourBtn.setAttribute('aria-pressed', 'false'); tourBtn.textContent = 'Tour';
  writeHash();
}

/* ---------- objects table ---------- */
tbody.innerHTML = order.map(id => {
  const o = O[id], k = o.kind.split(' · '), [ra = '', dec = ''] = o.coords.replace('RA ', '').split(' · Dec ');
  return `<tr data-id="${id}"><th scope="row"><a href="#${id}">${o.name}</a></th><td class="wide">${k.length > 1 ? k[0] : ''}</td><td>${k[k.length - 1]}</td>` +
    `<td class="num">${o.distLabel.replace('light-years', 'ly')}</td><td class="num wide">${ra}</td><td class="num wide">${dec}</td></tr>`;
}).join('');
tbody.addEventListener('click', e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); go(a.closest('tr').dataset.id); });

/* ---------- start ---------- */
const hiRes = new Image();
photo.src = im.sm; // the small version first, the full one when it has loaded
hiRes.onload = () => { photo.src = im.src; };
hiRes.src = im.src;
layout(); buildSpots();
({ s, tx, ty } = home()); clamp(); apply();
new ResizeObserver(() => {
  const r = stage.getBoundingClientRect(), cx = (r.width / 2 - tx) / (Wb * s), cy = (r.height / 2 - ty) / (Hb * s), rel = s / coverS;
  layout(); s = coverS * rel; tx = r.width / 2 - cx * Wb * s; ty = r.height / 2 - cy * Hb * s; clamp(); apply();
}).observe(stage);
const start = readHash();
if (start) {
  linked = start; select(start, true);
  if (stage.getBoundingClientRect().bottom > innerHeight) { // a linked object should open on screen
    toStage(false);
    // The header changes height when the web fonts arrive; line up again unless the reader has moved on.
    document.fonts.ready.then(() => { if (Math.abs(stage.getBoundingClientRect().top) < 80) toStage(false); });
  }
}
addEventListener('hashchange', () => {
  const at = readHash();
  if (at === undefined) return;
  linked = at || '';
  if (at === selected) return;
  if (at) go(at); else { stopTour(); select(null); }
});

/* ---------- one frame against the stack ---------- */
const cmp = $('#compare'), range = $('#cmp-range');
const setPos = x => { const r = cmp.getBoundingClientRect(), v = Math.max(0, Math.min(100, (x - r.left) / r.width * 100)); range.value = v; cmp.style.setProperty('--pos', v + '%'); };
range.addEventListener('input', () => cmp.style.setProperty('--pos', range.value + '%'));
let cmpDown = false;
cmp.addEventListener('pointerdown', e => { cmpDown = true; if (e.pointerType === 'mouse') setPos(e.clientX); });
cmp.addEventListener('pointermove', e => { if (cmpDown || e.pointerType === 'mouse' && e.buttons) setPos(e.clientX); });
['pointerup', 'pointercancel', 'pointerleave'].forEach(t => cmp.addEventListener(t, () => { cmpDown = false; }));
cmp.addEventListener('click', e => setPos(e.clientX));
// The two pictures are about 1.7 MB and far down the page, so they are fetched only when the reader gets near.
const cmpNear = new IntersectionObserver(es => {
  if (!es.some(e => e.isIntersecting)) return;
  cmpNear.disconnect(); $('#cmp-after').src = im.cmp; $('#cmp-before').src = im.single;
}, { rootMargin: '400px 0px' });
cmpNear.observe(cmp);
