const SAFE_REDIRECT_BASE = 'https://redirect.invalid';

export function isSafeInternalPath(value: string): boolean {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return false;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return false;

  let decoded = value;
  for (let pass = 0; pass < 2; pass += 1) {
    if (/[\\\u0000-\u001f\u007f]/.test(decoded) || decoded.startsWith('//')) return false;
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    } catch {
      return false;
    }
  }
  return !decoded.startsWith('//');
}

export function sanitizeInternalRedirect(value: string | null | undefined, fallback = '/'): string {
  const safeFallback = isSafeInternalPath(fallback) ? fallback : '/';
  const candidate = String(value ?? '').trim();
  if (!isSafeInternalPath(candidate)) return safeFallback;

  try {
    const parsed = new URL(candidate, SAFE_REDIRECT_BASE);
    if (parsed.origin !== SAFE_REDIRECT_BASE) return safeFallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return safeFallback;
  }
}
