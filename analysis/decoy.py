"""Decoy test: move every catalogue star by a fixed offset (25-40 px, several directions) and run the identical
verification. The fraction of decoys that 'verify' is the false-label rate of the method."""
import sys, json, numpy as np
from paths import *
from verify2 import *
res = {}
for name in ['wide', 'tele']:
    V = json.load(open(f'{name}_verify2.json')); st = V['stars']
    rgb, L = lum(name); H, W = L.shape
    S, Rc, Bc = bgsub(L, H, W), bgsub(rgb[..., 0], H, W), bgsub(rgb[..., 2], H, W)
    noise = 1.4826 * np.median(np.abs(S - np.median(S)))
    vlim = max(s['v'] for s in st)
    clean = [s for s in st if s['offset'] < 2 and not s['blend'] and s['snr'] > 10 and 4.5 < s['v'] < min(vlim, 9.5) and s['bv'] is not None]
    vv = np.array([s['v'] for s in clean]); im = np.array([-2.5 * np.log10(s['flux']) for s in clean]); pm = np.polyfit(vv, im, 2); sm = np.std(im - np.polyval(pm, vv))
    bv = np.array([s['bv'] for s in clean]); co_ = np.array([s['col'] for s in clean]); pc = np.polyfit(bv, co_, 1); sc = np.std(co_ - np.polyval(pc, bv))
    tot = 0; ok = 0; okpos = 0; byv = {}
    for k, (dx, dy) in enumerate([(31, 0), (0, 29), (-27, 17), (22, -35), (-38, -12)]):
        for s in st:
            X, Y = s['x'] + dx, s['y'] + dy
            if not (15 < X < W - 15 and 15 < Y < H - 15): continue
            rap = 4 if s['v'] > 5 else (6 if s['v'] > 3 else 9)
            m = measure(S, Rc, Bc, noise, X, Y, rap)
            if not m: continue
            dmag = -2.5 * np.log10(max(m['flux'], 1e-3)) - np.polyval(pm, s['v'])
            dcol = None if s['bv'] is None else (m['col'] - np.polyval(pc, s['bv'])) / sc
            tol = 3.0 if s['v'] < 3 else 2.0
            checks = [m['offset'] <= tol, m['snr'] >= 8, s['v'] <= 4.5 or abs(dmag) < max(1.2, 3 * sm),
                      dcol is None or s['v'] <= 3 or m['snr'] > 150 or abs(dcol) < 3, not s['blend']]
            tot += 1; ok += all(checks); okpos += checks[0] and checks[1]
            b = byv.setdefault(int(s['v']), [0, 0]); b[0] += 1; b[1] += all(checks)
    res[name] = dict(decoys=tot, false_verified=ok, rate=round(ok / tot, 4), pos_and_snr_rate=round(okpos / tot, 4),
                     real_rate=round(V['summary']['n_verified'] / V['summary']['n_measured'], 3), by_mag={str(k): [b[0], b[1]] for k, b in sorted(byv.items())})
    print(name, res[name])
json.dump(res, open('decoy.json', 'w'), indent=1)
