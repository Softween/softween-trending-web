/** The caller's network: the whole IPv4 address, or the /64 of an IPv6 address, which one home or server owns. */
export function networkOf(request: Request): string {
  const ip =
    request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (!ip.includes(':')) return ip;
  const [head = '', tail = ''] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = ip.includes('::')
    ? [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right]
    : left;
  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '')).join(':');
}

/** Takes one of `limit` uses of `key` in the current window; false once they are used up or cannot be counted. */
export async function take(db: D1Database, key: string, limit: number, windowSeconds: number, now = Date.now()): Promise<boolean> {
  const window = Math.floor(now / 1000 / windowSeconds);
  try {
    const row = await db
      .prepare(
        `INSERT INTO rate_limits (key, count, expires_at) VALUES (?1, 1, datetime(?2, 'unixepoch'))
         ON CONFLICT(key) DO UPDATE SET count = count + 1 WHERE count < ?3 RETURNING count`,
      )
      .bind(`${key}:${window}`, (window + 1) * windowSeconds, limit)
      .first<{ count: number }>();
    return row !== null;
  } catch (err) {
    console.error(`[limits] ${key} could not be counted, refused: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}
