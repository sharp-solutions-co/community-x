export function canonicalPair(a: string, b: string): [string, string] {
  return Buffer.compare(Buffer.from(a, "utf8"), Buffer.from(b, "utf8")) <= 0
    ? [a, b]
    : [b, a];
}
