#!/usr/bin/env node
// Plate-solves a photograph: works out which piece of sky it shows from its star pattern alone, and saves the answer
// in public/assets/solutions.js. The site places every marker from that answer, so run this when a photograph is added
// or its full-size picture is replaced.
// Usage: npm run solve                 every photograph
//        npm run solve -- <slug>…      the ones named
//        npm run solve -- --prepare    only download the star index
// Needs astrometry.net (solve-field) installed. The star index, 11 MB, is downloaded on first use.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { photos } from '../public/assets/catalog.js';
import { degPerPixel } from '../public/assets/wcs.js';
import { chosenPhotos, fail, pictureFile, root } from './shared.js';

// astrometry.net's wide-field series. These eight files hold star patterns 2° to 33° across, and the solver wants patterns
// between a tenth and the whole of the picture's width, so they solve pictures from about 5° to 100° wide: any lens on this
// camera up to roughly 250 mm. A longer lens or a telescope needs the finer files (index-4107 to 4111, then the 5200 series).
const INDEX_FILES = [4112, 4113, 4114, 4115, 4116, 4117, 4118, 4119].map(n => `index-${n}.fits`);
const INDEX_URL = 'https://data.astrometry.net/4100/';
const indexDir = process.env.ASTROMETRY_INDEX_DIR ?? path.join(os.homedir(), '.cache', 'observable-universe', 'astrometry-index');
const solutionsFile = path.join(root, 'public', 'assets', 'solutions.js');

async function prepare() {
  if (spawnSync('solve-field', ['--help']).error) {
    fail('solve-field is not installed. Install astrometry.net: `sudo apt-get install astrometry.net` on Debian or Ubuntu, `brew install astrometry-net` on a Mac.');
  }
  mkdirSync(indexDir, { recursive: true });
  for (const name of INDEX_FILES) {
    const file = path.join(indexDir, name);
    if (existsSync(file)) continue;
    console.log(`Downloading ${name}`);
    const res = await fetch(INDEX_URL + name);
    if (!res.ok) fail(`Could not download ${INDEX_URL + name}: HTTP ${res.status}`);
    writeFileSync(file + '.part', Buffer.from(await res.arrayBuffer()));
    renameSync(file + '.part', file); // so an interrupted download is never mistaken for an index
  }
}

/** The numbers in a FITS header, by keyword. */
function fitsHeader(file) {
  const text = readFileSync(file, 'latin1'), cards = {};
  for (let i = 0; i < text.length; i += 80) {
    const card = text.slice(i, i + 80), key = card.slice(0, 8).trim();
    if (key === 'END') break;
    if (card[8] === '=') cards[key] = Number(card.slice(10).split('/')[0]);
  }
  return cards;
}

function solve(slug) {
  const picture = pictureFile(photos[slug].src), tmp = mkdtempSync(path.join(os.tmpdir(), 'solve-'));
  try {
    const run = spawnSync('solve-field', [
      '--index-dir', indexDir, '--dir', tmp, '--out', 'field', '--overwrite', '--no-plots',
      '--scale-units', 'degwidth', '--scale-low', '5', '--scale-high', '100',
      '--downsample', '4',    // star detection works on a quarter-size copy; positions stay in full-size pixels
      '--tweak-order', String(photos[slug].distortion ?? 3),   // lens distortion as a polynomial of this order (catalog.js)
      '--crpix-center', '--cpulimit', '120', picture,
    ], { encoding: 'utf8' });
    const wcs = path.join(tmp, 'field.wcs');
    if (!existsSync(wcs)) {
      fail(`${slug}: no solution for ${path.relative(root, picture)}.\n` +
        'The solver needs a few dozen sharp stars and a field between 5° and 100° wide.\n' +
        (run.stdout + run.stderr).trim().split('\n').slice(-6).join('\n'));
    }
    const h = fitsHeader(wcs), terms = axis => Object.entries(h)
      .filter(([key, value]) => new RegExp(`^${axis}_\\d_\\d$`).test(key) && value !== 0)
      .map(([key, value]) => [Number(key[2]), Number(key[4]), value]);
    return {
      w: h.IMAGEW, h: h.IMAGEH, crval: [h.CRVAL1, h.CRVAL2], crpix: [h.CRPIX1, h.CRPIX2],
      cd: [[h.CD1_1, h.CD1_2], [h.CD2_1, h.CD2_2]], a: terms('A'), b: terms('B'),
    };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const args = process.argv.slice(2);
await prepare();
if (args.includes('--prepare')) process.exit(0);

// Read the file itself, not the copy the catalogue imported, so a second run in one process would still see the first.
const solutions = existsSync(solutionsFile) ? { ...(await import(`${pathToFileURL(solutionsFile)}?${Date.now()}`)).default } : {};
for (const slug of chosenPhotos(args)) {
  const sol = solutions[slug] = solve(slug);
  console.log(`${slug}: solved. Centred on RA ${sol.crval[0].toFixed(2)}° Dec ${sol.crval[1].toFixed(2)}°, ${(degPerPixel(sol) * 3600).toFixed(1)}″ a pixel there.`);
}
writeFileSync(solutionsFile,
  '// Which piece of sky each photograph shows, for wcs.js. Written by `npm run solve`; do not edit by hand.\n' +
  'export default {\n' + Object.entries(solutions).map(([slug, sol]) => `  ${JSON.stringify(slug)}: ${JSON.stringify(sol)},\n`).join('') + '};\n');
console.log(`Wrote ${path.relative(root, solutionsFile)}. Now check the markers: npm run label`);
