export interface ShareNavigatorLike {
  share?: (data?: ShareData) => Promise<void>;
  canShare?: (data?: ShareData) => boolean;
  userActivation?: { readonly isActive: boolean };
}

export type PdfShareOutcome =
  | 'shared'
  | 'cancelled'
  | 'needs_retry_gesture'
  | 'fallback_download'
  | 'failed';

export interface SharePdfFileParams {
  cachedBlob: Blob | null;
  loadBlob: () => Promise<Blob>;
  filename: string;
  title: string;
  nav?: ShareNavigatorLike;
}

export interface SharePdfFileResult {
  outcome: PdfShareOutcome;
  blob: Blob | null;
  error?: unknown;
}

function resolveNavigator(nav?: ShareNavigatorLike): ShareNavigatorLike | undefined {
  if (nav !== undefined) return nav;
  if (typeof navigator !== 'undefined') {
    return navigator as ShareNavigatorLike;
  }
  return undefined;
}

function supportsSharingFiles(
  nav: ShareNavigatorLike | undefined,
  files: File[]
): boolean {
  if (typeof nav?.share !== 'function' || typeof nav.canShare !== 'function') {
    return false;
  }
  try {
    return Boolean(nav.canShare({ files }));
  } catch {
    return false;
  }
}

/**
 * Checks whether the current browser supports Web Share API with PDF file attachments.
 */
export function canSharePdfFiles(nav?: ShareNavigatorLike): boolean {
  const targetNav = resolveNavigator(nav);
  if (
    typeof targetNav?.share !== 'function' ||
    typeof targetNav.canShare !== 'function' ||
    typeof File === 'undefined'
  ) {
    return false;
  }
  try {
    const probe = new File(['%PDF-1.4'], 'coloraricordi.pdf', {
      type: 'application/pdf',
    });
    return Boolean(targetNav.canShare({ files: [probe] }));
  } catch {
    return false;
  }
}

/**
 * Returns true when a Web Share rejection corresponds to the user dismissing the share sheet.
 */
export function isShareAbortError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: unknown }).name === 'AbortError'
  );
}

/**
 * Returns true when Web Share failed because transient user activation expired or was absent.
 */
export function isShareGestureError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const name = 'name' in err ? (err as { name?: unknown }).name : undefined;
  if (name === 'NotAllowedError') return true;
  const message =
    'message' in err ? String((err as { message?: unknown }).message ?? '') : '';
  return /user gesture|user activation/i.test(message);
}

/**
 * Shares a generated PDF file via the Web Share API while preserving synchronous
 * user-gesture activation when the PDF blob is already cached in memory.
 */
export async function sharePdfFile(
  params: SharePdfFileParams
): Promise<SharePdfFileResult> {
  const nav = resolveNavigator(params.nav);

  // Cached path: MUST invoke nav.share() synchronously before any await so
  // transient user activation from the click event is preserved.
  if (params.cachedBlob !== null) {
    const file = new File([params.cachedBlob], params.filename, {
      type: 'application/pdf',
    });
    if (!supportsSharingFiles(nav, [file])) {
      return { outcome: 'fallback_download', blob: params.cachedBlob };
    }
    try {
      await nav!.share!({ files: [file], title: params.title });
      return { outcome: 'shared', blob: params.cachedBlob };
    } catch (err) {
      if (isShareAbortError(err)) {
        return { outcome: 'cancelled', blob: params.cachedBlob };
      }
      if (isShareGestureError(err)) {
        return { outcome: 'fallback_download', blob: params.cachedBlob };
      }
      return { outcome: 'failed', blob: params.cachedBlob, error: err };
    }
  }

  // Uncached path: fetch/master the PDF first; load errors propagate to caller.
  const blob = await params.loadBlob();
  const file = new File([blob], params.filename, { type: 'application/pdf' });
  if (!supportsSharingFiles(nav, [file])) {
    return { outcome: 'fallback_download', blob };
  }

  if (
    typeof nav?.userActivation === 'object' &&
    nav.userActivation !== null &&
    nav.userActivation.isActive === false
  ) {
    return { outcome: 'needs_retry_gesture', blob };
  }

  try {
    await nav!.share!({ files: [file], title: params.title });
    return { outcome: 'shared', blob };
  } catch (err) {
    if (isShareAbortError(err)) {
      return { outcome: 'cancelled', blob };
    }
    if (isShareGestureError(err)) {
      return { outcome: 'needs_retry_gesture', blob };
    }
    return { outcome: 'failed', blob, error: err };
  }
}
