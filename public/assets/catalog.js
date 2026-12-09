// Everything the photo pages know about the sky: the objects, where they sit in each photograph,
// and the fitted model that turns a pixel into sky coordinates.

// Sky models, fitted to catalogue stars in each photo: gnomonic projection, radial distortion k, then an affine map.
const MODELS = {
  wide: { ra0: 20.382291666666667, dec0: 48.0625, k: -0.16, flip: 1, M: [[0.33171654343643125, 0.8280895812048935, 0.6887717269594102], [-1.241226876375883, 0.4972112901755385, 0.6561063431617682]], aspect: 5471 / 3650 },
  tele: { ra0: 15.251388888888888, dec0: 59.16111111111112, k: 0, flip: 1, M: [[1.006535802250038, 2.436251153866166, 0.6468390788474652], [-3.700196444615344, 1.5287340925229749, 0.4030036912762009]], aspect: 5451 / 3589 },
};

// Objects. dist is in light-years.
const O = {
  milkyway: { name: 'Milky Way', kind: 'Our own galaxy', dist: null, distLabel: 'We are inside it',
        fact: 'This glow is the combined light of billions of stars too faint to see one by one, from a few hundred to many thousands of light-years away. Here we are looking outward, away from the centre of the galaxy, through the Perseus Arm. The dark lanes are clouds of dust hiding the stars behind them.', coords: '' },
  achird: { name: 'Achird', kind: 'η Cassiopeiae · Sun-like star', dist: 19.4, distLabel: '19 light-years',
    fact: 'The nearest star labelled here. A yellow star a little larger than the Sun, with a small orange companion that circles it about every 480 years.', coords: 'RA 0h 49m · Dec +57° 49′' },
  caph: { name: 'Caph', kind: 'β Cassiopeiae · White subgiant', dist: 54.7, distLabel: '55 light-years',
    fact: 'The western tip of the W. It spins so fast that one turn takes about 27 hours. The Sun takes about 25 days.', coords: 'RA 0h 09m · Dec +59° 09′' },
  ruchbah: { name: 'Ruchbah', kind: 'δ Cassiopeiae · White star', dist: 99, distLabel: '99 light-years',
    fact: 'The name comes from the Arabic for “knee”. It is thought to be an eclipsing binary, dimming slightly when a companion passes in front of it.', coords: 'RA 1h 25m · Dec +60° 14′' },
  mirach: { name: 'Mirach', kind: 'β Andromedae · Red giant', dist: 197, distLabel: '197 light-years',
    fact: 'Stargazers use it as a signpost: hop up two stars from Mirach and you land on the Andromeda Galaxy. The line in the photo follows that path.', coords: 'RA 1h 09m · Dec +35° 37′' },
  schedar: { name: 'Schedar', kind: 'α Cassiopeiae · Orange giant', dist: 228, distLabel: '228 light-years',
    fact: 'A giant about 40 times wider than the Sun. The warm colour in the photo is real: it is a cooler star than its blue-white neighbours.', coords: 'RA 0h 40m · Dec +56° 32′' },
  almach: { name: 'Almach', kind: 'γ Andromedae · Double star', dist: 350, distLabel: '350 light-years',
    fact: 'Through a small telescope it splits into a golden star and a blue one, one of the prettiest pairs in the sky.', coords: 'RA 2h 03m · Dec +42° 20′' },
  polaris: { name: 'Polaris', kind: 'α Ursae Minoris · The North Star', dist: 433, distLabel: '433 light-years',
    fact: 'The whole sky turns around a point less than a degree from it. During each sequence the sky rotated about a degree around here, which is why the frames had to be rotated to line up.', coords: 'RA 2h 31m · Dec +89° 16′' },
  segin: { name: 'Segin', kind: 'ε Cassiopeiae · Blue-white giant', dist: 440, distLabel: '~440 light-years',
    fact: 'The eastern tip of the W. A hot giant star, thousands of times more luminous than the Sun.', coords: 'RA 1h 54m · Dec +63° 40′' },
  navi: { name: 'Navi', kind: 'γ Cassiopeiae · Shell star', dist: 550, distLabel: '~550 light-years',
    fact: 'Astronaut Gus Grissom named it after his middle name, Ivan, spelled backwards, as a navigation star for Apollo. It spins so fast it throws off a disc of gas, and its brightness changes without warning.', coords: 'RA 0h 56m · Dec +60° 43′' },
  m52: { name: 'M52', kind: 'Open star cluster', dist: 5000, distLabel: '~5,000 light-years',
    fact: 'A loose family of a few hundred stars that formed together and are slowly drifting apart.', coords: 'RA 23h 24m · Dec +61° 35′' },
  ngc663: { name: 'NGC 663', kind: 'Open star cluster', dist: 6800, distLabel: '~6,800 light-years',
    fact: 'Larger and richer than its famous neighbour M103, yet most people skip right past it.', coords: 'RA 1h 46m · Dec +61° 14′' },
  double: { name: 'Double Cluster', kind: 'NGC 869 & NGC 884 · Twin star clusters', dist: 7500, distLabel: '~7,500 light-years',
    fact: 'Two young clusters, each about 13 million years old, sitting side by side. The Greek astronomer Hipparchus noted them around 130 BC.', coords: 'RA 2h 20m · Dec +57° 08′' },
  ngc7789: { name: 'Caroline’s Rose', kind: 'NGC 7789 · Open star cluster', dist: 7600, distLabel: '~7,600 light-years',
    fact: 'Discovered by Caroline Herschel in 1783. Through a telescope its star chains swirl like petals. Here it is a soft knot of light.', coords: 'RA 23h 57m · Dec +56° 43′' },
  ngc457: { name: 'Owl Cluster', kind: 'NGC 457 · Open star cluster', dist: 7900, distLabel: '~7,900 light-years',
    fact: 'Two bright stars make the eyes and the cluster makes the body. Some see an owl, others see E.T.', coords: 'RA 1h 19m · Dec +58° 17′' },
  ngc281: { name: 'Pacman Nebula', kind: 'NGC 281 · Emission nebula', dist: 9500, distLabel: '~9,500 light-years',
    fact: 'A cloud of hydrogen lit up by young stars forming inside it. The pink is light from hydrogen atoms, and it is real. Through a telescope a dark wedge gives it a Pac-Man mouth.', coords: 'RA 0h 52m · Dec +56° 37′' },
  m103: { name: 'M103', kind: 'Open star cluster', dist: 10000, distLabel: '~10,000 light-years',
    fact: 'The last entry in Charles Messier’s catalogue as he published it in 1781.', coords: 'RA 1h 33m · Dec +60° 39′' },
  m31: { name: 'Andromeda Galaxy', kind: 'M31 · Spiral galaxy', dist: 2.5e6, distLabel: '2.5 million light-years',
    fact: 'About 220,000 light-years across, with roughly a trillion stars. It is heading our way at about 110 km/s and will merge with the Milky Way in around 4.5 billion years. Its two companion galaxies, M32 and M110, sit right beside it.', coords: 'RA 0h 42m · Dec +41° 16′' },
  m33: { name: 'Triangulum Galaxy', kind: 'M33 · Spiral galaxy', dist: 2.73e6, distLabel: '2.73 million light-years',
    fact: 'About 60,000 light-years across with some 40 billion stars. Under very dark skies it is one of the most distant things the naked eye can see.', coords: 'RA 1h 33m · Dec +30° 40′' },
};
for (const k in O) O[k].id = k;

// Positions are fractions of each photo; the third number is the zoom used when flying to the object.
// minz hides a label until the view is zoomed in that far.
const IMAGES = {
  wide: {
    src: '/img/wide.jpg?v=3', sm: '/img/wide-sm.jpg?v=3',
    spots: {
      milkyway: [0.565, 0.10, 2.0], caph: [0.5652, 0.3576, 4], schedar: [0.5927, 0.4592, 4], achird: [0.5699, 0.4778, 5],
      navi: [0.5248, 0.4813, 4], ruchbah: [0.5130, 0.5597, 4], segin: [0.4451, 0.5925, 4], polaris: [0.0970, 0.2954, 4],
      double: [0.5005, 0.7305, 6], m31: [0.8196, 0.5500, 6], m33: [0.933, 0.8675, 6], almach: [0.7156, 0.8667, 5],
      mirach: [0.8850, 0.7102, 5], ngc7789: [0.605, 0.3138, 6], m52: [0.5277, 0.2094, 6], ngc281: [0.5848, 0.4937, 6],
      m103: [0.4963, 0.5777, 6], ngc457: [0.5417, 0.5612, 6],
    },
    lines: [['caph', 'schedar'], ['schedar', 'navi'], ['navi', 'ruchbah'], ['ruchbah', 'segin'],
            ['mirach', 'muAnd'], ['muAnd', 'nuAnd'], ['nuAnd', 'm31'], ['mirach', 'almach']],
    extra: { muAnd: [0.8519, 0.6287], nuAnd: [0.8173, 0.5808] },
    tour: ['milkyway', 'schedar', 'achird', 'navi', 'polaris', 'double', 'm31', 'm33', 'almach'],
    leftLabels: ['m33', 'mirach', 'segin', 'ngc457', 'achird'],
    minz: { caph: 1.7, navi: 1.7, ruchbah: 1.7, segin: 1.7, m52: 1.7, ngc7789: 1.7, achird: 2.6, ngc281: 2.6, m103: 2.6, ngc457: 2.6 },
  },
  tele: {
    src: '/img/tele.jpg?v=3', sm: '/img/tele-sm.jpg?v=3',
    spots: {
      schedar: [0.8092, 0.2832, 4], achird: [0.7327, 0.3337, 4], navi: [0.5896, 0.3263, 3.5], ruchbah: [0.5408, 0.5689, 3.5],
      segin: [0.3243, 0.6481, 3.5], ngc281: [0.7742, 0.3977, 6], m103: [0.5035, 0.6128, 5], ngc457: [0.6378, 0.5816, 5],
      ngc663: [0.4438, 0.6845, 5],
    },
    lines: [['schedar', 'navi'], ['navi', 'ruchbah'], ['ruchbah', 'segin']],
    extra: {},
    tour: ['schedar', 'ngc281', 'achird', 'navi', 'ngc457', 'm103', 'ngc663', 'segin'],
    leftLabels: ['schedar', 'ngc663'],
    minz: { ngc663: 1.5, achird: 1.5 },
  },
};

export const objects = O;
export const photos = {
  'cassiopeia-to-andromeda': {
    ...IMAGES.wide, model: MODELS.wide, no: 1, title: 'Cassiopeia to Andromeda', focal: '17 mm',
    alt: 'Wide view from Cassiopeia to the Andromeda Galaxy, with the Milky Way running through it',
    cmp: '/img/wide-cmp.jpg?v=3', single: '/img/wide-single.jpg?v=2',
  },
  cassiopeia: {
    ...IMAGES.tele, model: MODELS.tele, no: 2, title: 'The W of Cassiopeia', focal: '56 mm',
    alt: 'Close view of the constellation Cassiopeia',
    cmp: '/img/tele-cmp.jpg?v=3', single: '/img/tele-single.jpg?v=2',
  },
};
