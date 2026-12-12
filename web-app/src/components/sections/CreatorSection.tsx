import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
  type RefObject,
} from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  FileDown,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  Wand2,
} from 'lucide-react';
import {
  buildGenerateColoringRequest,
  getGenerationLogThemeId,
} from '../../config/generationPayload';
import { ORDER_CONFIG } from '../../config/orderConfig';
import { canSharePdfFiles, sharePdfFile } from '../../config/pdfShare';
import { SITE_TEMPLATE } from '../../config/siteTemplate';
import { BOOK_THEMES, type ThemeId } from '../../data/themes';
import { useAuth } from '../../modules/auth';
import {
  logoutInviteApi,
  redeemInviteApi,
  type AccessSessionResponse,
  type BetaInviteQuota,
} from '../../modules/beta-access';
import {
  ColoringApiError,
  exportPrintPdfApi,
  generateColoringPageApi,
  type AdminDebugInfo,
  type AdminTelemetry,
  type ColoringAgeGroup,
  type ColoringGenerationResponse,
  type ColoringStyleMode,
  type PrintPdfLayout,
  type ProviderId,
} from '../../modules/coloring-api';
import { saveGenerationLog } from '../../modules/database';
import {
  fakeDoorApiClient,
  type FakeDoorPackageId,
  type FakeDoorTrialQuota,
} from '../../modules/fake-door';
import type { FeedbackGenerationContext } from '../../modules/feedback';
import {
  validateSinglePhotoFile,
  type ValidatedPhoto,
} from '../../modules/media-validation';
import { FakeDoorBetaModal } from '../FakeDoorBetaModal';
import { FakeDoorPackagesPicker } from '../FakeDoorPackagesPicker';
import { FeedbackForm } from '../FeedbackForm';
import { TURNSTILE_SITE_KEY, TurnstileWidget } from '../TurnstileWidget';
import {
  ModalDialog,
  UiBadge,
  UiButton,
  UiCard,
  UiChip,
  UiFileButton,
  UiIcon,
  UiInput,
  UiSelect,
} from '../ui';

const RIGHTS_STORAGE_KEY = 'cs_rights_ack';

const AGE_COMPLEXITY_BARS: Record<ColoringAgeGroup, number> = {
  '1-2': 1,
  '3-4': 2,
  '5-7': 3,
  '8+': 4,
};

export interface CreatorUtmAttribution {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  referrerHost?: string;
}

export interface CreatorSectionProps {
  sectionRef?: RefObject<HTMLElement | null>;
  headingRef?: RefObject<HTMLHeadingElement | null>;
  accessSession?: AccessSessionResponse | null;
  onAccessSessionChange?: (session: AccessSessionResponse) => void;
  onInviteQuotaUpdate?: (quota: BetaInviteQuota) => void;
  onFakeDoorTrialUpdate?: (trial: FakeDoorTrialQuota) => void;
  utmAttribution?: CreatorUtmAttribution;
  onTelemetryGenerated?: (telemetry: AdminTelemetry | null) => void;
}

function readPersistedRightsAck(): boolean {
  try {
    return (
      typeof sessionStorage !== 'undefined' &&
      sessionStorage.getItem(RIGHTS_STORAGE_KEY) === '1'
    );
  } catch {
    return false;
  }
}

function writePersistedRightsAck(value: boolean) {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (value) {
      sessionStorage.setItem(RIGHTS_STORAGE_KEY, '1');
    } else {
      sessionStorage.removeItem(RIGHTS_STORAGE_KEY);
    }
  } catch {
    // Ignore restricted storage contexts.
  }
}

function scrollElementIntoView(
  el: HTMLElement | null,
  options?: { block?: ScrollLogicalPosition; focusTarget?: HTMLElement | null }
) {
  if (typeof window === 'undefined' || !el) return;
  const prefersReducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;
  el.scrollIntoView({
    behavior: prefersReducedMotion ? 'auto' : 'smooth',
    block: options?.block ?? 'start',
  });
  options?.focusTarget?.focus({ preventScroll: true });
}

async function downloadColoringResultAsPng(result: ColoringGenerationResponse) {
  if (result.outputFormat === 'raster') {
    const link = document.createElement('a');
    link.href = result.imageDataUrl;
    link.download = 'coloraricordi-pagina.png';
    link.click();
    return;
  }

  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Impossibile esportare in PNG'));
    img.src = result.imageDataUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 2000;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const pngUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = 'coloraricordi-pagina.png';
    link.click();
  }
}

function PdfLayoutGraphic({ layout }: { layout: PrintPdfLayout }) {
  return (
    <svg
      width="24"
      height="30"
      viewBox="0 0 24 30"
      fill="none"
      aria-hidden="true"
      className="mx-auto mb-1 block"
    >
      <rect
        x="1.5"
        y="1.5"
        width="21"
        height="27"
        rx="2"
        fill="#FFFFFF"
        stroke="currentColor"
        strokeWidth="2"
      />
      {layout === '1-up' ? (
        <rect
          x="5"
          y="5.5"
          width="14"
          height="19"
          rx="1"
          fill="var(--cs-mint)"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      ) : layout === '2-up' ? (
        <>
          <rect
            x="4.5"
            y="6"
            width="6"
            height="18"
            rx="0.8"
            fill="var(--cs-mint)"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <rect
            x="13.5"
            y="6"
            width="6"
            height="18"
            rx="0.8"
            fill="var(--cs-mint)"
            stroke="currentColor"
            strokeWidth="1.4"
          />
        </>
      ) : (
        <>
          <rect
            x="4.5"
            y="5.5"
            width="6"
            height="8"
            rx="0.8"
            fill="var(--cs-mint)"
            stroke="currentColor"
            strokeWidth="1.3"
          />
          <rect
            x="13.5"
            y="5.5"
            width="6"
            height="8"
            rx="0.8"
            fill="var(--cs-mint)"
            stroke="currentColor"
            strokeWidth="1.3"
          />
          <rect
            x="4.5"
            y="16.5"
            width="6"
            height="8"
            rx="0.8"
            fill="var(--cs-mint)"
            stroke="currentColor"
            strokeWidth="1.3"
          />
          <rect
            x="13.5"
            y="16.5"
            width="6"
            height="8"
            rx="0.8"
            fill="var(--cs-mint)"
            stroke="currentColor"
            strokeWidth="1.3"
          />
        </>
      )}
    </svg>
  );
}

/**
 * Inline landing-page studio for beta-invite unlocking, single-photo upload,
 * style/theme/age selection, AI generation, and A4 PDF/PNG export.
 */
export function CreatorSection({
  sectionRef,
  headingRef,
  accessSession = null,
  onAccessSessionChange,
  onInviteQuotaUpdate,
  onFakeDoorTrialUpdate,
  utmAttribution,
  onTelemetryGenerated,
}: CreatorSectionProps) {
  const { creator, feedback } = SITE_TEMPLATE;
  const headingId = useId();
  const feedbackHeadingId = useId();
  const {
    user,
    isAdmin,
    hasAdminClaim,
    idToken,
    promptVersions,
    activePromptVersion,
    providers,
    refreshIdToken,
  } = useAuth();

  const [photo, setPhoto] = useState<ValidatedPhoto | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [mode, setMode] = useState<ColoringStyleMode>('fedele');
  const [themeId, setThemeId] = useState<ThemeId>('pirati');
  const [ageGroup, setAgeGroup] = useState<ColoringAgeGroup>(
    creator.defaultAgeGroup
  );
  const [acceptedRights, setAcceptedRights] = useState<boolean>(() =>
    readPersistedRightsAck()
  );

  const [isValidatingPhoto, setIsValidatingPhoto] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [result, setResult] = useState<ColoringGenerationResponse | null>(null);
  const [resultContext, setResultContext] =
    useState<FeedbackGenerationContext | null>(null);
  const [feedbackGenerationKey, setFeedbackGenerationKey] = useState(0);

  const [pdfLayout, setPdfLayout] = useState<PrintPdfLayout>('1-up');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isSharingPdf, setIsSharingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<AdminDebugInfo | null>(null);
  const [copiedError, setCopiedError] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [selectedPromptVersion, setSelectedPromptVersion] = useState('');
  const [selectedProviderId, setSelectedProviderId] = useState<ProviderId | ''>('');
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetCounter, setTurnstileResetCounter] = useState(0);

  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [isRedeemingInvite, setIsRedeemingInvite] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const [selectedPackageId, setSelectedPackageId] =
    useState<FakeDoorPackageId>('convenienza_12');
  const [fakeDoorModalOpen, setFakeDoorModalOpen] = useState(false);
  const [pendingFakeDoorSession, setPendingFakeDoorSession] =
    useState<AccessSessionResponse | null>(null);
  const [isRecordingFakeDoorIntent, setIsRecordingFakeDoorIntent] =
    useState(false);
  const [fakeDoorIntentError, setFakeDoorIntentError] = useState<
    string | null
  >(null);
  const [ipLimitExhausted, setIpLimitExhausted] = useState(false);
  const [ipLimitMessage, setIpLimitMessage] = useState<string | null>(null);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);

  const photoRef = useRef<ValidatedPhoto | null>(null);
  photoRef.current = photo;
  const runCounterRef = useRef(0);
  const statusTimerRef = useRef<number | null>(null);
  const pdfNoticeTimerRef = useRef<number | null>(null);
  const cachedPdfRef = useRef<{ key: string; blob: Blob } | null>(null);
  const pendingPdfRef = useRef<{ key: string; promise: Promise<Blob> } | null>(
    null
  );
  const studioCardRef = useRef<HTMLDivElement | null>(null);
  const errorBannerRef = useRef<HTMLDivElement | null>(null);
  const generateActionsRef = useRef<HTMLDivElement | null>(null);

  const supportsWebShare = useMemo(() => canSharePdfFiles(), []);

  useEffect(() => {
    if (!isAdmin) {
      setSelectedPromptVersion('');
      setSelectedProviderId('');
      return;
    }

    if (activePromptVersion && !selectedPromptVersion) {
      setSelectedPromptVersion(activePromptVersion);
    }
    const defaultProvider = providers.find((provider) => provider.isDefault);
    if (defaultProvider && !selectedProviderId) {
      setSelectedProviderId(defaultProvider.id);
    }
  }, [
    isAdmin,
    activePromptVersion,
    providers,
    selectedPromptVersion,
    selectedProviderId,
  ]);

  useEffect(() => {
    return () => {
      if (photoRef.current) {
        URL.revokeObjectURL(photoRef.current.previewUrl);
      }
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
      if (pdfNoticeTimerRef.current !== null) {
        window.clearTimeout(pdfNoticeTimerRef.current);
      }
    };
  }, []);

  const showStatusNotice = (message: string) => {
    setStatusBanner(message);
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    statusTimerRef.current = window.setTimeout(() => {
      setStatusBanner(null);
    }, 3500);
  };

  const showPdfNotice = (message: string, durationMs = 4000) => {
    setPdfNotice(message);
    if (pdfNoticeTimerRef.current !== null) {
      window.clearTimeout(pdfNoticeTimerRef.current);
    }
    pdfNoticeTimerRef.current = window.setTimeout(() => {
      setPdfNotice(null);
    }, durationMs);
  };

  const getPdfFilename = (layout: PrintPdfLayout) =>
    creator.showPdfLayoutSelector
      ? `coloraricordi-stampa-${layout}.pdf`
      : 'coloraricordi-stampa-a4.pdf';

  const resetCreator = () => {
    runCounterRef.current += 1;
    if (photoRef.current) {
      URL.revokeObjectURL(photoRef.current.previewUrl);
    }
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
    if (pdfNoticeTimerRef.current !== null) {
      window.clearTimeout(pdfNoticeTimerRef.current);
      pdfNoticeTimerRef.current = null;
    }
    cachedPdfRef.current = null;
    pendingPdfRef.current = null;
    setPhoto(null);
    setIsDragging(false);
    setMode('fedele');
    setThemeId('pirati');
    setAgeGroup(creator.defaultAgeGroup);
    setIsValidatingPhoto(false);
    setIsGenerating(false);
    setResult(null);
    setResultContext(null);
    setPdfLayout('1-up');
    setIsExportingPdf(false);
    setIsSharingPdf(false);
    setPdfError(null);
    setPdfNotice(null);
    setErrorBanner(null);
    setErrorDetails(null);
    setStatusBanner(null);
    setCopiedError(false);
  };

  const acceptValidatedFile = async (file: File) => {
    setIsValidatingPhoto(true);
    setErrorBanner(null);
    setErrorDetails(null);
    setPdfError(null);
    setPdfNotice(null);
    setStatusBanner(null);

    try {
      const { accepted, rejected } = await validateSinglePhotoFile(file);
      if (rejected) {
        setErrorBanner(rejected.reason);
        return;
      }

      if (accepted) {
        if (photoRef.current) {
          URL.revokeObjectURL(photoRef.current.previewUrl);
        }
        cachedPdfRef.current = null;
        pendingPdfRef.current = null;
        setPhoto(accepted);
        setResult(null);
        setResultContext(null);
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Impossibile leggere questa immagine.';
      setErrorBanner(message);
    } finally {
      setIsValidatingPhoto(false);
    }
  };

  const handleDropFile = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isValidatingPhoto || isGenerating) return;
    const droppedFile = event.dataTransfer.files?.[0];
    if (droppedFile) {
      void acceptValidatedFile(droppedFile);
    }
  };

  const handleRightsToggle = (checked: boolean) => {
    setAcceptedRights(checked);
    writePersistedRightsAck(checked);
  };

  const handleGenerate = async () => {
    if (!photo || !acceptedRights || isGenerating) return;

    if (TURNSTILE_SITE_KEY && !isAdmin && !turnstileToken) {
      setErrorBanner('Completa la verifica di sicurezza prima di generare.');
      return;
    }

    const currentRun = ++runCounterRef.current;
    cachedPdfRef.current = null;
    pendingPdfRef.current = null;
    setErrorBanner(null);
    setErrorDetails(null);
    setCopiedError(false);
    setPdfError(null);
    setPdfNotice(null);
    setStatusBanner(null);
    setIsGenerating(true);
    window.requestAnimationFrame(() =>
      scrollElementIntoView(studioCardRef.current, { block: 'start' })
    );

    try {
      const freshToken = isAdmin && user ? await refreshIdToken() : idToken;
      const generated = await generateColoringPageApi(
        buildGenerateColoringRequest({
          file: photo.file,
          mode,
          themeId,
          ageGroup,
          isAdmin,
          selectedProviderId,
          selectedPromptVersion,
          idToken: freshToken,
          turnstileToken,
        })
      );

      if (runCounterRef.current !== currentRun) return;

      setResult(generated);
      setResultContext(
        mode === 'creativa'
          ? { mode: 'creativa', themeId, ageGroup }
          : { mode: 'fedele' }
      );
      setFeedbackGenerationKey((prev) => prev + 1);
      onTelemetryGenerated?.(generated.adminTelemetry ?? null);
      if (generated.inviteQuota) {
        onInviteQuotaUpdate?.(generated.inviteQuota);
      }
      if (generated.fakeDoorTrial) {
        onFakeDoorTrialUpdate?.(generated.fakeDoorTrial);
      }
      window.requestAnimationFrame(() =>
        scrollElementIntoView(studioCardRef.current, {
          block: 'start',
          focusTarget: headingRef?.current ?? null,
        })
      );

      if (isAdmin && hasAdminClaim && user && generated.adminTelemetry) {
        void saveGenerationLog({
          adminUid: user.uid,
          themeId: getGenerationLogThemeId(mode, themeId),
          telemetry: generated.adminTelemetry,
        }).catch((err) => {
          console.warn('Firestore generation log save failed:', err);
        });
      }
    } catch (err) {
      if (runCounterRef.current !== currentRun) return;

      if (err instanceof ColoringApiError) {
        setErrorBanner(err.message);
        setErrorDetails(err.adminDebugInfo ?? null);
      } else {
        const message =
          err instanceof Error
            ? err.message
            : 'Errore imprevisto durante la generazione. Riprova.';
        setErrorBanner(message);
        setErrorDetails(
          err instanceof Error
            ? { rawBodySnippet: `${err.name}: ${err.message}` }
            : { rawBodySnippet: String(err) }
        );
      }
      window.requestAnimationFrame(() =>
        scrollElementIntoView(errorBannerRef.current, { block: 'nearest' })
      );
    } finally {
      if (runCounterRef.current === currentRun) {
        setIsGenerating(false);
      }
      if (TURNSTILE_SITE_KEY) {
        setTurnstileResetCounter((counter) => counter + 1);
      }
    }
  };

  const ensurePdfBlob = (
    targetResult: ColoringGenerationResponse | null = result,
    targetLayout: PrintPdfLayout = pdfLayout
  ): Promise<Blob> => {
    if (!targetResult) {
      return Promise.reject(new Error('Risultato non disponibile.'));
    }
    const cacheKey = `${targetResult.imageDataUrl}|${targetLayout}`;
    if (cachedPdfRef.current?.key === cacheKey) {
      return Promise.resolve(cachedPdfRef.current.blob);
    }
    if (pendingPdfRef.current?.key === cacheKey) {
      return pendingPdfRef.current.promise;
    }

    const fetchRun = runCounterRef.current;
    const promise = (async () => {
      const freshToken =
        isAdmin && user ? await refreshIdToken(false) : idToken;
      const pdfBlob = await exportPrintPdfApi(
        {
          imageDataUrl: targetResult.imageDataUrl,
          layout: targetLayout,
        },
        freshToken
      );
      if (runCounterRef.current === fetchRun) {
        cachedPdfRef.current = { key: cacheKey, blob: pdfBlob };
      }
      return pdfBlob;
    })().finally(() => {
      if (pendingPdfRef.current?.key === cacheKey) {
        pendingPdfRef.current = null;
      }
    });

    pendingPdfRef.current = { key: cacheKey, promise };
    return promise;
  };

  useEffect(() => {
    if (!result) return;
    void ensurePdfBlob(result, pdfLayout).catch(() => {
      // Silent background warm-up; explicit Download/Share clicks will retry and surface errors.
    });
  }, [result, pdfLayout, isAdmin, user, idToken, refreshIdToken]);

  const triggerPdfBlobDownload = (pdfBlob: Blob) => {
    const blobUrl = URL.createObjectURL(pdfBlob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = getPdfFilename(pdfLayout);
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  };

  const handleDownloadPdf = async () => {
    if (!result || isExportingPdf || isSharingPdf) return;
    setIsExportingPdf(true);
    setPdfError(null);
    setPdfNotice(null);
    setStatusBanner(null);

    try {
      const pdfBlob = await ensurePdfBlob(result, pdfLayout);
      triggerPdfBlobDownload(pdfBlob);
      showPdfNotice('PDF pronto per la stampa!');
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Impossibile generare il PDF per la stampa. Riprova.';
      setPdfError(message);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleSharePdf = async () => {
    if (!result || isExportingPdf || isSharingPdf || !supportsWebShare) return;
    const cacheKey = `${result.imageDataUrl}|${pdfLayout}`;
    const cachedBlob =
      cachedPdfRef.current?.key === cacheKey ? cachedPdfRef.current.blob : null;

    setIsSharingPdf(true);
    setPdfError(null);
    setPdfNotice(null);
    setStatusBanner(null);

    try {
      const shareResult = await sharePdfFile({
        cachedBlob,
        loadBlob: () => ensurePdfBlob(result, pdfLayout),
        filename: getPdfFilename(pdfLayout),
        title: SITE_TEMPLATE.brand.name,
      });

      if (shareResult.outcome === 'needs_retry_gesture') {
        showPdfNotice(
          'PDF pronto! Tocca di nuovo Condividi per inviarlo.',
          6000
        );
        return;
      }

      if (shareResult.outcome === 'fallback_download') {
        if (shareResult.blob) {
          triggerPdfBlobDownload(shareResult.blob);
          showPdfNotice('PDF pronto per la stampa!');
        }
        return;
      }

      if (shareResult.outcome === 'failed') {
        setPdfError(
          'Impossibile condividere il PDF su questo dispositivo. Usa "Scarica PDF".'
        );
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Impossibile generare il PDF per la stampa. Riprova.';
      setPdfError(message);
    } finally {
      setIsSharingPdf(false);
    }
  };

  const handleDownloadPng = async () => {
    if (!result) return;
    setPdfError(null);
    setPdfNotice(null);
    setStatusBanner(null);
    try {
      await downloadColoringResultAsPng(result);
      showPdfNotice('Immagine salvata!');
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Impossibile esportare l’immagine PNG.';
      setPdfError(message);
    }
  };

  const handleCopyAdminError = async () => {
    if (!errorBanner) return;
    const lines: string[] = [`Errore: ${errorBanner}`];
    if (errorDetails) {
      if (errorDetails.statusCode !== undefined) {
        lines.push(
          `HTTP: ${errorDetails.statusCode} ${errorDetails.statusText ?? ''} (${errorDetails.contentType ?? 'unknown'})`.trim()
        );
      }
      if (errorDetails.backendDetails) {
        lines.push(
          `Classe: ${errorDetails.backendDetails.errorName ?? 'Error'} · Provider: ${errorDetails.backendDetails.provider ?? 'default'}`
        );
        if (errorDetails.backendDetails.rawMessage) {
          lines.push(`Raw message:\n${errorDetails.backendDetails.rawMessage}`);
        }
      }
      if (errorDetails.rawBodySnippet) {
        lines.push(`Raw response:\n${errorDetails.rawBodySnippet}`);
      }
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n\n'));
      setCopiedError(true);
      window.setTimeout(() => setCopiedError(false), 2000);
    } catch {
      // Clipboard API may be blocked by browser permissions.
    }
  };

  const handleRedeemInvite = async (event: FormEvent) => {
    event.preventDefault();
    if (isRedeemingInvite) return;
    const trimmed = inviteCodeInput.trim();
    if (!trimmed) {
      setInviteError('Inserisci il codice invito.');
      return;
    }

    setIsRedeemingInvite(true);
    setInviteError(null);
    try {
      const session = await redeemInviteApi(trimmed);
      setInviteCodeInput('');
      setInviteModalOpen(false);
      setIpLimitExhausted(false);
      setIpLimitMessage(null);
      onAccessSessionChange?.(session);
      if (session.invite) {
        showStatusNotice(
          `Invito attivo! Hai ${session.invite.remainingGenerations} generazioni disponibili.`
        );
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Impossibile verificare il codice invito.';
      setInviteError(message);
    } finally {
      setIsRedeemingInvite(false);
    }
  };

  const handleLogoutInvite = async () => {
    await logoutInviteApi().catch(() => {});
    resetCreator();
    const existingTrial = accessSession?.fakeDoorTrial ?? null;
    const hasGift = Boolean(
      accessSession?.fakeDoorEnabled &&
        existingTrial &&
        existingTrial.status === 'granted' &&
        existingTrial.remainingGenerations > 0
    );
    onAccessSessionChange?.({
      inviteRequired: accessSession?.inviteRequired ?? false,
      betaInvitesEnabled: accessSession?.betaInvitesEnabled ?? false,
      hasAccess: hasGift,
      accessSource: hasGift ? 'fake_door_gift' : 'none',
      invite: null,
      fakeDoorEnabled: accessSession?.fakeDoorEnabled ?? false,
      fakeDoorTrial: existingTrial,
    });
  };

  const commitPendingFakeDoorSession = () => {
    if (!pendingFakeDoorSession) return;
    onAccessSessionChange?.(pendingFakeDoorSession);
    setPendingFakeDoorSession(null);
  };

  const handleFakeDoorPayClick = async (packageId: FakeDoorPackageId) => {
    if (
      !photo ||
      !acceptedRights ||
      isValidatingPhoto ||
      isGenerating ||
      isRecordingFakeDoorIntent
    ) {
      return;
    }
    if (TURNSTILE_SITE_KEY && !isAdmin && !turnstileToken) {
      setFakeDoorIntentError(
        'Completa la verifica di sicurezza prima di procedere.'
      );
      return;
    }

    setFakeDoorIntentError(null);
    setErrorBanner(null);
    setStatusBanner(null);
    setIsRecordingFakeDoorIntent(true);

    try {
      const response = await fakeDoorApiClient.recordIntent({
        packageId,
        mode,
        themeId: mode === 'creativa' ? themeId : undefined,
        ageGroup: mode === 'creativa' ? ageGroup : undefined,
        utmSource: utmAttribution?.utmSource,
        utmMedium: utmAttribution?.utmMedium,
        utmCampaign: utmAttribution?.utmCampaign,
        referrerHost: utmAttribution?.referrerHost,
      });
      if (response.trialGranted) {
        setPendingFakeDoorSession(response.session);
        setFakeDoorModalOpen(true);
      } else {
        onAccessSessionChange?.(response.session);
        setIpLimitExhausted(true);
        setIpLimitMessage(response.message);
        window.requestAnimationFrame(() =>
          scrollElementIntoView(headingRef?.current ?? sectionRef?.current ?? null, {
            block: 'start',
            focusTarget: headingRef?.current ?? null,
          })
        );
      }
    } catch (err) {
      setFakeDoorIntentError(
        err instanceof Error
          ? err.message
          : 'Impossibile attivare la prova gratuita beta in questo momento.'
      );
    } finally {
      setIsRecordingFakeDoorIntent(false);
    }
  };

  const selectedTheme = BOOK_THEMES.find((item) => item.id === themeId);
  const fakeDoorEnabled = Boolean(accessSession?.fakeDoorEnabled);
  const betaInvitesEnabled = Boolean(accessSession?.betaInvitesEnabled);
  const activeInvite =
    betaInvitesEnabled && accessSession?.accessSource === 'invite'
      ? accessSession.invite
      : null;
  const fakeDoorTrial = accessSession?.fakeDoorTrial ?? null;
  const isFakeDoorVisitor = Boolean(
    fakeDoorEnabled && !isAdmin && !activeInvite
  );
  const hasActiveFakeDoorGift = Boolean(
    isFakeDoorVisitor &&
      fakeDoorTrial?.status === 'granted' &&
      fakeDoorTrial.remainingGenerations > 0
  );
  const isFakeDoorExhausted = Boolean(
    isFakeDoorVisitor &&
      !result &&
      (ipLimitExhausted || fakeDoorTrial?.status === 'exhausted')
  );
  const isInviteGated = Boolean(
    betaInvitesEnabled &&
      accessSession?.inviteRequired &&
      !fakeDoorEnabled &&
      !isAdmin &&
      !accessSession.hasAccess &&
      !result
  );
  const canFakeDoorProceed = Boolean(
    photo &&
      acceptedRights &&
      !isValidatingPhoto &&
      !isGenerating &&
      (!TURNSTILE_SITE_KEY || isAdmin || Boolean(turnstileToken))
  );
  const fakeDoorPreconditionReason = !acceptedRights
    ? 'Spunta prima la dichiarazione sui diritti qui sopra per abilitare il pagamento.'
    : TURNSTILE_SITE_KEY && !isAdmin && !turnstileToken
      ? 'Completa la verifica di sicurezza prima di procedere.'
      : SITE_TEMPLATE.fakeDoor.preconditionsNote;
  const canGenerateNow = Boolean(
    photo &&
      acceptedRights &&
      !isValidatingPhoto &&
      !isGenerating &&
      (!TURNSTILE_SITE_KEY || isAdmin || Boolean(turnstileToken))
  );
  const generatePreconditionReason = !acceptedRights
    ? creator.generatePreconditionRights
    : TURNSTILE_SITE_KEY && !isAdmin && !turnstileToken
      ? creator.generatePreconditionSecurity
      : null;
  const canGenerateAnother = Boolean(
    isAdmin ||
      (activeInvite ? activeInvite.remainingGenerations > 0 : false) ||
      (isFakeDoorVisitor ? hasActiveFakeDoorGift : false) ||
      (!isFakeDoorVisitor &&
        !activeInvite &&
        !(betaInvitesEnabled && accessSession?.inviteRequired))
  );

  return (
    <section
      ref={sectionRef}
      id={creator.id}
      className="cs-sec scroll-mt-20"
      aria-labelledby={headingId}
    >
      <div className="cs-wrap space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <h2
            id={headingId}
            ref={headingRef}
            tabIndex={-1}
            className="cs-text-h1 focus:outline-none focus-visible:outline-[3px] focus-visible:outline-[var(--cs-pink-strong)] focus-visible:outline-offset-2 rounded-[6px]"
          >
            {result ? creator.titleReady : creator.titleCreate}
          </h2>

          {!isInviteGated && activeInvite ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-surface)] px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">Invito: {activeInvite.label}</span>
                <UiBadge tone="mint" className="font-mono-num">
                  {activeInvite.remainingGenerations}/
                  {activeInvite.maxGenerations} rimaste
                </UiBadge>
                {activeInvite.expiresAtMs ? (
                  <span className="text-[var(--cs-ink-muted)] font-mono-num">
                    Scade il{' '}
                    {new Intl.DateTimeFormat('it-IT', {
                      day: '2-digit',
                      month: '2-digit',
                    }).format(new Date(activeInvite.expiresAtMs))}
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => void handleLogoutInvite()}
                className="font-bold text-[var(--cs-ink-muted)] underline underline-offset-2 hover:text-[var(--cs-ink)] cursor-pointer"
              >
                {creator.inviteLogoutCta}
              </button>
            </div>
          ) : null}
        </div>

        <div aria-live="polite" className="space-y-4">
          {statusBanner ? (
            <UiCard
              tone="mint"
              padding="compact"
              className="text-xs font-bold"
              role="status"
            >
              {statusBanner}
            </UiCard>
          ) : null}

          {isInviteGated ? (
            <UiCard className="max-w-[560px] space-y-3">
              <div className="space-y-1.5">
                <UiBadge tone="yellow">
                  <UiIcon icon={Ticket} size="xs" />
                  <span>Beta privata</span>
                </UiBadge>
                <p className="text-base font-bold text-[var(--cs-ink)]">
                  {creator.inviteGateTitle}
                </p>
              </div>
              {accessSession?.invite &&
              accessSession.invite.remainingGenerations === 0 ? (
                <UiCard tone="yellow" padding="compact" className="text-sm font-bold">
                  {creator.inviteExhaustedPrefix} «{accessSession.invite.label}»
                  ({accessSession.invite.usedGenerations}/
                  {accessSession.invite.maxGenerations}).{' '}
                  {creator.inviteExhaustedHint}
                </UiCard>
              ) : (
                <p className="text-sm leading-relaxed">
                  {creator.inviteGateHint}
                </p>
              )}

              <form
                onSubmit={(event) => void handleRedeemInvite(event)}
                aria-labelledby={headingId}
                className="space-y-2.5"
              >
                <label
                  htmlFor="creator-invite-code"
                  className="block space-y-1"
                >
                  <span className="text-xs font-bold uppercase tracking-wide">
                    {creator.inviteInputLabel}
                  </span>
                  <UiInput
                    id="creator-invite-code"
                    name="inviteCode"
                    type="text"
                    controlSize="lg"
                    mono
                    invalid={Boolean(inviteError)}
                    required
                    aria-describedby={
                      inviteError ? 'creator-invite-error' : undefined
                    }
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    enterKeyHint="done"
                    placeholder={creator.inviteInputPlaceholder}
                    value={inviteCodeInput}
                    disabled={isRedeemingInvite}
                    onChange={(event) => {
                      if (inviteError) {
                        setInviteError(null);
                      }
                      setInviteCodeInput(event.target.value.toUpperCase());
                    }}
                    className="uppercase"
                  />
                </label>

                {inviteError ? (
                  <UiCard
                    id="creator-invite-error"
                    tone="danger"
                    padding="compact"
                    className="text-sm font-bold"
                    role="alert"
                  >
                    {inviteError}
                  </UiCard>
                ) : null}

                <UiButton type="submit" loading={isRedeemingInvite}>
                  {isRedeemingInvite
                    ? creator.inviteUnlockingCta
                    : creator.inviteUnlockCta}
                </UiButton>
              </form>

              <div className="border-t-2 border-[var(--cs-border)]/15 pt-3 space-y-2">
                <p className="text-xs font-medium text-[var(--cs-ink-muted)]">
                  {creator.inviteAlternativeHint}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href="#libri-gratuiti"
                    className="cs-btn cs-btn-mint cs-btn-compact"
                  >
                    {creator.inviteBrowseFreeBooksCta}
                  </a>
                  <a
                    href={`mailto:${ORDER_CONFIG.supportEmail}?subject=${encodeURIComponent(creator.inviteRequestMailSubject)}`}
                    className="cs-btn cs-btn-secondary cs-btn-compact"
                  >
                    {creator.inviteRequestEmailCta}
                  </a>
                </div>
                <p className="text-xs text-[var(--cs-ink-muted)]">
                  Email:{' '}
                  <span className="font-mono-num font-bold text-[var(--cs-ink)]">
                    {ORDER_CONFIG.supportEmail}
                  </span>
                </p>
              </div>
            </UiCard>
          ) : isFakeDoorExhausted ? (
            <UiCard className="max-w-[580px] space-y-4">
              <div className="space-y-2">
                <UiBadge tone="yellow">
                  <UiIcon icon={Sparkles} size="xs" />
                  <span>{SITE_TEMPLATE.fakeDoor.exhaustedCard.badge}</span>
                </UiBadge>
                <p className="text-base font-bold text-[var(--cs-ink)]">
                  {SITE_TEMPLATE.fakeDoor.exhaustedCard.title}
                </p>
                {ipLimitMessage ? (
                  <div
                    className="cs-studio-callout text-xs sm:text-sm font-semibold leading-snug"
                    data-tone="warn"
                    role="alert"
                  >
                    {ipLimitMessage}
                  </div>
                ) : null}
                <p className="text-sm leading-relaxed text-[var(--cs-ink-muted)]">
                  {SITE_TEMPLATE.fakeDoor.exhaustedCard.body}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--cs-border)]/15 pt-3">
                <a
                  href="#libri-gratuiti"
                  className="cs-btn cs-btn-mint cs-btn-compact"
                >
                  {creator.inviteBrowseFreeBooksCta}
                </a>
                {betaInvitesEnabled ? (
                  <button
                    type="button"
                    onClick={() => setInviteModalOpen(true)}
                    className="text-xs font-bold text-[var(--cs-ink-muted)] underline underline-offset-2 hover:text-[var(--cs-ink)] cursor-pointer"
                  >
                    {SITE_TEMPLATE.fakeDoor.inviteDiscreetLink}
                  </button>
                ) : null}
              </div>
            </UiCard>
          ) : !photo && !result ? (
            <div className="space-y-3.5">
              {hasActiveFakeDoorGift ? (
                <div
                  className="cs-studio-callout flex items-start gap-2.5 text-xs sm:text-sm font-bold leading-snug"
                  data-tone="mint"
                  role="status"
                >
                  <UiIcon
                    icon={CheckCircle2}
                    size="sm"
                    className="mt-0.5 shrink-0 text-[var(--cs-ink)]"
                  />
                  <span>{SITE_TEMPLATE.fakeDoor.alreadyUnlockedNotice}</span>
                </div>
              ) : null}

              {errorBanner ? (
                <UiCard
                  tone="danger"
                  padding="compact"
                  className="text-sm font-bold"
                  role="alert"
                >
                  {errorBanner}
                </UiCard>
              ) : null}

              {/* Unified clickable + drag-and-drop inline upload dropzone */}
              <label
                htmlFor="creator-photo-input"
                data-dragging={isDragging ? 'true' : undefined}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (!isValidatingPhoto) setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDropFile}
                className="cs-dropzone"
              >
                <input
                  id="creator-photo-input"
                  name="photo"
                  type="file"
                  accept={ORDER_CONFIG.acceptedMimeTypes.join(',')}
                  disabled={isValidatingPhoto}
                  onChange={(event) => {
                    const selectedFile = event.target.files?.[0];
                    if (selectedFile) {
                      void acceptValidatedFile(selectedFile);
                    }
                    event.target.value = '';
                  }}
                  className="sr-only"
                />
                <span className="cs-dropzone-inner sm:py-7 sm:px-5">
                  <span className="inline-grid h-12 w-12 place-items-center rounded-[12px] border-[3px] border-[var(--cs-border)] bg-[var(--cs-yellow)] shadow-[3px_3px_0_var(--cs-border)]">
                    <UiIcon icon={Camera} size="lg" />
                  </span>
                  <span className="text-base sm:text-lg font-bold text-[var(--cs-ink)]">
                    {creator.emptyCanvasLabel}
                  </span>
                  <span className="text-xs sm:text-sm text-[var(--cs-ink-muted)] max-w-md">
                    {creator.uploadHint}
                  </span>
                  <span className="cs-btn cs-btn-compact mt-1 pointer-events-none">
                    {isValidatingPhoto
                      ? 'Controllo la foto…'
                      : creator.uploadCta}
                  </span>
                </span>
              </label>

              {isFakeDoorVisitor && betaInvitesEnabled ? (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setInviteModalOpen(true)}
                    className="text-xs font-bold text-[var(--cs-ink-muted)] underline underline-offset-2 hover:text-[var(--cs-ink)] cursor-pointer"
                  >
                    {SITE_TEMPLATE.fakeDoor.inviteDiscreetLink}
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            /* Inline 2-column desktop / stacked mobile studio + post-generation feedback */
            <div ref={studioCardRef} className="space-y-4 scroll-mt-24">
              <UiCard padding="relaxed">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(250px,330px)_1fr] md:gap-8 md:items-start">
                {/* Left column: A4 Preview */}
                <div className="space-y-4">
                  <div
                    onDragOver={(event) => {
                      if (!result && !isGenerating && !isValidatingPhoto) {
                        event.preventDefault();
                      }
                    }}
                    onDrop={(event) => {
                      if (result || isGenerating || isValidatingPhoto) return;
                      event.preventDefault();
                      const droppedFile = event.dataTransfer.files?.[0];
                      if (droppedFile) {
                        void acceptValidatedFile(droppedFile);
                      }
                    }}
                    className={`relative mx-auto aspect-[1/1.414] ${
                      result
                        ? 'w-full max-w-[320px] md:max-w-none'
                        : 'cs-sheet-preview-idle'
                    } border-[3px] border-[var(--cs-border)] bg-[var(--cs-surface)] shadow-[5px_5px_0_var(--cs-border)] overflow-hidden ${
                      isGenerating ? 'cs-sheet-loading' : ''
                    }`}
                    role="img"
                    aria-label={creator.sheetAriaLabel}
                  >
                    {result ? (
                      <img
                        src={result.imageDataUrl}
                        alt={
                          mode === 'creativa'
                            ? `Pagina da colorare (${selectedTheme?.name ?? themeId})`
                            : 'Pagina da colorare (Fedele)'
                        }
                        referrerPolicy="no-referrer"
                        className="cs-sheet-media block h-full w-full bg-white object-contain"
                      />
                    ) : photo ? (
                      <img
                        src={photo.previewUrl}
                        alt={`Anteprima della foto ${photo.name}`}
                        className="cs-sheet-media block h-full w-full bg-white object-cover"
                      />
                    ) : null}
                  </div>

                  {!result && !isGenerating && photo ? (
                    <div className="flex flex-wrap gap-2.5">
                      <UiFileButton
                        id="creator-photo-change"
                        variant="secondary"
                        size="compact"
                        className="flex-1"
                        accept={ORDER_CONFIG.acceptedMimeTypes.join(',')}
                        disabled={isValidatingPhoto || isGenerating}
                        onFileSelect={(file) => void acceptValidatedFile(file)}
                      >
                        {isValidatingPhoto
                          ? 'Controllo la foto…'
                          : creator.changePhotoCta}
                      </UiFileButton>
                      <UiButton
                        variant="secondary"
                        size="compact"
                        disabled={isValidatingPhoto || isGenerating}
                        onClick={resetCreator}
                      >
                        {creator.removePhotoCta}
                      </UiButton>
                    </div>
                  ) : null}
                </div>

                {/* Right column: Settings or Result Actions */}
                {result ? (
                  <div className="space-y-3">
                    {result.sceneSummary ? (
                      <p className="text-sm font-medium text-[var(--cs-ink-muted)]">
                        {result.sceneSummary}
                      </p>
                    ) : null}

                    {creator.showPdfLayoutSelector ? (
                      <div>
                        <div className="mb-1.5 text-[0.85rem] font-bold">
                          {creator.pdfLayoutLabel}
                        </div>
                        <div
                          className="grid grid-cols-3 gap-2"
                          role="radiogroup"
                          aria-label={creator.pdfLayoutLabel}
                        >
                          {creator.pdfLayouts.map((layoutOption) => (
                            <UiChip
                              key={layoutOption.id}
                              centered
                              pressed={pdfLayout === layoutOption.id}
                              onClick={() => {
                                setPdfLayout(layoutOption.id);
                                setPdfError(null);
                                setPdfNotice(null);
                              }}
                            >
                              <PdfLayoutGraphic layout={layoutOption.id} />
                              <span className="block text-xs">
                                {layoutOption.label}
                              </span>
                            </UiChip>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {pdfNotice ? (
                      <UiCard
                        tone="mint"
                        padding="compact"
                        className="text-sm font-bold"
                        role="status"
                      >
                        {pdfNotice}
                      </UiCard>
                    ) : null}

                    {pdfError ? (
                      <UiCard
                        tone="danger"
                        padding="compact"
                        className="text-sm font-bold"
                        role="alert"
                      >
                        {pdfError}
                      </UiCard>
                    ) : null}

                    <div className="space-y-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center gap-2">
                          <UiButton
                            variant="mint"
                            size="sm"
                            loading={isExportingPdf}
                            disabled={isSharingPdf}
                            onClick={() => void handleDownloadPdf()}
                          >
                            {!isExportingPdf ? (
                              <UiIcon icon={FileDown} size="sm" />
                            ) : null}
                            <span>
                              {isExportingPdf
                                ? creator.exportingPdfCta
                                : creator.downloadPdfCta}
                            </span>
                          </UiButton>
                          {supportsWebShare ? (
                            <UiButton
                              variant="secondary"
                              size="sm"
                              loading={isSharingPdf}
                              disabled={isExportingPdf}
                              onClick={() => void handleSharePdf()}
                              aria-label="Condividi PDF"
                              title="Condividi PDF"
                              className="shrink-0 px-2.5"
                            >
                              {!isSharingPdf ? (
                                <UiIcon icon={Share2} size="sm" />
                              ) : null}
                            </UiButton>
                          ) : null}
                        </div>

                        <UiButton
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleDownloadPng()}
                        >
                          {creator.downloadPngCta}
                        </UiButton>
                      </div>

                      {canGenerateAnother ? (
                        <div className="flex flex-wrap items-center gap-2">
                          {photo ? (
                            <UiButton
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setResult(null);
                                setResultContext(null);
                                setPdfError(null);
                                setPdfNotice(null);
                                setStatusBanner(null);
                                setErrorBanner(null);
                                setErrorDetails(null);
                              }}
                            >
                              {creator.retrySamePhotoCta}
                            </UiButton>
                          ) : null}
                          <UiButton
                            variant="secondary"
                            size="sm"
                            onClick={resetCreator}
                          >
                            {creator.resetCta}
                          </UiButton>
                        </div>
                      ) : (
                        <UiCard
                          tone="yellow"
                          padding="compact"
                          elevation="flat"
                          className="border-2 rounded-[10px] space-y-2.5"
                        >
                          <p className="text-xs sm:text-sm font-semibold text-[var(--cs-ink)] leading-snug">
                            {isFakeDoorVisitor
                              ? creator.resultNoCreditsFakeDoorHint
                              : creator.resultNoCreditsInviteHint}
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href="#libri-gratuiti"
                              className="cs-btn cs-btn-secondary cs-btn-sm"
                            >
                              {creator.inviteBrowseFreeBooksCta}
                            </a>
                            {activeInvite && betaInvitesEnabled ? (
                              <UiButton
                                variant="secondary"
                                size="sm"
                                onClick={() => setInviteModalOpen(true)}
                              >
                                {creator.inviteLogoutCta}
                              </UiButton>
                            ) : null}
                          </div>
                        </UiCard>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    {isGenerating ? (
                      <div className="flex flex-col gap-4 py-1" aria-busy="true">
                        <div className="space-y-2">
                          <UiBadge tone="yellow">
                            <UiIcon icon={Sparkles} size="xs" />
                            <span>{creator.generatingBadge}</span>
                          </UiBadge>
                          <h3 className="text-lg sm:text-xl font-bold leading-tight text-[var(--cs-ink)]">
                            {creator.generatingTitle}
                          </h3>
                          <p className="text-sm text-[var(--cs-ink-muted)] leading-relaxed">
                            {creator.generatingHint}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <UiBadge tone="mint">
                            {mode === 'creativa'
                              ? `Creativa · ${selectedTheme?.name ?? themeId} · ${ageGroup} anni`
                              : 'Fedele alla foto'}
                          </UiBadge>
                        </div>

                        <div className="space-y-2.5 rounded-[12px] border-2 border-[var(--cs-border)] bg-[var(--cs-bg)]/60 p-3.5">
                          <div
                            aria-hidden="true"
                            className="flex items-center justify-between gap-2 text-xs font-bold text-[var(--cs-ink)]"
                          >
                            <span className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-yellow)] px-2 py-0.5">
                              <UiIcon icon={Camera} size="xs" className="h-3 w-3" />
                              <span>1. Foto</span>
                            </span>
                            <span className="h-0.5 flex-1 bg-[var(--cs-border)]/25" />
                            <span className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-mint)] px-2 py-0.5">
                              <UiIcon icon={Sparkles} size="xs" className="h-3 w-3" />
                              <span>2. Disegno</span>
                            </span>
                            <span className="h-0.5 flex-1 bg-[var(--cs-border)]/25" />
                            <span className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-surface)] px-2 py-0.5">
                              <UiIcon icon={FileDown} size="xs" className="h-3 w-3" />
                              <span>3. PDF</span>
                            </span>
                          </div>
                          <progress
                            className="cs-progress"
                            aria-label={creator.generatingCta}
                          />
                        </div>
                      </div>
                    ) : null}
                    <form
                      hidden={isGenerating}
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (isFakeDoorVisitor && !hasActiveFakeDoorGift) {
                          void handleFakeDoorPayClick(selectedPackageId);
                          return;
                        }
                        void handleGenerate();
                      }}
                      aria-labelledby={headingId}
                      className="flex flex-col gap-5"
                    >
                    {photo?.qualityWarning ? (
                      <div
                        className="cs-studio-callout flex items-start gap-2.5 text-xs sm:text-[0.82rem] font-semibold leading-snug"
                        data-tone="warn"
                        role="note"
                      >
                        <UiIcon
                          icon={AlertTriangle}
                          size="sm"
                          className="mt-0.5 shrink-0 text-[var(--cs-ink)]"
                        />
                        <span>{photo.qualityWarning}</span>
                      </div>
                    ) : null}

                    <fieldset className="min-w-0 border-0 p-0">
                      <legend className="mb-2.5 text-sm font-bold text-[var(--cs-ink)]">
                        {creator.modeLabel}
                      </legend>
                      <div className="grid grid-cols-2 gap-3 sm:gap-3.5 pb-1 pr-1">
                        {creator.modeOptions.map((option) => {
                          const selected = mode === option.id;
                          return (
                            <UiChip
                              key={option.id}
                              pressed={selected}
                              subtitle={option.description}
                              disabled={isGenerating}
                              onClick={() => setMode(option.id)}
                              className="px-3.5 py-3"
                            >
                              <span className="flex items-center justify-between gap-2">
                                <span className="text-[0.95rem] font-bold leading-tight">
                                  {option.label}
                                </span>
                                <span
                                  aria-hidden="true"
                                  className={`inline-grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${
                                    selected
                                      ? 'border-[var(--cs-border)] bg-[var(--cs-ink)] text-[var(--cs-surface)]'
                                      : 'border-[var(--cs-border)]/40 bg-[var(--cs-surface)]'
                                  }`}
                                >
                                  {selected ? (
                                    <UiIcon icon={Check} size="xs" className="h-3 w-3" />
                                  ) : null}
                                </span>
                              </span>
                            </UiChip>
                          );
                        })}
                      </div>
                    </fieldset>

                    {mode === 'creativa' ? (
                      <div className="flex flex-col gap-5">
                        <fieldset className="min-w-0 border-0 p-0">
                          <legend className="mb-2.5 text-sm font-bold text-[var(--cs-ink)]">
                            {creator.themeLabel}
                          </legend>
                          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 pb-1 pr-1">
                            {BOOK_THEMES.map((theme) => {
                              const selected = themeId === theme.id;
                              return (
                                <button
                                  key={theme.id}
                                  type="button"
                                  aria-pressed={selected}
                                  disabled={isGenerating}
                                  onClick={() => setThemeId(theme.id)}
                                  className="cs-chip flex items-center gap-2 p-2"
                                >
                                  <span className="h-10 w-14 shrink-0 overflow-hidden rounded-[6px] border-2 border-[var(--cs-border)] bg-white">
                                    {theme.renderIllustration('h-full w-full')}
                                  </span>
                                  <span className="min-w-0 truncate text-sm font-bold">
                                    {theme.name}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </fieldset>

                        <fieldset className="min-w-0 border-0 p-0">
                          <legend className="mb-2.5 text-sm font-bold text-[var(--cs-ink)]">
                            {creator.ageLabel}
                          </legend>
                          <div className="grid grid-cols-4 gap-2.5 sm:gap-3 pb-1 pr-1">
                            {creator.ageOptions.map((ageOption) => {
                              const bars = AGE_COMPLEXITY_BARS[ageOption.id];
                              return (
                                <UiChip
                                  key={ageOption.id}
                                  centered
                                  pressed={ageGroup === ageOption.id}
                                  disabled={isGenerating}
                                  onClick={() => setAgeGroup(ageOption.id)}
                                >
                                  <span>{ageOption.label}</span>
                                  <span
                                    aria-hidden="true"
                                    className="mt-1 flex items-center justify-center gap-0.5"
                                  >
                                    {[1, 2, 3, 4].map((level) => (
                                      <span
                                        key={level}
                                        className={`h-1.5 w-2.5 rounded-full border border-[var(--cs-border)] ${
                                          level <= bars
                                            ? 'bg-[var(--cs-ink)]'
                                            : 'bg-white/60'
                                        }`}
                                      />
                                    ))}
                                  </span>
                                </UiChip>
                              );
                            })}
                          </div>
                        </fieldset>
                      </div>
                    ) : null}

                    {isAdmin ? (
                      <UiCard
                        tone="sky"
                        padding="compact"
                        elevation="flat"
                        className="border-2 rounded-[12px] p-3.5 space-y-3"
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                          <UiIcon icon={SlidersHorizontal} size="xs" />
                          <span>Controlli Admin</span>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <label className="block space-y-1">
                            <span className="text-xs font-bold">
                              Versione prompt
                            </span>
                            <UiSelect
                              controlSize="sm"
                              value={selectedPromptVersion}
                              onChange={(event) =>
                                setSelectedPromptVersion(event.target.value)
                              }
                            >
                              {promptVersions.map((version) => (
                                <option key={version} value={version}>
                                  {version}
                                  {version === activePromptVersion
                                    ? ' (attiva)'
                                    : ''}
                                </option>
                              ))}
                            </UiSelect>
                          </label>
                          <label className="block space-y-1">
                            <span className="text-xs font-bold">
                              Provider AI
                            </span>
                            <UiSelect
                              controlSize="sm"
                              value={selectedProviderId}
                              onChange={(event) =>
                                setSelectedProviderId(
                                  event.target.value as ProviderId
                                )
                              }
                            >
                              {providers.map((provider) => (
                                <option
                                  key={provider.id}
                                  value={provider.id}
                                  disabled={!provider.configured}
                                >
                                  {provider.label} · {provider.model}
                                  {!provider.configured ? ' (non config.)' : ''}
                                </option>
                              ))}
                            </UiSelect>
                          </label>
                        </div>
                      </UiCard>
                    ) : null}

                    {TURNSTILE_SITE_KEY && !isAdmin ? (
                      <div className="rounded-[10px] border-2 border-[var(--cs-border)] bg-white p-2.5">
                        <TurnstileWidget
                          resetCounter={turnstileResetCounter}
                          onTokenChange={setTurnstileToken}
                        />
                      </div>
                    ) : null}

                    <div className="cs-studio-callout space-y-3" data-tone="sky">
                      <label
                        htmlFor="creator-rights-checkbox"
                        className="flex cursor-pointer items-start gap-2.5 text-[0.92rem] leading-snug text-[var(--cs-ink)]"
                      >
                        <input
                          id="creator-rights-checkbox"
                          name="acceptedRights"
                          type="checkbox"
                          checked={acceptedRights}
                          disabled={isGenerating}
                          aria-describedby="creator-rights-privacy-note"
                          onChange={(event) =>
                            handleRightsToggle(event.target.checked)
                          }
                          className="mt-0.5 h-6 w-6 flex-none cursor-pointer rounded-[4px] accent-[var(--cs-ink)] focus-visible:outline-[3px] focus-visible:outline-[var(--cs-pink-strong)] focus-visible:outline-offset-2"
                        />
                        <span className="font-medium">{creator.rightsLabel}</span>
                      </label>
                      <p
                        id="creator-rights-privacy-note"
                        className="flex items-start gap-2.5 border-t border-[var(--cs-border)]/15 pt-2.5 text-xs leading-relaxed text-[var(--cs-ink-muted)]"
                      >
                        <span className="flex w-6 shrink-0 justify-center pt-0.5">
                          <UiIcon
                            icon={ShieldCheck}
                            size="xs"
                            className="text-[var(--cs-ink)]"
                          />
                        </span>
                        <span>{creator.rightsPrivacyNote}</span>
                      </p>
                    </div>

                    {errorBanner ? (
                      <div ref={errorBannerRef}>
                        <UiCard
                          tone="danger"
                          padding="compact"
                          elevation="flat"
                          className="border-2 rounded-[10px] space-y-2"
                          role="alert"
                        >
                          <p className="text-sm font-bold">{errorBanner}</p>
                          {isAdmin && errorDetails ? (
                            <div className="rounded-[8px] border-2 border-[var(--cs-border)] bg-white p-2.5 text-xs text-[var(--cs-ink)] space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold uppercase tracking-wider text-[11px]">
                                  Dettaglio Admin
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyAdminError()}
                                  className="inline-flex items-center gap-1 rounded-[6px] border-2 border-[var(--cs-border)] bg-[var(--cs-yellow)] px-2 py-0.5 text-[11px] font-bold cursor-pointer"
                                >
                                  {copiedError ? (
                                    <>
                                      <UiIcon
                                        icon={Check}
                                        size="xs"
                                        className="h-3 w-3"
                                      />
                                      <span>Copiato</span>
                                    </>
                                  ) : (
                                    <>
                                      <UiIcon
                                        icon={Copy}
                                        size="xs"
                                        className="h-3 w-3"
                                      />
                                      <span>Copia</span>
                                    </>
                                  )}
                                </button>
                              </div>
                              <div className="font-mono-num space-y-1 break-words text-[11px]">
                                {errorDetails.statusCode !== undefined ? (
                                  <p>
                                    HTTP: {errorDetails.statusCode}{' '}
                                    {errorDetails.statusText ?? ''}{' '}
                                    {errorDetails.contentType
                                      ? `(${errorDetails.contentType})`
                                      : ''}
                                  </p>
                                ) : null}
                                {errorDetails.backendDetails ? (
                                  <>
                                    <p>
                                      Classe:{' '}
                                      {errorDetails.backendDetails.errorName ??
                                        'Error'}{' '}
                                      · Provider:{' '}
                                      {errorDetails.backendDetails.provider ??
                                        'default'}
                                    </p>
                                    {errorDetails.backendDetails.rawMessage ? (
                                      <pre className="whitespace-pre-wrap break-all">
                                        {errorDetails.backendDetails.rawMessage}
                                      </pre>
                                    ) : null}
                                  </>
                                ) : null}
                                {errorDetails.rawBodySnippet ? (
                                  <pre className="whitespace-pre-wrap break-all">
                                    {errorDetails.rawBodySnippet}
                                  </pre>
                                ) : null}
                              </div>
                            </div>
                          ) : null}
                        </UiCard>
                      </div>
                    ) : null}

                    {isFakeDoorVisitor && !hasActiveFakeDoorGift ? (
                      <div className="border-t-2 border-[var(--cs-border)]/15 pt-5">
                        <FakeDoorPackagesPicker
                          selectedPackageId={selectedPackageId}
                          onSelectPackage={(pkgId) => {
                            setSelectedPackageId(pkgId);
                            setFakeDoorIntentError(null);
                          }}
                          onClickPay={(pkgId) => void handleFakeDoorPayClick(pkgId)}
                          canProceed={canFakeDoorProceed}
                          preconditionReason={fakeDoorPreconditionReason}
                          isSubmitting={isRecordingFakeDoorIntent}
                          errorMessage={fakeDoorIntentError}
                        />
                      </div>
                    ) : (
                      <div
                        ref={generateActionsRef}
                        className="flex flex-col gap-3 border-t-2 border-[var(--cs-border)]/15 pt-5 scroll-mt-24"
                      >
                        {hasActiveFakeDoorGift ? (
                          <div
                            className="cs-studio-callout flex items-start gap-2.5 text-xs sm:text-sm font-bold leading-snug"
                            data-tone="mint"
                            role="status"
                          >
                            <UiIcon
                              icon={CheckCircle2}
                              size="sm"
                              className="mt-0.5 shrink-0 text-[var(--cs-ink)]"
                            />
                            <span>{SITE_TEMPLATE.fakeDoor.alreadyUnlockedNotice}</span>
                          </div>
                        ) : null}
                        <UiButton
                          type="submit"
                          loading={isGenerating}
                          disabled={!canGenerateNow}
                          className="min-h-[54px] text-[1.06rem]"
                        >
                          {!isGenerating ? <UiIcon icon={Wand2} size="sm" /> : null}
                          <span>
                            {isGenerating ? creator.generatingCta : creator.generateCta}
                          </span>
                        </UiButton>
                        {!canGenerateNow &&
                        !isGenerating &&
                        generatePreconditionReason ? (
                          <p className="text-xs font-medium text-[var(--cs-ink-muted)] text-center">
                            {generatePreconditionReason}
                          </p>
                        ) : null}
                      </div>
                    )}
                    </form>
                  </>
                )}
              </div>
            </UiCard>

            {result ? (
              <UiCard padding="relaxed" className="space-y-4">
                <div className="space-y-1">
                  <UiBadge tone="yellow">{feedback.postGenBadge}</UiBadge>
                  <h3
                    id={feedbackHeadingId}
                    className="text-lg sm:text-xl font-bold leading-tight text-[var(--cs-ink)]"
                  >
                    {feedback.postGenTitle}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--cs-ink-muted)]">
                    {feedback.postGenSubtitle}
                  </p>
                </div>

                <FeedbackForm
                  key={feedbackGenerationKey}
                  variant="post_generation"
                  generationContext={resultContext}
                  headingId={feedbackHeadingId}
                />
              </UiCard>
            ) : null}
          </div>
          )}
        </div>
      </div>

      <FakeDoorBetaModal
        open={fakeDoorModalOpen}
        onConfirmGenerate={() => {
          commitPendingFakeDoorSession();
          setFakeDoorModalOpen(false);
          void handleGenerate();
        }}
        onRequestClose={() => {
          commitPendingFakeDoorSession();
          setFakeDoorModalOpen(false);
          window.requestAnimationFrame(() =>
            scrollElementIntoView(generateActionsRef.current, { block: 'center' })
          );
        }}
      />

      <ModalDialog
        open={inviteModalOpen && betaInvitesEnabled}
        title={SITE_TEMPLATE.fakeDoor.inviteModalTitle}
        titleAs="h1"
        closeLabel="Chiudi finestra codice invito"
        onRequestClose={() => setInviteModalOpen(false)}
      >
        {inviteModalOpen && betaInvitesEnabled ? (
          <div className="px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-1 space-y-3">
            <p className="text-xs text-[var(--cs-ink-muted)]">
              {creator.inviteGateHint}
            </p>
            <form
              onSubmit={(event) => void handleRedeemInvite(event)}
              className="space-y-2.5"
            >
              <label
                htmlFor="modal-invite-code"
                className="block space-y-1 text-left"
              >
                <span className="text-xs font-bold uppercase tracking-wide">
                  {creator.inviteInputLabel}
                </span>
                <UiInput
                  id="modal-invite-code"
                  name="inviteCode"
                  type="text"
                  controlSize="lg"
                  mono
                  invalid={Boolean(inviteError)}
                  required
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  enterKeyHint="done"
                  placeholder={creator.inviteInputPlaceholder}
                  value={inviteCodeInput}
                  disabled={isRedeemingInvite}
                  onChange={(event) => {
                    if (inviteError) {
                      setInviteError(null);
                    }
                    setInviteCodeInput(event.target.value.toUpperCase());
                  }}
                  className="uppercase"
                />
              </label>

              {inviteError ? (
                <UiCard
                  tone="danger"
                  padding="compact"
                  className="text-sm font-bold"
                  role="alert"
                >
                  {inviteError}
                </UiCard>
              ) : null}

              <UiButton type="submit" loading={isRedeemingInvite}>
                {isRedeemingInvite
                  ? creator.inviteUnlockingCta
                  : creator.inviteUnlockCta}
              </UiButton>
            </form>
          </div>
        ) : null}
      </ModalDialog>
    </section>
  );
}
