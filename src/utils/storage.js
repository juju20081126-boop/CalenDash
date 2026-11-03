/**
 * Saving to localStorage, which holds everything CalenDash keeps. Browsers cap
 * it at a few megabytes, and once it's full every save fails, so a failed save
 * is reported instead of swallowed.
 */

/** The error a full localStorage throws (engines name it differently). */
function isFull(err) {
  return err?.name === "QuotaExceededError" || err?.name === "NS_ERROR_DOM_QUOTA_REACHED" || err?.code === 22;
}

/**
 * Saves value as JSON and returns whether it worked. When storage is full, the
 * keys in canDrop (caches that can be fetched again) are removed and the save
 * is tried once more.
 */
export function persist(key, value, { canDrop = [], storage } = {}) {
  const text = JSON.stringify(value);
  try {
    (storage ?? localStorage).setItem(key, text);
    return true;
  } catch (err) {
    if (!isFull(err) || !canDrop.length) return false;
  }
  try {
    const store = storage ?? localStorage;
    for (const k of canDrop) store.removeItem(k);
    store.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}
