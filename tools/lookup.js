#!/usr/bin/env node
// Looks objects up in SIMBAD and prints their coordinates in the form the catalogue stores, with what SIMBAD knows of
// their kind, brightness and distance.
// Usage: npm run lookup -- "eta Cas" "M 31" "NGC 869"
// Stars are moved from their J2000 place to today's by their proper motion, because that is where a new photograph shows them.

const names = process.argv.slice(2);
if (!names.length) { console.error('Usage: npm run lookup -- <name>…   for example: npm run lookup -- "eta Cas" "M 31"'); process.exit(2); }

const years = (Date.now() - Date.UTC(2000, 0, 1, 12)) / (365.25 * 86400e3);
let failed = false;
for (const name of names) {
  const res = await fetch(`https://cds.unistra.fr/cgi-bin/nph-sesame/-oI/S?${encodeURIComponent(name)}`);
  const field = Object.fromEntries((await res.text()).split('\n').filter(l => l.startsWith('%')).reverse().map(l => {
    const [key, ...rest] = l.slice(1).split(' ');
    return [key, rest.join(' ').trim()];
  }));
  if (!res.ok || !field.J) { console.log(`${name}: SIMBAD has no object by this name`); failed = true; continue; }
  let [ra, dec] = field.J.split(/\s+/).map(Number);
  const [pmRa, pmDec] = (field.P ?? '0 0').split(/\s+/).map(Number); // milliarcseconds a year; the RA figure is already scaled by cos(dec)
  ra += pmRa * years / 3.6e6 / Math.cos(dec * Math.PI / 180);
  dec += pmDec * years / 3.6e6;
  const moved = Math.hypot(pmRa, pmDec) * years / 1000;
  // A parallax of p milliarcseconds puts the object 3261.56 / p light-years away; its error gives the range.
  const [plx, plxErr = 0] = (field.X ?? '').replace(/[[\]]/g, '').split(/\s+/).map(Number);
  const ly = p => { const d = 3261.56 / p; return d < 1000 ? d.toPrecision(3) : String(Math.round(d / 10) * 10); };
  console.log(`${name}: ra: ${ra.toFixed(4)}, dec: ${dec.toFixed(4)}` +
    `   SIMBAD "${field['I.0'] ?? name}", type ${field['C.0'] ?? '?'}${field.S ? `, spectrum ${field.S.split(' ')[0]}` : ''}${field['M.V'] ? `, V ${Number(field['M.V'].split(' ')[0]).toFixed(1)}` : ''}` +
    (plx > 0 ? `, ${ly(plx)} light-years by parallax (${ly(plx + plxErr)} to ${ly(plx - plxErr)})` : '') +
    (moved >= 1 ? `, moved ${moved.toFixed(0)}″ since 2000` : ''));
}
process.exit(failed ? 1 : 0);
