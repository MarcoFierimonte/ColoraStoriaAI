/**
 * Resolves a canonical 301/308 redirect target when an incoming request hits
 * the `www.` alias of the configured `APP_BASE_URL` apex domain.
 *
 * Returns `null` for apex requests, `*.run.app`, `localhost`, or when
 * `APP_BASE_URL` is unset/invalid.
 */
export function resolveCanonicalWwwRedirectUrl(
  requestHost: string | undefined,
  originalUrl: string,
  appBaseUrl: string
): string | null {
  const trimmedBase = appBaseUrl.trim();
  if (!trimmedBase) return null;

  let canonical: URL;
  try {
    canonical = new URL(trimmedBase);
  } catch {
    return null;
  }

  if (canonical.protocol !== 'http:' && canonical.protocol !== 'https:') {
    return null;
  }

  const canonicalHost = canonical.hostname.toLowerCase();
  if (
    !canonicalHost ||
    canonicalHost === 'localhost' ||
    canonicalHost === '127.0.0.1' ||
    canonicalHost.startsWith('www.')
  ) {
    return null;
  }

  const rawHost = requestHost?.split(',')[0]?.trim() ?? '';
  if (!rawHost) return null;

  const incomingHost = rawHost.replace(/:\d+$/, '').toLowerCase();
  if (incomingHost !== `www.${canonicalHost}`) {
    return null;
  }

  const safePath =
    originalUrl.startsWith('/') && !originalUrl.startsWith('//')
      ? originalUrl
      : '/';

  return `${canonical.origin}${safePath}`;
}
