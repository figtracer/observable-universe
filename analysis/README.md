# Analysis

These scripts look for every catalogued star in each photograph and check that the picture really shows it. The stars that pass are the ones the Stars button shows on each photograph's page, and the numbers here are the ones in each page's Checked section. The scripts read the full-size pictures in `../public/img/` and the site's plate solutions in `../public/assets/solutions.js`. They write `../public/assets/stars/<slug>.json` and `results.json`.

Nothing here runs on the site or in CI.

## Run

```sh
pip install -r requirements.txt   # tested with numpy 2.5, scipy 1.18, pillow 13, astropy 8
./run.sh fetch                    # the catalogues, about 330 MB, into cat/
./run.sh solve check site         # fit, check, and write the site's star files
./run.sh jpl                      # optional, needs the network: asteroids and comets from NASA/JPL, into research/
```

Each step can also run alone:
- `solve`: fits this pipeline's own lens model to each picture. It takes about a minute, and writes `out/` and `solution/`.
- `check`: runs every check against `solution/`. It takes about 15 minutes, and writes `out/`.
- `site`: writes the star files, the numbers in each page's Checked section, and `results.json`.

## Catalogues

| catalogue | used for |
|---|---|
| AT-HYG v3.2 (astronexus) | Tycho-2 and Hipparcos positions and proper motions, Gaia DR3 or Hipparcos distances, to V 12.5 |
| HYG v4.1 | Hipparcos distances for V ≤ 4, where Gaia is unreliable; Gliese names; known variable stars |
| Yale Bright Star Catalogue 5 | rotation speeds (v sin i) |
| OpenNGC | clusters, nebulae and galaxies |
| Stellarium `ssystem_minor.ini` | orbits of asteroids and comets |
| NASA/JPL Small-Body Identification | asteroids and comets in the frames on the night (`./run.sh jpl`) |

## Pipeline

| step | script | output in `out/` |
|---|---|---|
| detect stars, first fit | `solve2.py` | `*_det2.npy`, `*_solve.json` |
| lens model | `solve3.py`, `physfit.py`, `solve4.py`, `rmax2.py` | `*_final.json`, copied to `solution/` |
| check every star | `verify2.py` | `*_verify2.json` |
| decoys | `decoy.py` | `decoy.json` |
| proper motion | `pmtest.py`, `spotcheck.py` | `pmtest.json`, `spotcheck.json` |
| variable stars | `varstars.py`, `blindvar.py` | `varstars.json`, `blindvar.json` |
| new objects | `discover.py`, `minorbodies.py`, `farthest.py`, `galaxymap.py`, `clusters.py` | one JSON each |
| researched facts | `crosscheck.py` reads `research/out_*.json` | `merged.json` |
| site | `build_site_data.py` | `../public/assets/stars/*.json`, `results.json` |

**Lens model.** A tangent-plane projection, radial distortion `1 + k1 r² + k2 r⁴ + k3 r⁶`, an affine map to pixels, and a smooth grid of residual corrections (48 × 32 cells). It is fitted to Tycho-2 stars at their positions on the night (epoch 2026.94). Star matching starts from the site's astrometry.net solution for the same picture. Everything after that is fitted here, and its accuracy is measured on stars left out of the fit.

**A star passes when all of these hold:**
- **Position:** a peak of light within 2 px of where the star was on the night (3 px for V < 3).
- **Signal:** at least 8 times the noise.
- **Brightness:** within max(1.2 mag, 3σ) of its catalogue V. This is checked only for V > 4.5, because brighter stars saturate.
- **Colour:** within 3σ of its catalogue B−V. Skipped for saturated stars.
- **Alone:** no comparably bright catalogued star within 10 px.

**Drawn on the site.** A star is drawn from its sky position with the site's own plate solution, as every marker is. A star that the site's solution would place more than 6 px (the `npm run label` tolerance) from the light measured here is left out.

## Results

Numbers from `results.json`. The two photographs are the wide one (`cassiopeia-to-andromeda`, 17 mm) and the close-up (`cassiopeia`, 56 mm).

| | wide | close-up |
|---|---|---|
| catalogued stars looked for | 10,289 (to V 9) | 4,012 (to V 10) |
| passed every check | 6,092 | 3,193 |
| shown on the site | 5,869 | 3,182 |
| left out (site solution more than 6 px off) | 223 | 11 |
| stars the lens model is fitted to | 14,351 | 5,811 |
| lens model on stars left out of the fit, median / 95% | 0.38 / 1.10 px (19″) | 0.30 / 0.93 px (4.9″) |
| site solution against the measured star, median / 95% | 1.71 / 2.95 px | 1.96 / 3.96 px |
| decoys that passed | 0.63% of 49,246 | 0.62% of 19,052 |
| measured brightness against catalogue V (Spearman) | 0.92 | 0.89 |
| measured colour against catalogue B−V (Spearman) | 0.92 | 0.93 |

**Decoys.** `decoy.py` moves every catalogued star 25 to 40 px and runs the same checks. About 1 decoy in 160 passes, so roughly 1 in 160 shown stars could be a chance match.

**Proper motion.** Stars that moved at least 1.2 px since the J2000 catalogue epoch sit where they are in 2026, not where they were in 2000. That is a check the plate solution cannot fake. In the close-up, all 8 such stars are closer to their 2026 positions (median 0.23 px) than to their 2000 positions (2.69 px). μ Cas moved 6.43 px, and is 0.52 px from its 2026 position and 6.84 px from its 2000 one. In the wide photograph, μ Cas is 0.18 px from its 2026 position against 1.88 px, and Groombridge 34 A is 0.26 against 1.65 (it moved 1.63 px).

**Site solution.** The site's astrometry.net solution (SIP order 3) puts stars a median 1.7 px (wide) and 2.0 px (close-up) from where this pipeline measures them, rising towards the corners. That is within the 6 px label tolerance for all but 234 stars, which the site leaves out. A higher SIP order (`--tweak-order 4` or `5`) and less downsampling would probably close most of the gap. That is untested here: data.astrometry.net was not reachable from where this was run.

**Variable stars.** `blindvar.py` compares the brightness of 552 stars measured in both photographs. No star changed between the two. Among stars only in the wide photograph, two are more than 0.8 mag fainter than the catalogue in every aperture and comparison set: S Cep and V Cas, both known long-period variables. R Cas, another long-period variable, measures about V 8.2. A star that seemed brighter than the catalogue (HIP 115542) is inside the cluster M52, where neighbouring stars add light. No unknown variable was found.

**Asteroids and comets.** The NASA/JPL Small-Body Identification service lists one body brighter than V 13 in either frame on the night: (96) Aegle, at V 12.7, too faint to see here. Stellarium's orbits agree.

**Unlisted sources.** `discover.py` looks for compact sources brighter than about V 11 with no catalogued star at their position. The close-up has none. The wide photograph has six. Four are the cores of M31, M32, M110 and M33. The other two (V ≈ 9.7, 17 to 18 times the noise) are at the right edge of the frame, each about 10 px from a catalogued V 12 star, and outside the close-up. They are most likely those stars. They could not be checked against SIMBAD or Gaia, which were not reachable.

**The farthest light.** `farthest.py` measures the light at every catalogued galaxy in the wide photograph, with the stars masked. `galaxymap.py` then checks that the light peaks at the galaxy's catalogued position and not somewhere nearby. IC 342, 11 million light-years away, passes. Its light stands 7.6 times the scatter of the same measurement in the surroundings, and peaks within 5 px of its catalogued centre in both processings of the frames. It is the farthest object shown. NGC 2300 and NGC 2336, about 100 million light-years away, are flagged at the left edge of the wide frame but fail: each has a spot at least as bright within 90 px, and in the first processing of the same frames both are weak (1.9 and 2.9 times the scatter). No supernova or other new diffuse object was searched for.

## Limitations

- **Saturated stars:** the brightest stars in the close-up are saturated, so their centres can be a pixel or two out, and the brightness and colour checks skip them.
- **Faint stars:** below about V 8.5 (wide) and V 10 (close-up), most stars are too faint to pass the signal check. A star that is not shown can still be in the picture.
- **Researched facts:** sizes, temperatures and rotation periods in `research/out_*.json` were gathered from the literature by research agents, which could not reach SIMBAD or VizieR. `crosscheck.py` tests them against AT-HYG distances, the Stefan–Boltzmann law and v sin i. Facts that fail are not shown, and each card lists its sources.
- **Independence:** the two processings of each photograph come from the same frames, so they are not independent data. The two photographs were taken minutes apart with different focal lengths, and are.
