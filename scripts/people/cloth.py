"""Hijab: a cloth with a hole for the face, laid over head and shoulders and let fall (position based dynamics)."""
import numpy as np
from scipy.spatial import cKDTree
from makehuman import SKIN


def normals(p, t):
    n = np.zeros_like(p); f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def dense(p, t):
    """Points on a surface, closer together than its vertices."""
    n = normals(p, t); q, m = [p], [n]
    for w in ([1 / 3] * 3, [.6, .2, .2], [.2, .6, .2], [.2, .2, .6], [.5, .5, 0], [0, .5, .5], [.5, 0, .5]):
        w = np.array(w)[None, :, None]; q.append((p[t] * w).sum(1)); m.append((n[t] * w).sum(1))
    m = np.concatenate(m); return np.concatenate(q), m / np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)


def hijab(v, J, solid, seed=1, cols=76, rows=42, steps=300, long=1., slack=1.08):
    """v: posed body, J: joint positions, solid: (points, triangles) of the body and the clothes.  Decimetres, face to +z."""
    r = np.random.default_rng(seed); h = v[:SKIN]; head = h[h[:, 1] > h[:, 1].max() - 2.3]; top = head[:, 1].max(); neck, hd, chin = J['neck01'], J['head'], J['chin']
    a = np.linspace(0, 2 * np.pi, cols, endpoint=False); c, s = np.cos(a), np.sin(a)                                 # 0 = above the forehead
    y1, y0 = top - .47, chin[1] - .12; F = np.stack([s * (.64 + .02 * c), (y1 + y0) / 2 + c * (y1 - y0) / 2, np.zeros(cols)], 1)
    H = h[h[:, 1] > chin[1] - 1.2]; near = cKDTree(H[:, :2])
    for i in range(cols): k = near.query_ball_point(F[i, :2], .15); F[i, 2] = H[k, 2].max() if k else chin[2] - .4
    for _ in range(6): F[:, 2] = (np.roll(F[:, 2], 1) + 2 * F[:, 2] + np.roll(F[:, 2], -1)) / 4
    low = np.clip((-c - .5) / .5, 0, 1); F[:, 2] = (F[:, 2] + .06) * (1 - low) + low * np.minimum(F[:, 2], chin[2] - .16)
    # first guess: from the face over the crown and the neck to a hem on the chest, the shoulders and between the shoulder blades
    hem = np.stack([s * 2.0, neck[1] - .75 * long - .95 * long * np.clip(-c, 0, 1) - .55 * long * np.clip(c, 0, 1) + .5 * np.abs(s) ** 3, -c * 1.5 + neck[2] * .4], 1)
    K = np.stack([s * 1.75, np.where(c > 0, top + .25 - (1 - c) ** 1.2, chin[1] + .1 + .9 * (1 + c) - .55 * np.clip(-c, 0, 1)), np.where(c > 0, -.75 * c + hd[2] * .5, hd[2] * .5 - .15 + 1.3 * np.clip(-c, 0, 1) ** 2)], 1)
    t = np.linspace(0, 1, rows)[:, None, None]; P = (1 - t) ** 2 * F + 2 * t * (1 - t) * K + t * t * hem
    pts, nor = dense(*solid); keep = pts[:, 1] > neck[1] - 4.5; pts, nor = pts[keep], nor[keep]; tree = cKDTree(pts)

    def out(P, d):
        for _ in range(2):
            e, k = tree.query(P, k=6, workers=1); w = 1 / (e + 1e-3); w /= w.sum(-1, keepdims=True); q = (pts[k] * w[..., None]).sum(-2); m = (nor[k] * w[..., None]).sum(-2); m /= np.linalg.norm(m, axis=-1, keepdims=True) + 1e-9
            g = ((P - q) * m).sum(-1); P = P + np.where((g < d) & (e[..., 0] < 1.3), d - g, 0)[..., None] * m
        return P

    def smooth(P, k, first=1):
        for _ in range(k): Q = P.copy(); Q[1:-1] = (P[:-2] + P[2:] + np.roll(P, 1, 1)[1:-1] + np.roll(P, -1, 1)[1:-1]) / 4; P[first:-1] = Q[first:-1]
        return P
    for _ in range(30): P[1:] = out(P[1:], .1); P = smooth(P, 1)
    P[1:] = out(P[1:], .1); L = lambda A, B: np.linalg.norm(A - B, axis=-1)
    k = np.linspace(0, 1, rows)[:, None]; sl = 1 + (slack - 1) * np.clip((k - .3) / .3, 0, 1)
    v0 = L(P[1:], P[:-1]) * (1 + .02 * k[1:]); h0 = L(np.roll(P, -1, 1), P) * sl; d0 = np.sqrt(v0 ** 2 + (h0[1:] * .5 + h0[:-1] * .5) ** 2); b0 = L(P[2:], P[:-2])
    P[8:] += r.normal(0, .02, P[8:].shape); V = np.zeros_like(P); fixed = P[:2].copy()

    def pull(A, B, l0, k): d = B - A; l = np.linalg.norm(d, axis=-1, keepdims=True) + 1e-9; return d * (1 - l0[..., None] / l) * .5 * k
    for _ in range(steps):
        old = P.copy(); V *= .955; V[..., 1] -= .0034; P = P + V
        for _ in range(6):
            q = pull(P[:-1], P[1:], v0, .9); P[:-1] += q; P[1:] -= q
            for o in (0, 1): j = np.arange(o, cols, 2); n = (j + 1) % cols; q = pull(P[:, j], P[:, n], h0[:, j], .9); P[:, j] += q; P[:, n] -= q
            for g in (1, -1): q = pull(P[:-1], np.roll(P[1:], -g, 1), d0, .12); P[:-1] += q; P[1:] -= np.roll(q, g, 1)
            q = pull(P[:-2], P[2:], b0, .1); P[:-2] += q; P[2:] -= q; P += ((np.roll(P, 1, 1) + np.roll(P, -1, 1)) / 2 - P) * .05; P[:2] = fixed
        P = out(P, .09); P[:2] = fixed; V = np.clip(P - old, -.08, .08)
    e = np.clip(1 - np.arange(rows) / 12, 0, 1)[:, None, None]                                                          # smooth near the face
    up = np.clip((P[..., 1] - chin[1]) / .5, 0, 1)[..., None]
    for _ in range(24): Q = smooth(P.copy(), 1, 1); P = P + (Q - P) * np.maximum(np.maximum(e, .06), up); P[2:] = out(P[2:], .13)
    n = normals(P.reshape(-1, 3), grid(rows, cols)).reshape(P.shape); n *= np.sign((n * (P - J['head'])).sum()); P[2:] += .05 * n[2:] * up[2:]
    for _ in range(7): Q = smooth(P.copy(), 1, 1); P = P + (Q - P) * up                                                # no bumps over ears and hair
    # a hem folded inwards at the face, so that the cloth has a thickness
    edge = P[0] + np.stack([-s * .02, -c * .02, np.full(cols, -.14)], 1); P = np.concatenate([edge[None], P]); rows += 1
    # shade of the folds: hollows are darker
    M = P.copy(); M = smooth(M, 5); n = normals(P.reshape(-1, 3), grid(rows, cols)).reshape(P.shape); hollow = ((P - M) * n).sum(-1); shade = np.clip(1 + hollow * 9, .62, 1.12); shade[0] = .7
    return P, shade


def grid(rows, cols):
    """Triangles of a closed band of rows x cols vertices."""
    i, j = np.meshgrid(np.arange(rows - 1), np.arange(cols), indexing='ij'); a, b = (i * cols + j).ravel(), (i * cols + (j + 1) % cols).ravel(); return np.concatenate([np.stack([a, b, a + cols], 1), np.stack([b, b + cols, a + cols], 1)])
