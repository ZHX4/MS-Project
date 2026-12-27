"""Builds the people of the 3D site: web/src/three/people.bin.

    MAKEHUMAN_ASSETS=/path/to/assets  python scripts/people/bake.py [name ...]

Bodies, faces, hair and clothes come from the CC0 MakeHuman data; hijabs, bags, poses and the walk are made here.
Every person: one mesh in three degrees of detail, one 1024 px picture, and the positions of 21 bones for each posture.
"""
import io, json, os, struct, subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import ConvexHull, cKDTree
from makehuman import A, BONE, BONES, B, CAT, ORDER, SKIN, SKIN_TRIS, base_weights, body, item, joint, macro, proxy
from cloth import grid, hijab, normals

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../web/src/three/people.bin'); ATLAS = 1024
OWN, TOP, LOW, HEAD, HAIR, BAG, FLESH, PHONE = range(8)                                                                        # which colour of the person a piece takes

# ---- 21 bones
RIG = ['root', 'spine', 'chest', 'neck', 'head'] + [f'{n}{s}' for n in ('clav', 'uarm', 'farm', 'hand', 'thigh', 'shin', 'foot', 'toes') for s in 'LR']; R = {n: i for i, n in enumerate(RIG)}
PARENT = dict(root=None, spine='root', chest='spine', neck='chest', head='neck') | {f'{a}{s}': (b if b in ('chest', 'root') else b + s) for a, b in dict(clav='chest', uarm='clav', farm='uarm', hand='farm', thigh='root', shin='thigh', foot='shin', toes='foot').items() for s in 'LR'}
HEADS = dict(root='root', spine='spine04', chest='spine02', neck='neck01', head='head') | {f'{a}{s}': f'{b}.{s}' for a, b in dict(clav='clavicle', uarm='upperarm01', farm='lowerarm01', hand='wrist', thigh='upperleg01', shin='lowerleg01', foot='foot', toes='toe1-1').items() for s in 'LR'}


def reduced():
    """Which of the 21 bones stands for each of the 163."""
    direct = {v: R[k] for k, v in HEADS.items()} | {'spine05': 0, 'pelvis.L': 0, 'pelvis.R': 0}; out = []
    for b in BONES:
        n = b
        while n['name'] not in direct: n = BONES[BONE[n['parent']]]
        out.append(direct[n['name']])
    return np.array(out)


def rot(axis, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); i, j = [(1, 2), (2, 0), (0, 1)][axis]; m = np.eye(4); m[i, i] = m[j, j] = c; m[i, j] = -s; m[j, i] = s; return m
def move(p): m = np.eye(4); m[:3, 3] = p; return m


def turn_to(a, b):
    """Smallest rotation that takes direction a to direction b."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); x = np.cross(a, b); c = a @ b; K = np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]]); m = np.eye(4); m[:3, :3] = np.eye(3) + K + K @ K / (1 + c); return m
def arms_down(v):
    """From the A-pose of the data to somebody who stands: arms that hang, legs together, bent fingers.  Returns the matrices of the 163 bones."""
    G = {}; goal = {'upperarm01': ('lowerarm01', (.15, -1, -.05)), 'lowerarm01': ('wrist', (.05, -1, .13)), 'upperleg01': ('lowerleg01', (.03, -1, .03)), 'lowerleg01': ('foot', (.0, -1, -.05))}
    for b in ORDER:
        n = b['name']; h = joint(v, n); M = np.eye(4); s = 1 if n.endswith('.L') else -1; up = G[b['parent']] if b['parent'] else np.eye(4)
        if n[:-2] in goal: end, d = goal[n[:-2]]; M[:3, :3] = up[:3, :3].T @ turn_to(up[:3, :3] @ (joint(v, end + n[-2:]) - h), np.array(d) * [s, 1, 1])[:3, :3] @ up[:3, :3]
        if n[:-2] == 'foot': M[:3, :3] = up[:3, :3].T
        if n.startswith('finger') and not n.startswith('finger1'): M = rot(2, -s * (9 + 4 * int(n[6])))
        G[n] = up @ move(h) @ M @ move(-h)
    return np.stack([G[b['name']] for b in BONES])


def skin(G, p, w): return np.einsum('vb,bij,vj->vi', w, G[:, :3], np.concatenate([p, np.ones((len(p), 1))], 1), optimize=True)


# ---- pictures
def image(name, size=None): im = Image.open(A + 'textures/' + name).convert('RGBA'); return np.asarray(im if not size else im.resize((size, size), Image.LANCZOS)).astype(float) / 255
lin = lambda c: np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
def cloth(im, uv, contrast=1., pattern=1.):
    """Grey picture whose used part has the mean .5 (linear): it is multiplied by the colour of the person."""
    g = lin(im[..., :3]) @ [.3, .55, .15]; x, y = (uv[:, 0] * (g.shape[1] - 1)).astype(int) % g.shape[1], ((1 - uv[:, 1]) * (g.shape[0] - 1)).astype(int) % g.shape[0]; m = np.median(g[y, x]); g = np.clip(.5 * (g / max(m, 1e-3)) ** contrast, .1, .98); g = srgb(g); return np.stack([g] * 3, -1)
def plain(): return np.full((8, 8, 3), float(srgb(np.array(.5))))                                                       # smooth cloth without a pattern
def paint(size, uv, tri, values):
    """Draws triangles into a picture; values per corner are interpolated.  Returns the picture and where something was drawn."""
    out = np.zeros((size, size, values.shape[-1])); hit = np.zeros((size, size), bool); P = np.stack([uv[..., 0], 1 - uv[..., 1]], -1) * size - .5
    for q, v in zip(P[tri] if tri is not None else P, values):
        a, b = np.floor(q.min(0)).astype(int).clip(0, size - 1), np.ceil(q.max(0)).astype(int).clip(0, size - 1); y, x = np.mgrid[a[1]:b[1] + 1, a[0]:b[0] + 1]; d = np.linalg.det(np.stack([q[1] - q[0], q[2] - q[0]]))
        if abs(d) < 1e-9: continue
        e = np.stack([x, y], -1) - q[0]; u = (e[..., 0] * (q[2] - q[0])[1] - e[..., 1] * (q[2] - q[0])[0]) / d; w = (e[..., 1] * (q[1] - q[0])[0] - e[..., 0] * (q[1] - q[0])[1]) / d; m = (u > -.02) & (w > -.02) & (u + w < 1.02); out[y[m], x[m]] = v[0] + u[m][:, None] * (v[1] - v[0]) + w[m][:, None] * (v[2] - v[0]); hit[y[m], x[m]] = True
    return out, hit
def face(name, v, brow, beard, seed):
    """Picture of the skin with eyebrows and beard drawn on it, so that they are soft at the edges."""
    im = image(name, 2048)[..., :3] ** (.72 if 'african' in name else 1); n = len(im); uvs = B['uvs'].reshape(-1, 2).astype(float); eye = joint(v, 'eye.L'); chin = joint(v, 'jaw', 'tail'); e = eye[1] - chin[1]; T = SKIN_TRIS[(v[SKIN_TRIS[:, :, 0], 1] > chin[1] - .9).all(1)]; r = np.random.default_rng(seed); P = v[T[:, :, 0]]; mid = P.mean(1); front = mid[:, 2] > eye[2] - 2.2; T, P, mid = T[front], P[front], mid[front]; tree = cKDTree(mid)
    def to_uv(p):
        k = tree.query(p, k=10)[1]; A0 = P[k]; a, b = A0[:, :, 1] - A0[:, :, 0], A0[:, :, 2] - A0[:, :, 0]
        c = np.zeros((len(p), 10, 3))
        for i in range(len(p)):
            for j in range(10): s, *_ = np.linalg.lstsq(np.stack([a[i, j], b[i, j]], 1), p[i] - A0[i, j, 0], rcond=None); c[i, j] = (1 - s.sum(), *s)
        off = np.maximum(-c.min(2), 0); j = off.argmin(1); i = np.arange(len(p)); return (uvs[T[k[i, j]][:, :, 1]] * c[i, j][:, :, None]).sum(1)
    if beard:
        y, x = (P[..., 1] - chin[1]) / e, np.abs(P[..., 0]) / .72; wide = np.clip((x - .2) / .75, 0, 1); top = .47 + .45 * wide ** 2.2; mask, hit = paint(n, uvs[T[:, :, 1]], None, np.stack([y, x, top], -1)); y, x, top = mask[..., 0], mask[..., 1], mask[..., 2]
        soft = lambda a, w: np.clip(a / w + .5, 0, 1); m = soft(top - y, .12) * soft(y + .08, .16) * soft(1.12 - x, .15); lips = ((x / .36) ** 2 + ((y - .37) / .085) ** 2); m *= soft(lips - 1.1, .5); m *= 1 - .45 * soft(y - .47, .05) * soft(.1 - x, .08); m *= hit
        noise = np.asarray(Image.fromarray(r.normal(0, 1, (n // 2, n // 2)).astype(np.float32)).resize((n, n), Image.BICUBIC)) * .5 + r.normal(0, 1, (n, n)) * .5; m = np.clip(m * (beard + .22 * noise * m), 0, .84)[..., None]; im = im * (1 - m) + np.array([.10, .075, .06]) * m
    b = brow; q = to_uv(b['p']); t = b['t']; src = b['im']; a, hit = paint(n, q, t[:, :, 0], b['uv'][t[:, :, 1]]); ok = hit & (a[..., 0] >= 0); h = len(src); g = src[((1 - a[ok][:, 1]) * (h - 1)).astype(int).clip(0, h - 1), (a[ok][:, 0] * (h - 1)).astype(int).clip(0, h - 1)][:, 3]; A1 = np.zeros((n, n)); A1[ok] = g; A1 = np.asarray(Image.fromarray(A1.astype(np.float32)).resize((n // 2, n // 2), Image.BOX).resize((n, n), Image.BICUBIC)); A1 = np.clip(A1 * 1.25, 0, .88)[..., None]; return im * (1 - A1) + np.array([.11, .08, .065]) * A1
def strands(im, dark=1.):
    g = lin(im[..., :3]).mean(-1); a = im[..., 3]; m = np.median(g[a > .5]); return np.stack([srgb(np.clip(.5 * g / max(m, 1e-3) * dark, .05, .98)), a, a], -1)


def piece(q, kind, im, dens=1., share=None, keep=None, lock=False):
    t = q['t'] if keep is None else q['t'][keep]; return dict(p=q['p'], w=q['w'], t=t, uv=q['uv'], kind=kind, im=im, dens=dens, share=share, shade=q.get('shade'), lock=lock)
def components(q):
    T = q['t'][:, :, 0]; E = np.concatenate([T[:, :2], T[:, 1:]]); _, l = connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(len(q['p']),) * 2), False); return l


# ---- bags
def section(p, a, u, d, wide, off, n=40):
    """Closed strap around the torso: hull of the points p near the plane through a, spanned by u and d."""
    u, d = u / np.linalg.norm(u), d / np.linalg.norm(d); m = np.cross(u, d); q = p - a; near = np.abs(q @ m) < .22; s = np.stack([q[near] @ u, q[near] @ d], 1); h = s[ConvexHull(s).vertices]; c = h.mean(0); k = (np.linalg.norm(h - c, axis=1) + off) / np.linalg.norm(h - c, axis=1); h = c + (h - c) * k[:, None]
    e = np.concatenate([h, h[:1]]); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(e, axis=0), axis=1))]; t = np.linspace(0, l[-1], n, endpoint=False); h = np.stack([np.interp(t, l, e[:, i]) for i in (0, 1)], 1); o = h - c; o /= np.linalg.norm(o, axis=1, keepdims=True)
    P = a + h[:, :1] * u + h[:, 1:] * d; N = o[:, :1] * u + o[:, 1:] * d; r = [P + m * wide / 2, P + m * wide / 2 + N * .09, P - m * wide / 2 + N * .09, P - m * wide / 2]; return np.stack(r).reshape(-1, 3), n
def rounded(c, r, e=.35, n=22, m=14):
    f = lambda x, k: np.sign(x) * np.abs(x) ** k; a, b = np.meshgrid(np.linspace(0, 2 * np.pi, n + 1), np.linspace(.02, np.pi - .02, m)); P = np.stack([f(np.sin(b), e) * f(np.cos(a), e), f(np.cos(b), e), f(np.sin(b), e) * f(np.sin(a), e)], -1).reshape(-1, 3) * r + c
    i, j = np.meshgrid(np.arange(m - 1), np.arange(n), indexing='ij'); k = (i * (n + 1) + j).ravel(); t = np.concatenate([np.stack([k, k + 1, k + n + 1], 1), np.stack([k + 1, k + n + 2, k + n + 1], 1)]); return P, t, np.stack([a / 2 / np.pi, 1 - b / np.pi], -1).reshape(-1, 2)
def fabric(seed=3, n=192):
    r = np.random.default_rng(seed); y, x = np.mgrid[:n, :n]; g = .5 + .05 * r.normal(0, 1, (n, n)) + .035 * ((x + y) % 4 < 2); g -= .16 * (np.abs(y - n * .27) < 2) + .1 * (np.abs(y - n * .60) < 1.5); g += .1 * (np.abs(y - n * .27) < .6); g *= 1 - .25 * np.clip((y / n - .8) / .2, 0, 1); g = srgb(np.clip(g, .05, .95)); return np.stack([g] * 3, -1)
def bag(style, torso, tw, J):
    """Rucksack on both shoulders, or a bag at the side with one strap across.  torso: points of the clothes without the arms, tw: their weights."""
    parts = []; tree = cKDTree(torso); one = lambda n, name: np.tile(np.eye(21)[R[name]], (n, 1)); y0 = J['neck01'][1]
    def add(P, t, uv, w): parts.append((P, t, uv, w))
    def strap(a, u, d, wide, off, drop=None):
        P, n = section(torso, np.array(a), np.array(u), np.array(d), wide, off); t = np.concatenate([grid(4, n)]); q = np.concatenate([np.stack([np.arange(n) + 3 * n, (np.arange(n) + 1) % n + 3 * n, np.arange(n)], 1), np.stack([(np.arange(n) + 1) % n + 3 * n, (np.arange(n) + 1) % n, np.arange(n)], 1)]); t = np.concatenate([t, q]); _, k = tree.query(P); add(P, t, np.stack([np.tile(np.linspace(.1, .9, n), 4), np.repeat([.44, .46, .5, .52], n)], 1), tw[k])
    if style == 'rucksack':
        back = torso[(np.abs(torso[:, 0]) < 1) & (torso[:, 1] > y0 - 3.4) & (torso[:, 1] < y0 - .8)][:, 2]; z = np.quantile(back, .03)
        for c, r in (((0, y0 - 2.55, z - .72), (1.42, 2.2, .74)), ((0, y0 - 3.35, z - 1.45), (1.12, 1.1, .3))): P, t, uv = rounded(np.array(c), np.array(r)); P[:, 0] *= 1 - .12 * np.clip((P[:, 1] - c[1]) / r[1], 0, 1); add(P, t, uv, one(len(P), 'chest'))
        for s in (1, -1): strap((s * .95, y0 - .4, 0), (s * .28, -1, 0), (0, 0, 1), .5, .06)
    if style == 'side':
        hip = torso[np.abs(torso[:, 1] - y0 + 5.6) < .5]; x = np.quantile(hip[:, 0], .01); P, t, uv = rounded(np.array([x - .32, y0 - 5.9, -.35]), np.array([.36, 1.05, 1.35])); add(P, t, uv, one(len(P), 'root'))
        strap((0, y0 - 2.6, .1), (1.25, 2.35, 0), (0, 0, 1), .3, .06)
    o = 0; P, T, U, W = [], [], [], []
    for p, t, uv, w in parts: P.append(p); T.append(t + o); U.append(uv); W.append(w); o += len(p)
    T = np.concatenate(T); return dict(p=np.concatenate(P), t=np.stack([T, T], -1), uv=np.concatenate(U), w=np.concatenate(W))


# ---- the persons
FACE = lambda **k: {n.replace('__', '/').replace('_', '-'): x for n, x in k.items()}
def both(name, x): g, n = name.split('/'); return {f'{g}/l-{n}': x, f'{g}/r-{n}': x}
PEOPLE = {
    'man1': dict(sex='male', outfit='sweater', hair='short02', skin='young_caucasian_male', bag='rucksack', beard=.32, shape={'head/head-oval': .5, 'nose/nose-hump-incr': .3, 'chin/chin-width-decr': .2}, african=.22, weight=.45, tall=1.76),
    'man2': dict(sex='male', outfit='striped', hair='short01', skin='young_caucasian_male2', bag='rucksack', beard=.8, shape={'head/head-square': .5, 'nose/nose-scale-horiz-incr': .3, 'mouth/mouth-scale-horiz-incr': .3, **both('eyes/eye-scale-decr', .2)}, african=.12, weight=.6, tall=1.78),
    'man3': dict(sex='male', outfit='jacket', hair='short01', skin='young_caucasian_male', bag='rucksack', shape={'head/head-rectangular': .6, 'nose/nose-scale-vert-incr': .3, 'chin/chin-height-incr': .3, 'nose/nose-curve-convex': .4}, african=.05, weight=.4, tall=1.79),
    'man4': dict(sex='male', outfit='sweater', hair='short04', skin='young_african_male', bag=None, shape={'head/head-round': .4, 'mouth/mouth-lowerlip-volume-incr': .2}, african=.45, weight=.5, tall=1.74, tone=1.5),
    'man5': dict(sex='male', outfit='suit', hair='short04', skin='middleage_caucasian_male', bag=None, beard=.75, shape={'head/head-fat-incr': .3, 'nose/nose-hump-incr': .4, 'head/head-square': .3}, african=.1, weight=.66, tall=1.76),
    'woman1': dict(sex='female', outfit='robe', long=1., skin='young_caucasian_female', bag='side', shape={'head/head-oval': .6, 'nose/nose-hump-incr': .15}, african=.15, weight=.5, tall=1.64),
    'woman2': dict(sex='female', outfit='jacket+skirt', long=.95, skin='young_caucasian_female2', bag='rucksack', shape={'head/head-round': .5, 'nose/nose-scale-vert-decr': .2, **both('cheek/cheek-volume-incr', .3)}, african=.2, weight=.55, tall=1.62),
    'woman3': dict(sex='female', outfit='robe', long=1.75, skin='young_caucasian_female2', bag=None, shape={'head/head-diamond': .4, 'nose/nose-curve-convex': .3, 'mouth/mouth-scale-horiz-incr': .2}, african=.3, weight=.6, tall=1.63),
    'woman4': dict(sex='female', outfit='tunic+jeans', long=.9, skin='young_caucasian_female', bag='rucksack', shape={'head/head-invertedtriangular': .4, 'nose/nose-point-up': .2, **both('eyes/eye-scale-incr', .2)}, african=.08, weight=.45, tall=1.66),
    'woman5': dict(sex='female', outfit='blazer+skirt', long=.9, skin='middleage_caucasian_female', bag=None, shape={'head/head-rectangular': .3, 'head/head-fat-incr': .2}, african=.12, weight=.6, tall=1.64),
}


def person(name):
    C = PEOPLE[name]; sex = C['sex']; v = body({**macro(sex, african=C['african'], weight=C['weight'], muscle=.5 if sex == 'male' else .4), 'mouth/mouth-angles-up': .35, **C['shape']}); W = base_weights(); few = reduced(); G = arms_down(v); parts = []; gone = np.zeros(len(v), bool)
    J0 = {b['name']: joint(v, b['name']) for b in BONES}; J = {n: (G[BONE[n]] @ np.r_[p, 1])[:3] for n, p in J0.items()}; J['chin'] = (G[BONE['jaw']] @ np.r_[joint(v, 'jaw', 'tail'), 1])[:3]
    small = lambda w: np.stack([w[:, few == k].sum(1) for k in range(21)], 1)
    def fit(o): q = proxy(o['file'], v, W); q['p'] = skin(G, q['p'], q['w']); q['w'] = small(q['w']); return q
    def wear(kind, i):
        o = item(kind, i); q = fit(o); gone[q['gone']] = True; q['im'] = image(o['material']['diffuse'], 1024 if kind == 'outfits' else 512); q['c'] = components(q); return q
    pv = skin(G, v, W); arm = [R[a + s] for a in ('uarm', 'farm', 'hand') for s in 'LR']; hipY, kneeY = J['upperleg01.L'][1], J['lowerleg01.L'][1]; O = C['outfit']; only = lambda q, l: np.isin(q['c'][q['t'][:, 0, 0]], l); floor = pv[:SKIN, 1].min()

    def robe(lo=None, hi=None, slim=1.):
        """Long loose dress: the robe of the data without its belt and without its waist."""
        q = wear('outfits', 'mindfront_kimono'); k = only(q, [0]); p, w = q['p'], q['w']; free = w[:, arm].sum(1) < .2; y = p[:, 1]; zc = .1
        bust, hem = y[free].max() - 3.4, y.min()
        for ax, c in ((0, 0.), (2, zc)):
            ys = np.linspace(hem, bust, 24); half = np.array([np.quantile(np.abs(p[free & (np.abs(y - a) < .35), ax] - c), .97) for a in ys]); goal = np.maximum(half, half[-1] + (max(half[:4].max(), half[-1] * 1.12) - half[-1]) * (1 - (ys - hem) / (bust - hem)) ** .8); f = np.interp(y, ys, goal / half); f = np.where(free, 1 + (f - 1) * np.clip((bust - y) / .8, 0, 1), 1); p[:, ax] = c + (p[:, ax] - c) * f
        for a in 'LR':                                                                                                  # narrower sleeves, which follow the two halves of the arm
            S0, E0, H0 = J['upperarm01.' + a], J['lowerarm01.' + a], J['wrist.' + a]; m = np.where(~free & (np.sign(p[:, 0]) == (1 if a == 'L' else -1)))[0]; q0 = p[m]; L1, L2 = np.linalg.norm(E0 - S0), np.linalg.norm(H0 - E0); u1, u2 = (E0 - S0) / L1, (H0 - E0) / L2
            g1, g2 = (q0 - S0) @ u1, (q0 - E0) @ u2; low = g2 > 0; g = np.where(low, L1 + np.minimum(g2, L2 * .99), g1); axis = np.where(low[:, None], E0 + np.minimum(g2, L2 * .99)[:, None] * u2, S0 + g1[:, None] * u1); x = q0 - np.where(low[:, None], E0 + g2[:, None] * u2, axis); r = np.linalg.norm(x, axis=1); lim = np.interp(g, [0, L1, L1 + L2], [.95, .62, .5]); new = axis + x * (np.where(r > lim, lim + (r - lim) * .12, r) / np.maximum(r, 1e-6))[:, None]
            f = np.clip(g / 1.2 - .1, 0, 1)[:, None]; p[m] = q0 + (new - q0) * f; el = np.clip((g - L1) / .9 + .5, 0, 1); N = np.zeros((len(m), 21)); N[:, R['uarm' + a]] = 1 - el; N[:, R['farm' + a]] = el; f = np.clip((g - 1.2) / 1.2, 0, 1)[:, None]; w[m] = w[m] * (1 - f) + N * f
        below = np.clip((hipY + .2 - y) / (hipY - kneeY), 0, 2); side = np.clip(p[:, 0] / 2.6 + .5, 0, 1); side = side * side * (3 - 2 * side); leg = np.clip(below / .55, 0, 1) * .84; shin = np.clip((below - .8) / .45, 0, 1) * .8; s = free & (below > 0); N = np.zeros((s.sum(), 21)); N[:, 0] = 1 - leg[s]
        for a, b in ((side, 'L'), (1 - side, 'R')): N[:, R['thigh' + b]] = leg[s] * a[s] * (1 - shin[s]); N[:, R['shin' + b]] = leg[s] * a[s] * shin[s]
        fore = w[:, [R[b + c] for b in ('farm', 'hand') for c in 'LR']].sum(1)[q['t'][:, :, 0]]; P3 = p[q['t'][:, :, 0]]; long = np.linalg.norm(P3 - np.roll(P3, 1, 1), axis=2).max(1); k &= ~((fore.max(1) > .2) & ((long > 1.3) | (np.ptp(fore, axis=1) > .9) & (long > .6)))                                       # nothing joins the cuffs to the skirt
        w[s] = N; ty = p[q['t'][:, :, 0], 1]; bottom = floor + .3
        if lo is None: p[:, 1] = np.where(y < hipY, bottom + (y - hem) * (hipY - bottom) / (hipY - hem), y)
        else: k &= (ty > lo + .02).any(1); p[:, 1] = np.where(free, np.maximum(p[:, 1], lo), p[:, 1])
        if hi is not None: k &= (ty < hi).all(1) & free[q['t'][:, :, 0]].all(1); f = np.clip((p[:, 1] - hi + 2.2) / 1.4, 0, 1); p[:, 0] *= 1 - (1 - slim) * f; p[:, 2] = zc + (p[:, 2] - zc) * (1 - (1 - slim) * f)
        return q, k

    grey = lambda q, k, c=1.: cloth(q['im'], q['uv'][np.unique(q['t'][k][:, :, 1])], c)
    def cut(q, l, kind, dens=1., share=1., c=1.): k = only(q, l); parts.append(piece(q, kind, grey(q, k, c), dens, share, k))
    if O == 'sweater': q = wear('outfits', 'male_casualsuit02'); q['im'] = image('outfit_male_casualsuit02_solid.jpg', 1024) if os.path.exists(A + 'textures/outfit_male_casualsuit02_solid.jpg') else q['im']; cut(q, [1], TOP, c=.45); cut(q, [0], LOW)
    if O == 'striped': q = wear('outfits', 'male_casualsuit03'); cut(q, [0], TOP); cut(q, [1], LOW)
    if O in ('jacket', 'jacket+skirt'):
        q = wear('outfits', 'male_casualsuit05'); cut(q, [1, 0], TOP, 1, 2., .8)
        k = only(q, [2]); parts.append(piece(q, OWN, q['im'][..., :3] * .9, .8, .3, k)); O == 'jacket' and cut(q, [3], LOW)
    if O == 'suit': q = wear('outfits', 'male_elegantsuit01'); parts.append(piece(q, OWN, q['im'][..., :3], 1, 2.))
    if O == 'robe': q, k = robe(); parts.append(piece(q, TOP, plain(), .6, 1.6, k))
    if O == 'tunic+jeans':
        q, k = robe(lo=kneeY + 1.1); parts.append(piece(q, TOP, plain(), .6, 1.4, k)); q = wear('outfits', 'male_casualsuit05'); q['t'] = q['t'][(q['p'][q['t'][:, :, 0], 1] < kneeY + 1.9).all(1)]; cut(q, [3], LOW, .8, .7)
    if O == 'blazer+skirt':
        q = wear('outfits', 'toigo_female_double-breasted_suit'); cut(q, [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11], TOP, 1, 1.4); k = only(q, [12, 13, 14, 15, 16]); parts.append(piece(q, OWN, q['im'][..., :3], .5, .3, k))
    if '+skirt' in O: q, k = robe(hi=hipY + .7, slim=.78); parts.append(piece(q, LOW, plain(), .5, .8, k))
    q = wear('shoes', C.get('shoes', 'shoes04' if sex == 'male' else 'shoes02')); g = lin(q['im'][..., :3]) @ [.3, .55, .15]; g = srgb(np.clip((g / np.median(g)) ** .6 * (.016 if name != 'man2' else .42), 0, .8)); parts.append(piece(q, OWN, np.stack([g] * 3, -1), .5, .35))
    if C['bag']:
        torso = [(x['p'], x['w']) for x in parts if x['kind'] in (TOP, OWN)]; tp = np.concatenate([a for a, _ in torso]); tw = np.concatenate([b for _, b in torso]); ok = (tw[:, arm].sum(1) < .35) & (tp[:, 1] > hipY - 1.2) & (tp[:, 1] < J['neck01'][1] + .05); q = bag(C['bag'], tp[ok], tw[ok], J); parts.append(piece(q, BAG, fabric(), .6, .7))
    solid_p = np.concatenate([pv] + [x['p'] for x in parts]); o = len(pv); T = [SKIN_TRIS[:, :, 0]]
    for x in parts:
        if x['kind'] != BAG: T.append(x['t'][:, :, 0] + o)
        o += len(x['p'])
    T = np.concatenate(T); T = T[(solid_p[T, 1] > J['neck01'][1] - 5).all(1)]
    # face, hands
    big = small(W); main = big.argmax(1); hold = np.isin(main, [R['head'], R['neck'], R['handL'], R['handR'], R['farmL'], R['farmR']]) | (main == R['chest']) & (pv[:, 1] > J['neck01'][1] - 1.1); hold &= ~gone
    if sex == 'female':
        P, shade = hijab(pv, J, (solid_p, T), seed=sum(map(ord, name)), long=C['long']); rows, cols = shade.shape; rim = P[1]; c = rim.mean(0); r = np.abs(rim - c).max(0); is_head = pv[:, 1] > J['neck01'][1] - 1.2; is_head &= np.abs(pv[:, 0]) < 1.6
        hold &= ~is_head | (((pv[:, 0] - c[0]) / (r[0] + .13)) ** 2 + ((pv[:, 1] - c[1]) / (r[1] + .16)) ** 2 < 1) & (pv[:, 2] > J['head'][2] - .1)
        for x in parts:                                                                                                 # the straps go under the cloth
            if x['kind'] == BAG: d, near = cKDTree(P.reshape(-1, 3)).query(x['p']); under = (d < 1.1) & (near // cols < rows - 2); x['t'] = x['t'][~under[x['t'][:, :, 0]].all(1)]
        P = P.reshape(-1, 3); t = grid(rows, cols); n = normals(P, t); t = t if (n * (P - J['head'])).sum() > 0 else t[:, ::-1]; cl = [x for x in parts if x['kind'] != BAG]; pts = np.concatenate([pv] + [x['p'] for x in cl]); pw = np.concatenate([big] + [x['w'] for x in cl]); ok = pw[:, [R['handL'], R['handR'], R['farmL'], R['farmR']]].sum(1) < .1; _, k = cKDTree(pts[ok]).query(P, k=8); w = pw[ok][k].mean(1)
        for s in 'LR': w[:, R['chest']] += .55 * w[:, R['uarm' + s]] + .5 * w[:, R['clav' + s]]; w[:, R['uarm' + s]] *= .45; w[:, R['clav' + s]] *= .5
        y = np.clip((P[:, 1] - J['neck01'][1] + .1) / (J['chin'][1] - J['neck01'][1] - .1), 0, 1); y = (y * y * (3 - 2 * y))[:, None]; w[:, R['head']] = w[:, R['neck']] = 0; w /= np.maximum(w.sum(1, keepdims=True), 1e-9); w = w * (1 - y) + y * np.eye(21)[R['head']]
        U = np.stack(np.meshgrid(np.linspace(0, 1, cols), np.linspace(1, 0, rows)), -1).reshape(-1, 2); im = np.asarray(Image.fromarray(shade.astype(np.float32)).resize((320, 200), Image.BICUBIC)); im = srgb(np.clip(.5 * im * (1 + .03 * np.random.default_rng(1).normal(0, 1, im.shape)), 0, 1)); parts.append(piece(dict(p=P, t=np.stack([t, t], -1), uv=U, w=w), HEAD, np.stack([im] * 3, -1), .8, 1.7))
    o = item('eyebrows', 'eyebrow010' if sex == 'male' else 'eyebrow001'); brow = proxy(o['file'], v, W); brow['im'] = image(o['material']['diffuse'])
    parts.append(piece(dict(p=pv, w=big, t=SKIN_TRIS, uv=B['uvs'].reshape(-1, 2).astype(float)), FLESH, face(f"skin_{C['skin']}.jpg", v, brow, C.get('beard', 0), sum(map(ord, name))), 1.9, 3., hold[SKIN_TRIS[:, :, 0]].all(1)))
    q = fit(dict(file=CAT['eyeMesh'])); a = q['uv'][q['t'][:, :, 1]].mean(1); k = ~((a[:, 0] > .86) & (a[:, 1] < .14)); k &= q['p'][q['t'][:, :, 0], 2].mean(1) > J['eye.L'][2] + .02; parts.append(piece(q, OWN, (image('eyes_brown.png', 512)[..., :3] * [.42, .5, .55] + image('eyes_darkbrown.png', 512)[..., :3] * [.58, .5, .45]) ** .85, 2.2, .3, k))
    q = wear('eyelashes', 'eyelashes01'); parts.append(piece(q, HAIR, strands(q['im'], .5), 1.6, .08))
    if C.get('hair'): q = wear('hair', C['hair']); parts.append(piece(q, HAIR, strands(q['im']), 1.3, 1.5))
    h = J['wrist.R'] + [.42, -1., .12]; P, t, uv = rounded(h, np.array([.05, .74, .37]), .2, 8, 4); im = np.full((16, 16, 3), .06); parts.append(piece(dict(p=P, t=np.stack([t, t], -1), uv=uv * .5 + .25, w=np.tile(np.eye(21)[R['handR']], (len(P), 1))), PHONE, im, .3, .06))
    # metres, feet on the floor, face to -z
    k = C['tall'] / (pv[:SKIN, 1].max() - floor); low = min(x['p'][np.unique(x['t'][:, :, 0]), 1].min() for x in parts); to = lambda p: (p - [0, low, 0]) * [-k, k, -k]
    for x in parts: x['p'] = to(x['p'])
    return name, dict(parts=parts, joints=np.stack([to(J[HEADS[n]]) for n in RIG]))


# ---- pictures of one person on one sheet
def sheet(parts):
    charts = []
    for x in parts:
        t = x['t']; uv = x['uv']; E = np.concatenate([t[:, :2, 1], t[:, 1:, 1]]); _, l = connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(len(uv),) * 2), False); lab = l[t[:, 0, 1]]; x['nuv'] = np.zeros_like(uv); P = x['p'][t[:, :, 0]]; Q = uv[t[:, :, 1]]; a3 = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) / 2; a2 = np.abs(np.cross(np.c_[Q[:, 1] - Q[:, 0], np.zeros(len(Q))], np.c_[Q[:, 2] - Q[:, 0], np.zeros(len(Q))])[:, 2]) / 2
        for c in np.unique(lab):
            f = lab == c; ids = np.unique(t[f][:, :, 1]); lo, hi = uv[ids].min(0), uv[ids].max(0); d = np.sqrt(a3[f].sum() / max(a2[f].sum(), 1e-9)); w = x['dens'] * (1.7 if x['kind'] == FLESH and P[f][:, :, 1].mean() > 1.2 else 1); charts.append((x, ids, lo, hi, np.maximum((hi - lo) * d * w, .004)))
    def pack(s):
        o = sorted(range(len(charts)), key=lambda i: -charts[i][4][1]); X = Y = H = 0; at = {}
        for i in o:
            w, h = np.ceil(charts[i][4] * s).astype(int) + 4
            if w > ATLAS: return None
            if X + w > ATLAS: Y += H; X = H = 0
            if Y + h > ATLAS: return None
            at[i] = (X, Y, w, h); X += w; H = max(H, h)
        return at
    lo, hi = 50., 4000.
    for _ in range(26): mid = (lo + hi) / 2; lo, hi = (mid, hi) if pack(mid) else (lo, mid)
    at = pack(lo); S = np.full((ATLAS, ATLAS, 3), .5)
    for i, (x, ids, a, b, _) in enumerate(charts):
        X, Y, w, h = at[i]; im = x['im']; H, L = im.shape[:2]; e = (b - a) / np.array([w - 4, h - 4]); a, b = a - e * 2, b + e * 2; box = (a[0] * L, (1 - b[1]) * H, b[0] * L, (1 - a[1]) * H); pad = 8; big = Image.fromarray((np.pad(im, ((pad, pad), (pad, pad), (0, 0)), 'edge') * 255).clip(0, 255).astype(np.uint8)); f = max(1, int((box[2] - box[0]) / w)); part = big.resize((int(w), int(h)), Image.LANCZOS, box=tuple(np.clip(np.array(box) + pad, 0, [L + 16, H + 16, L + 16, H + 16]))); S[Y:Y + h, X:X + w] = np.asarray(part) / 255.; u = (x['uv'][ids] - a) / (b - a); x['nuv'][ids] = np.stack([(X + u[:, 0] * w) / ATLAS, (Y + (1 - u[:, 1]) * h) / ATLAS], 1)
    f = io.BytesIO(); Image.fromarray((S * 255).round().astype(np.uint8)).save(f, 'JPEG', quality=84, subsampling=0, optimize=True); return f.getvalue(), lo


# ---- postures
def rig(J, turn, shift=(0, 0, 0)):
    G = np.zeros((21, 4, 4))
    for i, n in enumerate(RIG): M = turn.get(n, np.eye(4)); p = PARENT[n]; G[i] = (G[R[p]] if p else move(shift)) @ move(J[i]) @ M @ move(-J[i])
    return G
X = lambda d: rot(0, d); Yr = lambda d: rot(1, d); Z = lambda d: rot(2, d); SIDE = dict(L=-1, R=1)
curve = lambda pts: (lambda t: np.interp(t % 1, *np.array(pts + [(1, pts[0][1])]).T / np.array([[1], [1]])))
HIPC = curve([(0, 28), (.1, 25), (.2, 16), (.3, 6), (.4, -3), (.5, -10), (.56, -8), (.62, 0), (.7, 17), (.8, 28), (.9, 31)]); KNEE = curve([(0, 4), (.06, 11), (.13, 17), (.25, 11), (.38, 5), (.5, 11), (.6, 34), (.68, 56), (.74, 61), (.82, 47), (.9, 20), (.96, 5)]); ANK = curve([(0, 0), (.07, -6), (.2, 3), (.35, 8), (.47, 10), (.56, -4), (.62, -17), (.7, -9), (.8, 0), (.9, 2)])
def walking(t, amp):
    q = {}; w = 2 * np.pi * t
    for s, o in (('L', 0), ('R', .5)):
        u = t + o; q['thigh' + s] = X(HIPC(u) * amp); q['shin' + s] = X(-KNEE(u)); q['foot' + s] = X(ANK(u)); q['toes' + s] = X(np.interp(u % 1, [0, .42, .57, .64, .75, 1], [0, 0, 28, 10, 0, 0])); a = np.cos(2 * np.pi * (u + .5)); q['uarm' + s] = X(1 + 14 * a) @ Z(SIDE[s] * 1); q['farm' + s] = X(7 + 8 * a); q['hand' + s] = X(4)
    y = 4 * np.cos(w); q['root'] = Yr(y) @ Z(-2.5 * np.sin(w)); q['spine'] = Yr(-y) @ Z(2 * np.sin(w)); q['chest'] = Yr(-.9 * y) @ X(-2); q['neck'] = Yr(.4 * y); q['head'] = Yr(.5 * y) @ X(1.5); return q
def two(**k): return {n + s: f(SIDE[s]) for n, f in k.items() for s in 'LR'}
STILL = [  # standing: at ease, weight on one leg, reading a phone, talking, hands together, looking aside
    ({**two(uarm=lambda s: X(2), farm=lambda s: X(10)), 'head': Yr(6)}, 'stand'),
    ({'root': Z(3), 'thighL': X(9) @ Z(-5), 'shinL': X(-16), 'footL': X(7), 'thighR': Z(-3), 'spine': Z(-3), 'chest': Z(-1), 'uarmL': X(-3), 'uarmR': X(6), 'farmL': X(14), 'farmR': X(22), 'head': Yr(-14) @ X(-2)}, 'stand'),
    ({'uarmR': X(20) @ Z(4), 'farmR': Yr(30) @ X(80), 'handR': Yr(-62) @ X(8), 'uarmL': X(1), 'farmL': X(12), 'neck': X(-9), 'head': X(-18) @ Yr(-5), 'thighL': X(5), 'shinL': X(-9), 'footL': X(4)}, 'stand'),
    ({'uarmL': X(18) @ Z(-6), 'farmL': Yr(-14) @ X(72), 'handL': X(12), 'uarmR': X(8), 'farmR': Yr(8) @ X(38), 'chest': Yr(6), 'head': Yr(10) @ X(3)}, 'stand'),
    ({**two(uarm=lambda s: X(16), farm=lambda s: Yr(s * 46) @ X(52), hand=lambda s: X(-6)), 'head': X(-3) @ Yr(-7)}, 'stand'),
    ({**two(uarm=lambda s: X(-2), farm=lambda s: X(13)), 'chest': Yr(-5), 'neck': Yr(-12), 'head': Yr(-20), 'root': Z(-2), 'spine': Z(2), 'thighL': Z(2), 'thighR': X(7) @ Z(3), 'shinR': X(-12), 'footR': X(5)}, 'stand'),
]
SEAT = [  # sitting: hands on the table, writing, listening; and kneeling
    ({**two(thigh=lambda s: X(86) @ Z(s * 5), shin=lambda s: X(-84), uarm=lambda s: X(26) @ Z(s * 5), farm=lambda s: Yr(s * 16) @ X(62), foot=lambda s: X(-2)), 'spine': X(-4), 'neck': X(-4), 'head': X(2)}, 'sit'),
    ({**two(thigh=lambda s: X(86) @ Z(s * 4), shin=lambda s: X(-80), foot=lambda s: X(-6)), 'spine': X(-10), 'chest': X(-9), 'neck': X(-8), 'head': X(-15) @ Yr(-6), 'uarmR': X(38) @ Z(6), 'farmR': Yr(26) @ X(60), 'uarmL': X(36) @ Z(-10), 'farmL': Yr(-34) @ X(66)}, 'sit'),
    ({**two(thigh=lambda s: X(84) @ Z(s * 6), shin=lambda s: X(-92), uarm=lambda s: X(16) @ Z(s * 4), farm=lambda s: Yr(s * 20) @ X(56), foot=lambda s: X(8)), 'spine': X(4), 'head': Yr(12) @ X(-2)}, 'sit'),
    ({**two(thigh=lambda s: X(74) @ Z(s * 6), shin=lambda s: X(-150), foot=lambda s: X(-52), uarm=lambda s: X(22), farm=lambda s: Yr(s * 12) @ X(34)), 'spine': X(-6), 'chest': X(-4), 'neck': X(-10), 'head': X(-16)}, 'kneel'),
]
STEPS = 48; STRIDE = 1.42


def postures(P):
    J = P['joints']; feet = np.concatenate([x['p'][np.unique(x['t'][:, :, 0])] for x in P['parts']]); fw = np.concatenate([x['w'][np.unique(x['t'][:, :, 0])] for x in P['parts']]); f = fw[:, [R[n + s] for n in ('foot', 'toes') for s in 'LR']].sum(1) > .5; sole, sw = feet[f], fw[f]; hip = J[R['thighL']][1]; low = lambda G: skin(G, sole, sw)[:, 1].min()
    # length of the step so that the standing foot does not slide: the ankle has to go back by .5 stride while the other leg swings
    def travel(a): g = [rig(J, walking(t, a)) for t in (.1, .42)]; z = [(m[R['footL']] @ np.r_[J[R['footL']], 1])[2] for m in g]; return (z[1] - z[0]) / .32
    lo, hi = .5, 1.25
    for _ in range(20): m = (lo + hi) / 2; lo, hi = (m, hi) if travel(m) < STRIDE else (lo, m)
    rows = []; y = []
    for i in range(STEPS): G = rig(J, walking(i / STEPS, lo)); rows.append(G); y.append(-low(G))
    y = np.array(y); y = np.minimum(y, y.mean() + .03); s = y.copy()
    for _ in range(3): s = (np.roll(s, 1) + 2 * s + np.roll(s, -1)) / 4
    for G, h in zip(rows, s): G[:, 1, 3] += h
    for q, how in STILL + SEAT:
        G = rig(J, q)
        if how == 'sit': G[:, 1, 3] += .55 - (G[0] @ np.r_[J[R['thighL']], 1])[1]; e = low(G); G[:, 1, 3] += max(0, .0 - e)
        else: every = skin(G, feet, fw); G[:, 1, 3] -= every[:, 1].min() if how == 'kneel' else low(G)
        if how != 'stand': G[:, 2, 3] += .0
        rows.append(G)
    return np.stack(rows)[:, :, :3], lo


# ---- one file
def pack4(w):
    k = np.argsort(-w, 1)[:, :4]; v = np.take_along_axis(w, k, 1); v /= v.sum(1, keepdims=True); q = np.floor(v * 255).astype(int); q[:, 0] += 255 - q.sum(1); return k.astype(np.uint8), q.astype(np.uint8)


def finish(done):
    """Fewer triangles, then everything into one binary."""
    TRI = (11000, 3200, 1100); jobs, blob = [], bytearray(); put = lambda a: (lambda o: (o, a.size))((lambda o: (blob.extend(a.tobytes()), o)[1])(len(blob)))
    for name, P in done:
        total = sum(x['share'] for x in P['parts'])
        for x in P['parts']:
            u, inv = np.unique(x['t'].reshape(-1, 2), axis=0, return_inverse=True); x['u'] = u; T = inv.reshape(-1, 3); w = normals(x['p'], x['t'][:, :, 0]); x['n'] = w[u[:, 0]]; n = [max(int(k * x['share'] / total), 8 if x['share'] < .1 else 24) for k in TRI]; jobs.append(dict(p=put(x['p'][u[:, 0]].astype('<f4')), u=put((x['nuv'][u[:, 1]] * ATLAS / P['scale']).astype('<f4')), hold=.0 if x['im_flat'] else .6 / max(np.ptp(x['p'][u[:, 0]], axis=0).max(), .05), i=put(T.astype('<u4').ravel()), targets=n))
    h = json.dumps(jobs).encode(); h += b' ' * (-(len(h) + 4) % 4)
    with tempfile.TemporaryDirectory() as d:
        open(d + '/a', 'wb').write(struct.pack('<I', len(h)) + h + blob); subprocess.run(['node', HERE + '/simplify.mjs', d + '/a', d + '/b'], check=True); lods = iter(json.load(open(d + '/b')))
    out = bytearray(); meta = []; add = lambda b: (lambda o: (out.extend(b), out.extend(bytes(-len(out) % 4)), [o, len(b)])[2])(len(out))
    for name, P in done:
        pos, nor, uv, bi, bw, kind = [], [], [], [], [], []; index = [[], [], []]; o = 0
        for x in P['parts']:
            l = [np.array(i, int).reshape(-1, 3) for i in next(lods)]; used = np.unique(np.concatenate(l)); to = np.zeros(len(x['u']), int); to[used] = np.arange(len(used)) + o; o += len(used); u = x['u'][used]
            for k in range(3): index[k].append(to[l[k]])
            a, b = pack4(x['w'][u[:, 0]]); pos.append(x['p'][u[:, 0]]); nor.append(x['n'][used]); uv.append(x['nuv'][u[:, 1]]); bi.append(a); bw.append(b); kind.append(np.full(len(u), x['kind'], np.uint8))
        p = np.concatenate(pos); assert np.abs(p).max() < 2 and o < 65536
        meta.append(dict(name=name, woman=name.startswith('woman'), vertices=o, triangles=[int(sum(map(len, i))) for i in index], position=add((p * 16000).round().astype('<i2').tobytes()), normal=add((np.concatenate(nor) * 127).round().astype('i1').tobytes()), uv=add((np.concatenate(uv) * 65535).round().clip(0, 65535).astype('<u2').tobytes()), bone=add(np.concatenate(bi).tobytes()), weight=add(np.concatenate(bw).tobytes()), kind=add(np.concatenate(kind).tobytes()),
                         index=[add(np.concatenate(i).astype('<u2').tobytes()) for i in index], pose=add(P['pose'].transpose(0, 1, 2, 3).astype('<f2').tobytes()), picture=add(P['jpg'])))
    h = json.dumps(dict(bones=21, steps=STEPS, stand=len(STILL), sit=3, kneel=1, stride=STRIDE, people=meta), separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4); open(OUT, 'wb').write(struct.pack('<I', len(h)) + h + out)
    for m in meta: print(m['name'], m['vertices'], m['triangles'], m['picture'][1] // 1000, 'kB picture')
    print(len(out) // 1000, 'kB')


def whole(name):
    n, P = person(name); P['pose'], a = postures(P); P['jpg'], s = sheet(P['parts']); P['scale'] = s; print(n, 'step', round(a, 2), 'pixels per metre', round(s), flush=True); [x.update(im_flat=x.pop('im').std() < .01) for x in P['parts']]; return n, P


if __name__ == '__main__':
    names = sys.argv[1:] or list(PEOPLE)
    with ProcessPoolExecutor(4) as ex: finish(list(ex.map(whole, names)))
