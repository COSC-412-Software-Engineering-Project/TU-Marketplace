'use strict';

/**
 * Checks that an uploaded photo really exists in public Storage, and reads its size
 * (contract §8.3 rule A, steps 3–4). getPublicUrl() returns a URL even if the upload
 * failed, so the server must confirm the file is there.
 *
 * @returns {Promise<{ exists: boolean, size: number|null }>}
 */
function createImageChecker({ timeoutMs = 5000, fetchImpl = globalThis.fetch } = {}) {
  return async function checkImage(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, { method: 'HEAD', signal: controller.signal, redirect: 'follow' });
      if (res.status !== 200) return { exists: false, size: null };
      const raw = res.headers.get('content-length');
      const size = raw != null && /^\d+$/.test(raw) ? Number(raw) : null;
      return { exists: true, size };
    } catch (err) {
      console.warn('[images] HEAD failed:', err && (err.name === 'AbortError' ? 'timeout' : err.message));
      return { exists: false, size: null };
    } finally {
      clearTimeout(timer);
    }
  };
}

module.exports = { createImageChecker };
