#!/usr/bin/env node
// Checks a photograph's labels against the picture itself, and lists what else is in the frame that could be labelled.
// For every marked object it works out where the marker lands, the same way the site does. For a single star it then
// finds the star in the picture and measures how far the marker is from it. It writes a contact sheet, one crop per
// marker with the crosshair drawn, to out/labels/<slug>.jpg, for the objects a measurement cannot judge.
// Usage: npm run label                every photograph
//        npm run label -- <slug>…     the ones named
// Exits with an error when a marker is off its star or outside the frame, so it also runs in CI.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { lines, locate, objects, photos, skyOf, waypoints } from '../public/assets/catalog.js';
import { degPerPixel, inFrame, toPicture, toSky } from '../public/assets/wcs.js';
import { chosenPhotos, pictureFile, root } from './shared.js';

// A marker may sit this far from its star, as a fraction of the picture's width: 6 pixels in a picture 4800 wide.
const TOLERANCE = 0.00125;
const D2R = Math.PI / 180;
const separation = (a, b) => Math.hypot((a.ra - b.ra) * Math.cos(a.dec * D2R), a.dec - b.dec); // degrees, for places close together

// How far around a marker to look for its star, as a fraction of the picture's width.
const REACH = 0.006;

/** Finds the brightest star near a place in a greyscale picture. Returns its centre in pixels, or null when there is no clear star.
    The place must be further than REACH from every edge. */
function findStar({ data, width }, x, y) {
  const reach = Math.round(width * REACH), core = Math.max(4, Math.round(width * 0.0015));
  const x0 = Math.round(x), y0 = Math.round(y), at = (px, py) => data[py * width + px];
  // The brightest spot within reach, after a 5 × 5 blur so one hot pixel does not win.
  let best = -1, bx = 0, by = 0;
  const around = [];
  for (let py = y0 - reach; py <= y0 + reach; py++) for (let px = x0 - reach; px <= x0 + reach; px++) {
    around.push(at(px, py));
    let sum = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) sum += at(px + i, py + j);
    if (sum > best) { best = sum; bx = px; by = py; }
  }
  const sky = around.sort((a, b) => a - b)[around.length >> 1]; // the median of the neighbourhood is the sky behind the star
  if (best / 25 - sky < 40) return null;
  // The star's centre is the brightness-weighted middle of its core.
  let sum = 0, sx = 0, sy = 0;
  for (let py = by - core; py <= by + core; py++) for (let px = bx - core; px <= bx + core; px++) {
    const v = Math.max(0, at(px, py) - sky);
    sum += v; sx += v * px; sy += v * py;
  }
  return [sx / sum + 0.5, sy / sum + 0.5]; // + 0.5: a pixel's centre is half a pixel from its corner
}

/** A FITS header for the photograph's solution without the lens distortion, widened by a margin on every side. */
function fitsHeader(sol, margin) {
  const cards = [
    ['SIMPLE', 'T'], ['BITPIX', 8], ['NAXIS', 0], ['WCSAXES', 2], ['CTYPE1', "'RA---TAN'"], ['CTYPE2', "'DEC--TAN'"], ['EQUINOX', 2000.0],
    ['CRVAL1', sol.crval[0]], ['CRVAL2', sol.crval[1]], ['CRPIX1', sol.crpix[0] + margin], ['CRPIX2', sol.crpix[1] + margin],
    ['CD1_1', sol.cd[0][0]], ['CD1_2', sol.cd[0][1]], ['CD2_1', sol.cd[1][0]], ['CD2_2', sol.cd[1][1]],
    ['IMAGEW', sol.w + 2 * margin], ['IMAGEH', sol.h + 2 * margin],
  ].map(([key, value]) => `${key.padEnd(8)}= ${String(value).padStart(20)}`.padEnd(80));
  return [...cards, 'END'.padEnd(80)].join('').padEnd(2880);
}

/** Named stars and deep-sky objects in the frame, from the lists that come with astrometry.net. Null when it is not installed. */
function solverLists(sol) {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'label-'));
  try {
    // The lister cannot undo lens distortion, so it gets the undistorted solution with a margin, and what it finds is
    // turned back into sky positions with that same solution. The real solution then says what is truly in the frame.
    const margin = Math.round(sol.w * 0.1), flat = { ...sol, a: [], b: [], w: sol.w + 2 * margin, h: sol.h + 2 * margin, crpix: sol.crpix.map(c => c + margin) };
    writeFileSync(path.join(tmp, 'flat.wcs'), fitsHeader(sol, margin), 'latin1');
    // -B -c: bright stars that have a common name. -N -F: deep-sky objects at least 1% of the picture across.
    const run = spawnSync('plot-constellations', ['-w', path.join(tmp, 'flat.wcs'), '-B', '-c', '-N', '-F', '0.01', '-J', '-o', path.join(tmp, 'plot.png')], { encoding: 'utf8' });
    if (run.error) return null;
    const json = run.stderr.slice(run.stderr.indexOf('{'), run.stderr.lastIndexOf('}') + 1);
    return JSON.parse(json).annotations.map(item => {
      const [ra, dec] = toSky(flat, (item.pixelx - 0.5) / flat.w, (item.pixely - 0.5) / flat.h);
      return { name: item.names.join(' / '), ra, dec, star: item.type === 'star', radius: (item.radius ?? 0) * degPerPixel(sol) };
    });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** One square of the contact sheet: the picture around a marker, with the crosshair where the site draws it. */
async function cell(file, size, row, W, H) {
  const span = row.star ? Math.round(W * 0.02) : Math.round(W * 0.06); // a tight view for a star, a wide one for anything larger
  const left = Math.round(row.x - span / 2), top = Math.round(row.y - span / 2);
  const cut = { left: Math.max(0, left), top: Math.max(0, top), right: Math.min(W, left + span), bottom: Math.min(H, top + span) };
  const scale = size / span, c = size / 2, tick = `M${c} ${c - 34}v22M${c} ${c + 12}v22M${c - 34} ${c}h22M${c + 12} ${c}h22`;
  const esc = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const found = row.found ? `<circle cx="${(row.found[0] - left) * scale}" cy="${(row.found[1] - top) * scale}" r="5" fill="none" stroke="#3df" stroke-width="1.5"/>` : '';
  const overlay = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size + 44}">
    <path d="${tick}" stroke="#000" stroke-width="4" fill="none"/><path d="${tick}" stroke="${row.ok ? '#fff' : '#f55'}" stroke-width="1.5" fill="none"/>${found}
    <text x="8" y="${size + 18}" font-family="sans-serif" font-size="15" fill="#fff">${esc(row.name)}</text>
    <text x="8" y="${size + 36}" font-family="sans-serif" font-size="12" fill="${row.ok ? '#9a9' : '#f55'}">${esc(row.note)}</text></svg>`;
  const layers = [{ input: Buffer.from(overlay), left: 0, top: 0 }];
  if (cut.right > cut.left && cut.bottom > cut.top) {
    const crop = await sharp(file).extract({ left: cut.left, top: cut.top, width: cut.right - cut.left, height: cut.bottom - cut.top })
      .resize(Math.max(1, Math.round((cut.right - cut.left) * scale)), Math.max(1, Math.round((cut.bottom - cut.top) * scale)), { fit: 'fill' }).toBuffer();
    layers.unshift({ input: crop, left: Math.round((cut.left - left) * scale), top: Math.round((cut.top - top) * scale) });
  }
  return sharp({ create: { width: size, height: size + 44, channels: 3, background: '#111' } }).composite(layers).png().toBuffer();
}

async function check(slug) {
  const photo = photos[slug], sol = photo.solution, file = pictureFile(photo.src), problems = [];
  if (!sol) return [`${slug}: not solved yet. Run: npm run solve -- ${slug}`];
  const grey = await sharp(file).greyscale().raw().toBuffer({ resolveWithObject: true });
  const picture = { data: grey.data, width: grey.info.width, height: grey.info.height }, { width: W, height: H } = picture;
  if (Math.abs(W / H - sol.w / sol.h) > 0.002) return [`${slug}: the picture is ${W} × ${H} but it was solved at ${sol.w} × ${sol.h}. Run: npm run solve -- ${slug}`];
  const tolerance = TOLERANCE * W;
  console.log(`\n${slug}: ${photo.title}, ${photo.focal}. ${W} × ${H} pixels, ${(sol.w * degPerPixel(sol) * 3600 / W).toFixed(1)}″ a pixel at the centre.`);

  // Judges a place in the picture: a single star is found and measured, anything else is left to the sheet.
  const measure = row => {
    if (!row.star) return { ...row, ok: true, note: 'not a single star: judge it on the sheet' };
    const edge = W * REACH + 3;
    if (row.x < edge || row.y < edge || row.x > W - edge || row.y > H - edge) return { ...row, ok: true, note: 'too near the edge to measure: judge it on the sheet' };
    const found = findStar(picture, row.x, row.y);
    if (!found) return { ...row, ok: false, note: 'no clear star here' };
    const off = Math.hypot(found[0] - row.x, found[1] - row.y);
    return { ...row, found, off, ok: off <= tolerance, note: `${off.toFixed(1)} px from the star` + (off <= tolerance ? '' : `, more than the ${tolerance.toFixed(0)} px allowed`) };
  };
  const sheet = async (drawn, name) => {
    const size = 300, columns = Math.min(6, drawn.length), out = path.join(root, 'out', 'labels', name);
    const cells = await Promise.all(drawn.map(r => cell(file, size, r, W, H)));
    mkdirSync(path.dirname(out), { recursive: true });
    await sharp({ create: { width: columns * size, height: Math.ceil(drawn.length / columns) * (size + 44), channels: 3, background: '#111' } })
      .composite(cells.map((input, i) => ({ input, left: (i % columns) * size, top: Math.floor(i / columns) * (size + 44) })))
      .jpeg({ quality: 88 }).toFile(out);
    return path.relative(root, out);
  };

  // Markers, then the unmarked stars that lines pass through.
  const ends = [...new Set(lines.flat())].filter(id => waypoints[id] && inFrame(locate(photo, id)));
  const rows = [...Object.keys(photo.spots), ...ends].map(id => {
    const o = objects[id] ?? waypoints[id], at = locate(photo, id), row = { id, name: objects[id]?.name ?? `${id} (line only)`, star: !!o?.star, ok: false };
    if (!o) return { ...row, note: 'not in the catalogue' };
    if (!at) return { ...row, note: 'has no sky position: give the object ra and dec, or the photograph a where entry' };
    Object.assign(row, { fx: at[0], fy: at[1], x: at[0] * W, y: at[1] * H });
    if (!inFrame(at)) return { ...row, note: 'outside the frame' };
    return measure(row);
  });
  console.log(`\n  Marked (${rows.length})`);
  for (const r of rows) {
    console.log(`  ${r.ok ? 'ok  ' : 'FAIL'}  ${r.id.padEnd(10)} ${r.name.padEnd(22)} ${r.fx == null ? ''.padEnd(13) : `${r.fx.toFixed(4)} ${r.fy.toFixed(4)}`}  ${r.note}`);
    if (!r.ok) problems.push(`${slug}: ${r.id}: ${r.note}`);
  }
  for (const id of photo.tour) if (!(id in photo.spots)) problems.push(`${slug}: tour names ${id}, which the photograph does not mark`);
  for (const key of ['sides', 'minz']) for (const id in photo[key]) if (!(id in photo.spots)) problems.push(`${slug}: ${key} names ${id}, which the photograph does not mark`);
  for (const [id, side] of Object.entries(photo.sides)) if (!['left', 'upper-left', 'above', 'below'].includes(side)) problems.push(`${slug}: sides puts ${id} at ${side}, which is not a place a label can go`);

  // What else could be marked.
  const spare = Object.keys(objects).filter(id => !(id in photo.spots) && inFrame(locate(photo, id)));
  if (spare.length) {
    console.log(`\n  In the catalogue and in the frame, but not marked here (${spare.length}). Add the id to this photograph's spots:`);
    for (const id of spare) { const [fx, fy] = locate(photo, id); console.log(`        ${id.padEnd(10)} ${objects[id].name.padEnd(22)} ${fx.toFixed(4)} ${fy.toFixed(4)}`); }
  }
  const listed = solverLists(sol);
  if (!listed) console.log('\n  Install astrometry.net to list what else is in the frame.');
  else {
    const known = Object.keys(objects).map(id => skyOf(photo, id)).filter(Boolean);
    const fresh = listed.map(item => ({ ...item, at: toPicture(sol, item.ra, item.dec) }))
      .filter(item => inFrame(item.at) && !known.some(k => separation(k, item) < Math.max(0.3, item.radius)))
      .map(item => ({ ...item, ...measure({ name: item.name, star: item.star, fx: item.at[0], fy: item.at[1], x: item.at[0] * W, y: item.at[1] * H }) }));
    console.log(`\n  In the frame, not in the catalogue (${fresh.length}). To label one, add it to the objects in catalog.js and to this photograph's spots:`);
    for (const item of fresh) {
      console.log(`        ${item.name.padEnd(44)} ra: ${item.ra.toFixed(4)}, dec: ${item.dec.toFixed(4)}${item.star ? ', star: true' : ''}   at ${item.fx.toFixed(3)} ${item.fy.toFixed(3)}   ` +
        (item.star ? item.note : `about ${(item.radius * 120).toFixed(0)}′ across`));
    }
    if (fresh.length) console.log(`\n  Sheet of these: ${await sheet(fresh.map(item => ({ ...item, note: item.star ? item.note : `about ${(item.radius * 120).toFixed(0)}′ across` })), `${slug}-candidates.jpg`)}`);
  }

  // The contact sheet.
  console.log(`\n  Sheet: ${await sheet(rows.filter(r => r.x != null), `${slug}.jpg`)}  (white crosshair: the marker; blue ring: the star that was measured)`);
  return problems;
}

const problems = [];
for (const slug of chosenPhotos(process.argv.slice(2))) problems.push(...await check(slug));
if (problems.length) {
  console.error(`\n${problems.length} problem${problems.length > 1 ? 's' : ''}:\n${problems.map(p => `  ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('\nEvery marker is in its frame and every star marker is on its star.');
