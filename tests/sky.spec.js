// The sky maths behind every marker, checked against astrometry.net's own answers for one real solution.
import { test, expect } from '@playwright/test';
import { toPicture, toSky } from '../public/assets/wcs.js';

// The 17 mm photograph as solved on 9 December 2026: the widest field here, so the one with the most lens distortion.
const solution = { w: 4800, h: 3202, crval: [16.9647193275, 62.0226831927], crpix: [2400.5, 1601.5], cd: [[-0.00463183832004, 0.0133144937391], [-0.0133116503472, -0.00462230479255]], a: [[0, 2, 3.97369350763e-7], [0, 3, -1.41534972329e-10], [1, 1, -0.00000226612105032], [1, 2, 6.6050853842e-9], [2, 0, 6.13390534813e-7], [2, 1, -3.53877164084e-11], [3, 0, 6.44728181028e-9]], b: [[0, 2, -0.0000015095898463], [0, 3, 6.91655268527e-9], [1, 1, 2.3404881922e-7], [1, 2, -7.4150936949e-11], [2, 0, 5.33780316641e-7], [2, 1, 6.65299855374e-9], [3, 0, 3.28877075003e-11]] };

// What `wcs-xy2rd` (astrometry.net 0.97) gives for the same solution: FITS pixel [x, y], then RA and Dec in degrees.
// FITS counts pixels from 1 at the centre of the first, so pixel x is the fraction (x − 0.5) / width.
const reference = [
  [[1, 1], [244.6965723457, 78.2649641666]],          // a corner, where the distortion is largest
  [[4800, 3202], [26.6364293940, 25.8403468996]],     // the opposite corner
  [[2400.5, 1601.5], [16.9647193275, 62.0226831927]], // the centre
  [[464.66, 948.90], [38.0762085351, 89.2647630722]], // beside Polaris, where RA changes fastest
  [[3600, 400], [345.7228135375, 47.0453336809]],     // RA on the other side of 0°
];
const arcseconds = (a, b) => Math.hypot(((a[0] - b[0] + 540) % 360 - 180) * Math.cos(b[1] * Math.PI / 180), a[1] - b[1]) * 3600;

test('a place in the picture maps to the sky position astrometry.net gives, and back to the same place', () => {
  for (const [[x, y], sky] of reference) {
    const fx = (x - 0.5) / solution.w, fy = (y - 0.5) / solution.h;
    expect(arcseconds(toSky(solution, fx, fy), sky), `sky at pixel ${x}, ${y}`).toBeLessThan(0.01);
    const [bx, by] = toPicture(solution, ...sky);
    expect(Math.hypot((bx - fx) * solution.w, (by - fy) * solution.h), `picture place of RA ${sky[0]}, Dec ${sky[1]}, in pixels`).toBeLessThan(0.01);
  }
});

test('the sky behind the camera has no place in the picture', () => {
  expect(toPicture(solution, solution.crval[0] + 180, -solution.crval[1])).toBeNull();
});
