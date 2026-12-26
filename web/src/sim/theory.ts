/** Exact queue formulas, as in src/faculty_sim/queues.py. */
export function mmc(lam: number, mu: number, c: number) {
  const a = lam / mu, rho = a / c; if (rho >= 1) return { rho, pWait: 1, Wq: Infinity, Lq: Infinity }
  let term = 1, sum = 1; for (let k = 1; k < c; k++) sum += term *= a / k
  const last = term * a / c / (1 - rho), pWait = last / (sum + last), Lq = pWait * rho / (1 - rho); return { rho, pWait, Wq: Lq / lam, Lq }
}
export function mm1k(lam: number, mu: number, K: number) {
  const r = lam / mu, p = Array.from({ length: K + 1 }, (_, n) => r ** n), s = p.reduce((a, b) => a + b); const pi = p.map(x => x / s), loss = pi[K], X = lam * (1 - loss), L = pi.reduce((a, x, n) => a + n * x, 0)
  return { loss, X, L, Wq: L / X - 1 / mu, rho: 1 - pi[0] }
}
export function erlangB(a: number, c: number) { let b = 1; for (let k = 1; k <= c; k++) b = a * b / (k + a * b); return b }
