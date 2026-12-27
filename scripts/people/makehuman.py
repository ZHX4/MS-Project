"""Reader for the public-domain (CC0) MakeHuman body data: base mesh, body and face targets, skeleton, clothes.

The data files are not part of this repository (101 MB).  See README.md in this folder.
Units of the data are decimetres; people face +z, their left hand is on +x.
"""
import gzip, json, os, struct
import numpy as np

A = os.path.join(os.environ.get('MAKEHUMAN_ASSETS', 'assets'), '')
KIND = dict(Uint32Array='<u4', Uint16Array='<u2', Uint8Array='u1', Float32Array='<f4', Int16Array='<i2')


def load(f):
    b = open(A + f, 'rb').read(); b = gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b
    n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n]); o = 8 + n
    return h['meta'], {a['name']: np.frombuffer(b, KIND[a['type']], a['length'], o + a['offset']) for a in h['arrays']}


BM, B = load('base.pack'); BASE = B['positions'].reshape(-1, 3).astype(float); SKIN = 13380                      # vertices of the skin; the rest are helpers
TM, TT = load('targets.pack'); CAT = json.load(open(A + 'catalog.json')); BONES = BM['bones']; BONE = {b['name']: i for i, b in enumerate(BONES)}
ORDER = []                                                                                                     # parents before children
while len(ORDER) < len(BONES): ORDER += [b for b in BONES if b not in ORDER and (not b['parent'] or BONES[BONE[b['parent']]] in ORDER)]


def target(name):
    o, n, s = TM['targets'][name]; idx = np.cumsum(TT['idx'][o:o + n].astype(int)) & 65535
    d = np.stack([np.cumsum((TT[c + 'lo'][o:o + n].astype(np.uint16) | TT[c + 'hi'][o:o + n].astype(np.uint16) << 8).view(np.int16).astype(np.int64)).astype(np.int16) for c in 'xyz'], 1) * s
    return idx, d


def body(weights):
    v = BASE.copy()
    for n, k in weights.items():
        if k: i, d = target(n); np.add.at(v, i, d * k)
    return v


def macro(sex, african=.12, muscle=.5, weight=.5, height=.5, ideal=.6):
    """Weights of the targets for a young adult."""
    w = {f'macrodetails/caucasian-{sex}-young': 1 - african, f'macrodetails/african-{sex}-young': african}
    mix = lambda t, lo, mid, hi: {lo: max(0, 1 - 2 * t), mid: 1 - abs(2 * t - 1), hi: max(0, 2 * t - 1)}
    M, W = mix(muscle, 'minmuscle', 'averagemuscle', 'maxmuscle'), mix(weight, 'minweight', 'averageweight', 'maxweight'); H = {'minheight': max(0, 1 - 2 * height), 'maxheight': max(0, 2 * height - 1)}
    for m, a in M.items():
        for q, b in W.items():
            if a * b == 0: continue
            w[f'macrodetails/universal-{sex}-young-{m}-{q}'] = a * b
            for h, c in H.items(): w[f'macrodetails/height/{sex}-young-{m}-{q}-{h}'] = a * b * c
            w[f'macrodetails/proportions/{sex}-young-{m}-{q}-idealproportions'] = a * b * ideal
    return {k: v for k, v in w.items() if v and k in TM['targets']}


def tris(sizes, fv, fu):
    """Corner lists -> triangles of (vertex, uv)."""
    out = []; o = 0
    for s in map(int, sizes):
        c = [(fv[o + i], fu[o + i]) for i in range(s)]; o += s
        if s == 4 and c[3][0] == c[0][0]: s = 3
        for i in range(1, s - 1): out.append((c[0], c[i], c[i + 1]))
    return np.array(out).reshape(-1, 3, 2)


SKIN_TRIS = tris([4] * BM['faceCount'], B['faceVerts'], B['faceUVs']); SKIN_TRIS = SKIN_TRIS[(SKIN_TRIS[:, :, 0] < SKIN).all(1)]


def base_weights():
    """163 bone weights of every vertex of the base mesh."""
    W = np.zeros((len(BASE), len(BONES))); o = B['wOff']
    for i in range(len(BASE)): np.add.at(W[i], B['wBone'][o[i]:o[i + 1]], B['wVal'][o[i]:o[i + 1]])
    s = W.sum(1, keepdims=True); W = np.where(s > 0, W / np.maximum(s, 1e-9), 0); return W


def proxy(f, v, W):
    """Clothes, hair, eyes ...: fitted to the body v, with bone weights taken from it."""
    m, a = load(f); r = a['refs'].reshape(-1, 3); w = a['weights'].reshape(-1, 3); s = [abs(v[k[0]][i] - v[k[1]][i]) / k[2] if k else 1 for i, k in enumerate(m['scale'])]
    p = (v[r] * w[:, :, None]).sum(1) + a['offsets'].reshape(-1, 3) * s
    q = (W[r] * np.maximum(w, 0)[:, :, None]).sum(1); q /= np.maximum(q.sum(1, keepdims=True), 1e-9)
    return dict(p=p, t=tris(a['faceSizes'], a['faceVerts'], a['faceUVs']), uv=a['uvs'].reshape(-1, 2).astype(float), w=q, gone=a['deleteVerts'])


def item(kind, name): return [o for o in CAT[kind] if o['id'] == name][0]
def joint(v, name, end='head'): return v[BM['joints'][BONES[BONE[name]][end]]].mean(0)
