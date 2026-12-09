// Sky to picture and back, from a plate solution: a tangent-plane projection with SIP distortion terms (the FITS WCS convention).
// A solution is { w, h, crval: [ra, dec], crpix: [x, y], cd: [[…], […]], a: [[p, q, coefficient], …], b: […] }, in pixels of the solved picture.
// Places in a picture are fractions of its width and height, so they hold at any size it is shown.
// The site uses this to place markers and the labelling tools use it to check them, so the two cannot disagree.

const D2R = Math.PI / 180;
const poly = (terms, u, v) => terms.reduce((sum, [p, q, c]) => sum + c * u ** p * v ** q, 0);

/** Where a sky position (degrees) falls in the picture, as fractions [x, y]. Null when it is behind the camera. */
export function toPicture(sol, ra, dec) {
  const ra0 = sol.crval[0] * D2R, dec0 = sol.crval[1] * D2R, a = ra * D2R - ra0, d = dec * D2R;
  const cosc = Math.sin(dec0) * Math.sin(d) + Math.cos(dec0) * Math.cos(d) * Math.cos(a);
  if (cosc <= 0) return null;
  const xi = Math.cos(d) * Math.sin(a) / cosc / D2R;
  const eta = (Math.cos(dec0) * Math.sin(d) - Math.sin(dec0) * Math.cos(d) * Math.cos(a)) / cosc / D2R;
  const [[c11, c12], [c21, c22]] = sol.cd, det = c11 * c22 - c12 * c21;
  const U = (c22 * xi - c12 * eta) / det, V = (c11 * eta - c21 * xi) / det; // pixels from the reference point, before distortion
  const frac = (u, v) => [(sol.crpix[0] + u - 0.5) / sol.w, (sol.crpix[1] + v - 0.5) / sol.h];
  // The distortion terms are fitted inside the frame and mean nothing far outside it, so a place well outside is left undistorted.
  const [x, y] = frac(U, V);
  if (x < -0.5 || x > 1.5 || y < -0.5 || y > 1.5) return [x, y];
  // The solution gives picture to sky; undo its distortion by iterating u + A(u, v) = U, v + B(u, v) = V.
  let u = U, v = V;
  for (let i = 0; i < 20; i++) [u, v] = [U - poly(sol.a, u, v), V - poly(sol.b, u, v)];
  return frac(u, v);
}

/** The sky position [ra, dec] in degrees at a place in the picture given as fractions. */
export function toSky(sol, fx, fy) {
  const u = fx * sol.w + 0.5 - sol.crpix[0], v = fy * sol.h + 0.5 - sol.crpix[1];
  const f = u + poly(sol.a, u, v), g = v + poly(sol.b, u, v);
  const xi = (sol.cd[0][0] * f + sol.cd[0][1] * g) * D2R, eta = (sol.cd[1][0] * f + sol.cd[1][1] * g) * D2R;
  const ra0 = sol.crval[0] * D2R, dec0 = sol.crval[1] * D2R, rho = Math.hypot(xi, eta);
  if (rho < 1e-12) return [...sol.crval];
  const c = Math.atan(rho);
  const dec = Math.asin(Math.cos(c) * Math.sin(dec0) + eta * Math.sin(c) * Math.cos(dec0) / rho);
  const ra = ra0 + Math.atan2(xi * Math.sin(c), rho * Math.cos(dec0) * Math.cos(c) - eta * Math.sin(dec0) * Math.sin(c));
  return [((ra / D2R) % 360 + 360) % 360, dec / D2R];
}

export const inFrame = p => !!p && p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1;

/** Degrees of sky across one pixel of the solved picture, at its centre. */
export const degPerPixel = sol => Math.sqrt(Math.abs(sol.cd[0][0] * sol.cd[1][1] - sol.cd[0][1] * sol.cd[1][0]));
