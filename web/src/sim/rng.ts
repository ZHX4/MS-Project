// The generator of the Python program: X(i+1) = 16807 X(i) mod (2^31 - 1).
const A = 16807, M = 2147483647

export class Lcg {
  constructor(private x: number) { this.x = x % M || 1 }
  random() { this.x = (this.x * A) % M; return this.x / M }        // below 2^46, exact in a double
  skip(n: number) { while (n--) this.random() }
}

function pow(a: bigint, n: bigint, m: bigint) {
  let r = 1n
  for (a %= m; n > 0n; n >>= 1n) { if (n & 1n) r = (r * a) % m; a = (a * a) % m }
  return r
}

export function stream(seed: number, k: number, spacing = 2_000_000) {
  const m = BigInt(M)
  return new Lcg(Number((BigInt(seed % M || 1) * pow(BigInt(A), BigInt(k) * BigInt(spacing), m)) % m))
}
