export type CachePolicy = { ttlSeconds: number; maxEntries: number };

type Entry<T> = {
  result: Promise<T>;
  expiresAt?: number;
  timer?: ReturnType<typeof setTimeout>;
};

/** One bounded cache per endpoint and credential. In-flight reads count towards the limit. */
export function createRequestCache<T>({ ttlSeconds, maxEntries }: CachePolicy) {
  const entries = new Map<string, Entry<T>>();

  function invalidate(key: string) {
    const entry = entries.get(key);
    if (entry?.timer) clearTimeout(entry.timer);
    entries.delete(key);
  }

  function clear() {
    for (const key of entries.keys()) invalidate(key);
  }

  function read(key: string, refresh: boolean, load: () => Promise<T>, retain: (result: T) => boolean): Promise<T> {
    const cached = entries.get(key);
    if (cached) {
      // Check the clock as well as the timer in case this server instance was suspended.
      // Even a manual refresh can join a read that's still in flight.
      if (cached.expiresAt === undefined || (!refresh && Date.now() < cached.expiresAt)) return cached.result;
      invalidate(key);
    }

    if (entries.size >= maxEntries) invalidate(entries.keys().next().value!);
    const entry: Entry<T> = { result: load() };
    entries.set(key, entry);

    entry.result = entry.result.then(result => {
      // A refresh, eviction or access refusal may have superseded this request.
      if (entries.get(key) !== entry) return result;
      if (!retain(result)) {
        invalidate(key);
      } else {
        const ttlMs = ttlSeconds * 1000;
        entry.expiresAt = Date.now() + ttlMs;
        entry.timer = setTimeout(() => {
          if (entries.get(key) === entry) invalidate(key);
        }, ttlMs);
        entry.timer.unref?.();
      }
      return result;
    }).catch(error => {
      if (entries.get(key) === entry) invalidate(key);
      throw error;
    });
    return entry.result;
  }

  return { read, clear, invalidate };
}
