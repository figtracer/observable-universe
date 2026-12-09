// Everything the photo pages know about the sky: the objects, where each is in the sky, and what each photograph marks.
// Nothing here says where an object sits in a picture. That is worked out from its sky coordinates and the photograph's
// plate solution (solutions.js, written by `npm run solve`), and `npm run label` checks the result against the picture.
import solutions from './solutions.js';
import { toPicture } from './wcs.js';

// Objects. dist is in light-years. ra and dec are ICRS degrees from SIMBAD (`npm run lookup`), with each star moved to
// where its proper motion has taken it. star: true marks a single star, which `npm run label` can measure in the picture.
const O = {
  milkyway: { name: 'Milky Way', kind: 'Our own galaxy', dist: null, distLabel: 'We are inside it',
        fact: 'This glow is the combined light of billions of stars too faint to see one by one, from a few hundred to many thousands of light-years away. Here we are looking outward, away from the centre of the galaxy, through the Perseus Arm. The dark lanes are clouds of dust hiding the stars behind them.' },
  achird: { name: 'Achird', kind: 'η Cassiopeiae · Sun-like star', dist: 19.4, distLabel: '19 light-years',
    fact: 'The nearest star labelled here. A yellow star a little larger than the Sun, with a small orange companion that circles it about every 480 years.', ra: 12.2914, dec: 57.8111, star: true },
  caph: { name: 'Caph', kind: 'β Cassiopeiae · White subgiant', dist: 54.7, distLabel: '55 light-years',
    fact: 'The western tip of the W. It spins so fast that one turn takes about 27 hours. The Sun takes about 25 days.', ra: 2.3022, dec: 59.1484, star: true },
  ruchbah: { name: 'Ruchbah', kind: 'δ Cassiopeiae · White star', dist: 99, distLabel: '99 light-years',
    fact: 'The name comes from the Arabic for “knee”. It is thought to be an eclipsing binary, dimming slightly when a companion passes in front of it.', ra: 21.4584, dec: 60.2349, star: true },
  mirach: { name: 'Mirach', kind: 'β Andromedae · Red giant', dist: 197, distLabel: '197 light-years',
    fact: 'Stargazers use it as a signpost: hop up two stars from Mirach and you land on the Andromeda Galaxy. The line in the photo follows that path.', ra: 17.4346, dec: 35.6197, star: true },
  schedar: { name: 'Schedar', kind: 'α Cassiopeiae · Orange giant', dist: 228, distLabel: '228 light-years',
    fact: 'A giant about 40 times wider than the Sun. The warm colour in the photo is real: it is a cooler star than its blue-white neighbours.', ra: 10.1275, dec: 56.5371, star: true },
  almach: { name: 'Almach', kind: 'γ Andromedae · Double star', dist: 350, distLabel: '350 light-years',
    fact: 'Through a small telescope it splits into a golden star and a blue one, one of the prettiest pairs in the sky.', ra: 30.9752, dec: 42.3294, star: true },
  polaris: { name: 'Polaris', kind: 'α Ursae Minoris · The North Star', dist: 433, distLabel: '433 light-years',
    fact: 'The whole sky turns around a point less than a degree from it. During each sequence the sky rotated about a degree around here, which is why the frames had to be rotated to line up.', ra: 37.9805, dec: 89.2640, star: true },
  segin: { name: 'Segin', kind: 'ε Cassiopeiae · Blue-white giant', dist: 440, distLabel: '~440 light-years',
    fact: 'The eastern tip of the W. A hot giant star, thousands of times more luminous than the Sun.', ra: 28.5994, dec: 63.6700, star: true },
  navi: { name: 'Navi', kind: 'γ Cassiopeiae · Shell star', dist: 550, distLabel: '~550 light-years',
    fact: 'Astronaut Gus Grissom named it after his middle name, Ivan, spelled backwards, as a navigation star for Apollo. It spins so fast it throws off a disc of gas, and its brightness changes without warning.', ra: 14.1776, dec: 60.7167, star: true },
  m52: { name: 'M52', kind: 'Open star cluster', dist: 5000, distLabel: '~5,000 light-years',
    fact: 'A loose family of a few hundred stars that formed together and are slowly drifting apart.', ra: 351.1950, dec: 61.5900 },
  ngc663: { name: 'NGC 663', kind: 'Open star cluster', dist: 6800, distLabel: '~6,800 light-years',
    fact: 'Larger and richer than its famous neighbour M103, yet most people skip right past it.', ra: 26.5875, dec: 61.2117 },
  double: { name: 'Double Cluster', kind: 'NGC 869 & NGC 884 · Twin star clusters', dist: 7500, distLabel: '~7,500 light-years',
    fact: 'Two young clusters, each about 13 million years old, sitting side by side. The Greek astronomer Hipparchus noted them around 130 BC.', ra: 35.1625, dec: 57.1414 },
  ngc7789: { name: 'Caroline’s Rose', kind: 'NGC 7789 · Open star cluster', dist: 7600, distLabel: '~7,600 light-years',
    fact: 'Discovered by Caroline Herschel in 1783. Through a telescope its star chains swirl like petals. Here it is a soft knot of light.', ra: 359.3342, dec: 56.7261 },
  ngc457: { name: 'Owl Cluster', kind: 'NGC 457 · Open star cluster', dist: 7900, distLabel: '~7,900 light-years',
    fact: 'Two bright stars make the eyes and the cluster makes the body. Some see an owl, others see E.T.', ra: 19.8871, dec: 58.2781 },
  ngc281: { name: 'Pacman Nebula', kind: 'NGC 281 · Emission nebula', dist: 9500, distLabel: '~9,500 light-years',
    fact: 'A cloud of hydrogen lit up by young stars forming inside it. The pink is light from hydrogen atoms, and it is real. Through a telescope a dark wedge gives it a Pac-Man mouth.', ra: 13.1046, dec: 56.5650 },
  m103: { name: 'M103', kind: 'Open star cluster', dist: 10000, distLabel: '~10,000 light-years',
    fact: 'The last entry in Charles Messier’s catalogue as he published it in 1781.', ra: 23.3391, dec: 60.6589 },
  m31: { name: 'Andromeda Galaxy', kind: 'M31 · Spiral galaxy', dist: 2.5e6, distLabel: '2.5 million light-years',
    fact: 'About 220,000 light-years across, with roughly a trillion stars. It is heading our way at about 110 km/s and will merge with the Milky Way in around 4.5 billion years. Its two companion galaxies, M32 and M110, sit right beside it.', ra: 10.6847, dec: 41.2687 },
  m33: { name: 'Triangulum Galaxy', kind: 'M33 · Spiral galaxy', dist: 2.73e6, distLabel: '2.73 million light-years',
    fact: 'About 60,000 light-years across with some 40 billion stars. Under very dark skies it is one of the most distant things the naked eye can see.', ra: 23.4621, dec: 30.6602 },
};
for (const k in O) O[k].id = k;

// Stars a constellation line passes through without a marker of their own.
const WAYPOINTS = {
  muAnd: { ra: 14.1898, dec: 38.4996, star: true },
  nuAnd: { ra: 12.4537, dec: 41.0788, star: true },
};

// Constellation lines, between objects or waypoints. A photograph draws the ones whose two ends are both in its frame.
const LINES = [['caph', 'schedar'], ['schedar', 'navi'], ['navi', 'ruchbah'], ['ruchbah', 'segin'],
               ['mirach', 'muAnd'], ['muAnd', 'nuAnd'], ['nuAnd', 'm31'], ['mirach', 'almach']];

// What each photograph marks. spots gives each object's zoom when the view flies to it.
// where gives the sky position a label points at, for an object too large to have one position of its own.
// minz hides a label until the view is zoomed in that far.
const IMAGES = {
  wide: {
    src: '/img/wide.jpg?v=3', sm: '/img/wide-sm.jpg?v=3',
    spots: {
      milkyway: 2, caph: 4, schedar: 4, achird: 5, navi: 4, ruchbah: 4, segin: 4, polaris: 4, double: 6,
      m31: 6, m33: 6, almach: 5, mirach: 5, ngc7789: 6, m52: 6, ngc281: 6, m103: 6, ngc457: 6,
    },
    where: { milkyway: { ra: 340.41, dec: 58.51 } },
    tour: ['milkyway', 'schedar', 'achird', 'navi', 'polaris', 'double', 'm31', 'm33', 'almach'],
    leftLabels: ['m33', 'mirach', 'segin', 'ngc457', 'achird'],
    minz: { caph: 1.7, navi: 1.7, ruchbah: 1.7, segin: 1.7, m52: 1.7, ngc7789: 1.7, achird: 2.6, ngc281: 2.6, m103: 2.6, ngc457: 2.6 },
  },
  tele: {
    src: '/img/tele.jpg?v=3', sm: '/img/tele-sm.jpg?v=3',
    spots: {
      schedar: 4, achird: 4, navi: 3.5, ruchbah: 3.5, segin: 3.5, ngc281: 6, m103: 5, ngc457: 5, ngc663: 5,
    },
    tour: ['schedar', 'ngc281', 'achird', 'navi', 'ngc457', 'm103', 'ngc663', 'segin'],
    leftLabels: ['schedar', 'ngc663'],
    minz: { ngc663: 1.5, achird: 1.5 },
  },
};

export const objects = O, waypoints = WAYPOINTS, lines = LINES;
export const photos = {
  'cassiopeia-to-andromeda': {
    ...IMAGES.wide, no: 1, title: 'Cassiopeia to Andromeda', focal: '17 mm',
    alt: 'Wide view from Cassiopeia to the Andromeda Galaxy, with the Milky Way running through it',
    cmp: '/img/wide-cmp.jpg?v=3', single: '/img/wide-single.jpg?v=2',
  },
  cassiopeia: {
    ...IMAGES.tele, no: 2, title: 'The W of Cassiopeia', focal: '56 mm',
    alt: 'Close view of the constellation Cassiopeia',
    cmp: '/img/tele-cmp.jpg?v=3', single: '/img/tele-single.jpg?v=2',
  },
};
for (const slug in photos) photos[slug].solution = solutions[slug];

/** Where an object or waypoint is in the sky, for this photograph: { ra, dec } in degrees. Undefined when nothing says. */
export const skyOf = (photo, id) => photo.where?.[id] ?? [O[id], WAYPOINTS[id]].find(o => o?.ra != null);

/** Where it falls in the photograph, as fractions [x, y] of its width and height, which are outside 0 to 1 when it is out of frame.
    Null when nothing says where it is in the sky, or the photograph has not been solved. */
export function locate(photo, id) {
  const sky = skyOf(photo, id);
  return sky && photo.solution ? toPicture(photo.solution, sky.ra, sky.dec) : null;
}
