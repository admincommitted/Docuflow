// Work Queue reads that are the same for every user and slow to build (tab counts, Accounts / Bills "All") are kept a
// few seconds. Any write through the API (approve, reject, pay, bill, expense filling ...) empties the cache when its
// answer goes out, so a user's own change always shows; changes made outside this app show within the TTL.
const MAX_ENTRIES = 50;
const entries = new Map();

export function clearApprovalsCache() {
  entries.clear();
}

/** The kept answer of `key` while younger than ttlMs, else read() (shared by callers that ask meanwhile). */
export function cachedRead(key, ttlMs, read) {
  const kept = entries.get(key);
  if (kept && Date.now() - kept.at < ttlMs) return kept.promise;
  const entry = { at: Date.now(), promise: read() };
  entries.set(key, entry);
  entry.promise.catch(() => entries.get(key) === entry && entries.delete(key));
  if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value);
  return entry.promise;
}

/** Router middleware: a write (not GET / HEAD) empties the cache when it is answered. */
export function clearApprovalsCacheOnWrite(req, res, next) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.once('finish', clearApprovalsCache);
    res.once('close', clearApprovalsCache);
  }
  next();
}
