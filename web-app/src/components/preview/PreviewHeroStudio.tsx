import {
  useEffect,
  useId,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  FileDown,
  Lock,
  RefreshCw,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  Upload,
  ZoomIn,
} from 'lucide-react';
import {
  buildGenerateColoringRequest,
  getGenerationLogThemeId,
} from '../../config/generationPayload';
import { ORDER_CONFIG } from '../../config/orderConfig';
import type { ExampleTrioSlot } from '../../config/siteTemplate';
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
  validateSinglePhotoFile,
  type ValidatedPhoto,
} from '../../modules/media-validation';
import { TURNSTILE_SITE_KEY, TurnstileWidget } from '../TurnstileWidget';
import { ModalDialog, UiCard, UiFileButton } from '../ui';
import { PreviewShowcase } from './PreviewShowcase';
import { PREVIEW_COPY } from './previewCopy';

const RIGHTS_STORAGE_KEY = 'cs_rights_ack';

export interface PreviewHeroStudioProps {
  accessSession: AccessSessionResponse | null;
  examplesItems: readonly ExampleTrioSlot[];
  onAccessSessionChange?: (session: AccessSessionResponse) => void;
  onInviteQuotaUpdate?: (quota: BetaInviteQuota) => void;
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

async function downloadColoringResultAsPng(result: ColoringGenerationResponse) {
  if (result.outputFormat === 'raster') {
    const link = document.createElement('a');
    link.href = result.imageDataUrl;
    link.download = 'colorastoria-pagina.png';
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
    link.download = 'colorastoria-pagina.png';
    link.click();
  }
}

function PdfLayoutGraphic({ layout }: { layout: PrintPdfLayout }) {
  return (
    <svg
      width="22"
      height="28"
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
          fill="var(--cs-p-mint)"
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
            fill="var(--cs-p-mint)"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <rect
            x="13.5"
            y="6"
            width="6"
            height="18"
            rx="0.8"
            fill="var(--cs-p-mint)"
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
            fill="var(--cs-p-mint)"
            stroke="currentColor"
            strokeWidth="1.3"
          />
          <rect
            x="13.5"
            y="5.5"
            width="6"
            height="8"
            rx="0.8"
            fill="var(--cs-p-mint)"
            stroke="currentColor"
            strokeWidth="1.3"
          />
          <rect
            x="4.5"
            y="16.5"
            width="6"
            height="8"
            rx="0.8"
            fill="var(--cs-p-mint)"
            stroke="currentColor"
            strokeWidth="1.3"
          />
          <rect
            x="13.5"
            y="16.5"
            width="6"
            height="8"
            rx="0.8"
            fill="var(--cs-p-mint)"
            stroke="currentColor"
            strokeWidth="1.3"
          />
        </>
      )}
    </svg>
  );
}

/**
 * Section 1 of the redesigned /preview UX:
 * - Idle: Hero headline + 3-step micro-ribbon + immediate upload dropzone (or invite gate) + interactive showcase
 * - Photo selected: Focused 2-column customization studio
 * - Result ready: Celebratory A4 print & compare card
 */
export function PreviewHeroStudio({
  accessSession,
  examplesItems,
  onAccessSessionChange,
  onInviteQuotaUpdate,
  onTelemetryGenerated,
}: PreviewHeroStudioProps) {
  const headingId = useId();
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
    PREVIEW_COPY.studio.defaultAgeGroup
  );
  const [acceptedRights, setAcceptedRights] = useState<boolean>(() =>
    readPersistedRightsAck()
  );

  const [isValidatingPhoto, setIsValidatingPhoto] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [result, setResult] = useState<ColoringGenerationResponse | null>(null);
  const [compareView, setCompareView] = useState<'drawing' | 'photo'>(
    'drawing'
  );
  const [zoomResultOpen, setZoomResultOpen] = useState(false);

  const [pdfLayout, setPdfLayout] = useState<PrintPdfLayout>('1-up');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isSharingPdf, setIsSharingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<AdminDebugInfo | null>(null);
  const [copiedError, setCopiedError] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [selectedPromptVersion, setSelectedPromptVersion] = useState('');
  const [selectedProviderId, setSelectedProviderId] = useState<ProviderId | ''>(
    ''
  );
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetCounter, setTurnstileResetCounter] = useState(0);

  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [isRedeemingInvite, setIsRedeemingInvite] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const photoRef = useRef<ValidatedPhoto | null>(null);
  photoRef.current = photo;
  const runCounterRef = useRef(0);
  const statusTimerRef = useRef<number | null>(null);
  const cachedPdfRef = useRef<{ key: string; blob: Blob } | null>(null);

  const supportsWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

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

  const resetCreator = () => {
    runCounterRef.current += 1;
    if (photoRef.current) {
      URL.revokeObjectURL(photoRef.current.previewUrl);
    }
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
    cachedPdfRef.current = null;
    setPhoto(null);
    setIsDragging(false);
    setMode('fedele');
    setThemeId('pirati');
    setAgeGroup(PREVIEW_COPY.studio.defaultAgeGroup);
    setIsValidatingPhoto(false);
    setIsGenerating(false);
    setResult(null);
    setCompareView('drawing');
    setZoomResultOpen(false);
    setPdfLayout('1-up');
    setIsExportingPdf(false);
    setIsSharingPdf(false);
    setPdfError(null);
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
        setPhoto(accepted);
        setResult(null);
        setCompareView('drawing');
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

  const handleDropFile = (event: DragEvent<HTMLElement>) => {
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
    setErrorBanner(null);
    setErrorDetails(null);
    setCopiedError(false);
    setPdfError(null);
    setStatusBanner(null);
    setIsGenerating(true);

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
      setCompareView('drawing');
      onTelemetryGenerated?.(generated.adminTelemetry ?? null);
      if (generated.inviteQuota) {
        onInviteQuotaUpdate?.(generated.inviteQuota);
      }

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
    } finally {
      if (runCounterRef.current === currentRun) {
        setIsGenerating(false);
      }
      if (TURNSTILE_SITE_KEY) {
        setTurnstileResetCounter((counter) => counter + 1);
      }
    }
  };

  const ensurePdfBlob = async (): Promise<Blob> => {
    if (!result) {
      throw new Error('Risultato non disponibile.');
    }
    const cacheKey = `${result.imageDataUrl}|${pdfLayout}`;
    if (cachedPdfRef.current?.key === cacheKey) {
      return cachedPdfRef.current.blob;
    }
    const freshToken = isAdmin && user ? await refreshIdToken() : idToken;
    const pdfBlob = await exportPrintPdfApi(
      {
        imageDataUrl: result.imageDataUrl,
        layout: pdfLayout,
      },
      freshToken
    );
    cachedPdfRef.current = { key: cacheKey, blob: pdfBlob };
    return pdfBlob;
  };

  const triggerPdfBlobDownload = (pdfBlob: Blob) => {
    const blobUrl = URL.createObjectURL(pdfBlob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `colorastoria-stampa-${pdfLayout}.pdf`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  };

  const handleDownloadPdf = async () => {
    if (!result || isExportingPdf || isSharingPdf) return;
    setIsExportingPdf(true);
    setPdfError(null);
    setStatusBanner(null);

    try {
      const pdfBlob = await ensurePdfBlob();
      triggerPdfBlobDownload(pdfBlob);
      showStatusNotice('PDF pronto per la stampa!');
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
    setIsSharingPdf(true);
    setPdfError(null);
    setStatusBanner(null);

    try {
      const pdfBlob = await ensurePdfBlob();
      const file = new File([pdfBlob], `colorastoria-stampa-${pdfLayout}.pdf`, {
        type: 'application/pdf',
      });
      if (
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: PREVIEW_COPY.brandName,
        });
      } else {
        triggerPdfBlobDownload(pdfBlob);
        showStatusNotice('PDF pronto per la stampa!');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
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
    setStatusBanner(null);
    try {
      await downloadColoringResultAsPng(result);
      showStatusNotice('Immagine PNG scaricata!');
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
    onAccessSessionChange?.({
      inviteRequired: accessSession?.inviteRequired ?? true,
      hasAccess: false,
      accessSource: 'none',
      invite: null,
    });
  };

  const selectedTheme = BOOK_THEMES.find((item) => item.id === themeId);
  const isInviteGated = Boolean(
    accessSession?.inviteRequired &&
      !isAdmin &&
      !accessSession.hasAccess &&
      !result
  );
  const activeInvite =
    accessSession?.accessSource === 'invite' ? accessSession.invite : null;
  const isStudioOpen = Boolean(photo || result);

  const displayedResultSrc =
    compareView === 'photo' && photo ? photo.previewUrl : result?.imageDataUrl;
  const displayedResultAlt =
    compareView === 'photo' && photo
      ? `Foto originale: ${photo.name}`
      : mode === 'creativa'
        ? `Pagina da colorare (${selectedTheme?.name ?? themeId})`
        : 'Pagina da colorare fedele alla foto';

  return (
    <section
      id="crea"
      aria-labelledby={headingId}
      className="py-6 sm:py-10 lg:py-12"
    >
      <div className="cs-p-wrap space-y-5">
        {!isStudioOpen ? (
          /* STATE A: Unified Hero + Direct Upload / Invite Gate + Interactive Showcase */
          <div className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)] lg:items-center lg:gap-10">
            <div className="min-w-0 space-y-4">
              <div className="space-y-2.5">
                <h1
                  id={headingId}
                  className="text-[clamp(2rem,7vw,3.35rem)] font-bold leading-[1.04] tracking-[-0.03em]"
                >
                  {PREVIEW_COPY.hero.titleStart}
                  <span className="cs-p-mark">
                    {PREVIEW_COPY.hero.titleHighlight}
                  </span>
                </h1>
                <p className="max-w-[44ch] text-base sm:text-[1.08rem] text-[var(--cs-p-muted)] leading-relaxed">
                  {PREVIEW_COPY.hero.subtitle}
                </p>
              </div>

              {/* Compact inline 3-step micro-ribbon */}
              <ol
                aria-label="Come funziona in 3 passaggi"
                className="flex flex-wrap items-center gap-2 text-xs font-bold"
              >
                {PREVIEW_COPY.hero.steps.map((step) => (
                  <li
                    key={step.number}
                    className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-surface)] px-2.5 py-1 shadow-[2px_2px_0_var(--cs-p-border)]"
                  >
                    <span className="inline-grid h-5 w-5 place-items-center rounded-full border border-[var(--cs-p-border)] bg-[var(--cs-p-yellow)] text-[11px] font-mono-num">
                      {step.number}
                    </span>
                    <span>{step.label}</span>
                  </li>
                ))}
              </ol>

              <div aria-live="polite" className="space-y-3">
                {statusBanner ? (
                  <UiCard
                    tone="mint"
                    className="!p-3 text-xs font-bold"
                    role="status"
                  >
                    {statusBanner}
                  </UiCard>
                ) : null}

                {errorBanner ? (
                  <UiCard
                    tone="danger"
                    className="!p-3 text-sm font-bold"
                    role="alert"
                  >
                    {errorBanner}
                  </UiCard>
                ) : null}

                {isInviteGated ? (
                  <div className="rounded-[16px] border-[2.5px] border-[var(--cs-p-border)] bg-[var(--cs-p-surface)] p-4 shadow-[5px_5px_0_var(--cs-p-border)] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-[7px] border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-yellow)] px-2 py-0.5 text-xs font-bold">
                        <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{PREVIEW_COPY.invite.badge}</span>
                      </span>
                    </div>

                    {accessSession?.invite &&
                    accessSession.invite.remainingGenerations === 0 ? (
                      <p className="rounded-[10px] border-2 border-[var(--cs-p-border)] bg-[#fff1b8] p-2.5 text-xs font-bold">
                        {PREVIEW_COPY.invite.exhaustedPrefix} «
                        {accessSession.invite.label}» (
                        {accessSession.invite.usedGenerations}/
                        {accessSession.invite.maxGenerations}).{' '}
                        {PREVIEW_COPY.invite.exhaustedHint}
                      </p>
                    ) : (
                      <p className="text-sm font-bold text-[var(--cs-p-ink)]">
                        {PREVIEW_COPY.invite.title}
                      </p>
                    )}

                    <form
                      onSubmit={(event) => void handleRedeemInvite(event)}
                      className="flex flex-col gap-2 sm:flex-row sm:items-end"
                    >
                      <label
                        htmlFor="preview-invite-code"
                        className="flex-1 block space-y-1"
                      >
                        <span className="sr-only">
                          {PREVIEW_COPY.invite.inputLabel}
                        </span>
                        <input
                          id="preview-invite-code"
                          name="inviteCode"
                          type="text"
                          required
                          aria-invalid={inviteError ? 'true' : undefined}
                          aria-describedby={
                            inviteError ? 'preview-invite-error' : undefined
                          }
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="characters"
                          spellCheck={false}
                          enterKeyHint="done"
                          placeholder={PREVIEW_COPY.invite.inputPlaceholder}
                          value={inviteCodeInput}
                          disabled={isRedeemingInvite}
                          onChange={(event) => {
                            if (inviteError) setInviteError(null);
                            setInviteCodeInput(
                              event.target.value.toUpperCase()
                            );
                          }}
                          className="w-full min-h-[48px] rounded-[11px] border-[2.5px] border-[var(--cs-p-border)] bg-white px-3 py-2 text-base font-mono-num font-bold uppercase"
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={isRedeemingInvite}
                        className="cs-p-btn-primary sm:w-auto sm:min-w-[136px] shrink-0"
                      >
                        {isRedeemingInvite
                          ? PREVIEW_COPY.invite.unlockingCta
                          : PREVIEW_COPY.invite.unlockCta}
                      </button>
                    </form>

                    {inviteError ? (
                      <p
                        id="preview-invite-error"
                        role="alert"
                        className="rounded-[9px] border-2 border-[var(--cs-p-border)] bg-[#ffe4e8] px-3 py-2 text-xs font-bold text-[#8f1d2c]"
                      >
                        {inviteError}
                      </p>
                    ) : null}

                    <div className="pt-0.5">
                      <a
                        href="#libri-gratuiti"
                        className="inline-flex items-center gap-1.5 rounded-[10px] border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-mint)] px-3 py-2 text-xs font-bold text-[var(--cs-p-ink)] hover:bg-[var(--cs-p-yellow)] transition-colors"
                      >
                        <span>{PREVIEW_COPY.invite.freeBooksShortcut}</span>
                      </a>
                    </div>
                  </div>
                ) : (
                  <label
                    htmlFor="preview-photo-input"
                    data-dragging={isDragging ? 'true' : undefined}
                    onDragOver={(event) => {
                      event.preventDefault();
                      if (!isValidatingPhoto) setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDropFile}
                    className="cs-p-dropzone"
                  >
                    <input
                      id="preview-photo-input"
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
                    <span className="cs-p-dropzone-inner">
                      <span className="inline-flex items-center gap-2 rounded-full border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-yellow)] px-3 py-1 text-xs font-bold">
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{PREVIEW_COPY.dropzone.title}</span>
                      </span>

                      <span className="cs-p-btn-primary max-w-[300px] pointer-events-none">
                        <Camera className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {isValidatingPhoto
                            ? PREVIEW_COPY.dropzone.checkingCta
                            : PREVIEW_COPY.dropzone.cta}
                        </span>
                      </span>

                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--cs-p-muted)]">
                        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{PREVIEW_COPY.dropzone.trustHint}</span>
                      </span>
                    </span>
                  </label>
                )}
              </div>
            </div>

            <PreviewShowcase items={examplesItems} />
          </div>
        ) : result ? (
          /* STATE C: Celebratory Print & Compare Card */
          <div className="rounded-[20px] border-[2.5px] border-[var(--cs-p-border)] bg-[var(--cs-p-surface)] p-4 sm:p-6 shadow-[6px_6px_0_var(--cs-p-border)] space-y-5">
            {statusBanner ? (
              <UiCard
                tone="mint"
                className="!p-2.5 text-xs font-bold"
                role="status"
              >
                {statusBanner}
              </UiCard>
            ) : null}

            <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(260px,360px)_1fr] md:gap-8 md:items-start">
              {/* Left Column: Zoomable Sheet + Before/After Toggle */}
              <div className="space-y-3">
                <div className="cs-p-sheet-stack mx-auto max-w-[340px] md:max-w-none">
                  <button
                    type="button"
                    onClick={() => setZoomResultOpen(true)}
                    aria-label="Ingrandisci la tua pagina da colorare"
                    className="cs-p-sheet-btn"
                  >
                    <img
                      src={displayedResultSrc}
                      alt={displayedResultAlt}
                      referrerPolicy="no-referrer"
                      className="block w-full aspect-[1/1.414] rounded-[8px] bg-white object-contain"
                    />
                    <span
                      aria-hidden="true"
                      className="cs-p-zoom-pill absolute right-3.5 bottom-3.5 inline-flex items-center gap-1 rounded-[8px] border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-bg)] px-2 py-1 text-[11px] font-bold text-[var(--cs-p-ink)] shadow-[2px_2px_0_var(--cs-p-border)]"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                      <span>Ingrandisci</span>
                    </span>
                  </button>
                </div>

                {photo ? (
                  <div className="flex justify-center">
                    <div
                      role="group"
                      aria-label="Confronta disegno e foto originale"
                      className="cs-p-segmented"
                    >
                      <button
                        type="button"
                        aria-pressed={compareView === 'drawing'}
                        onClick={() => setCompareView('drawing')}
                        className="cs-p-segmented-btn"
                      >
                        {PREVIEW_COPY.result.viewDrawingLabel}
                      </button>
                      <button
                        type="button"
                        aria-pressed={compareView === 'photo'}
                        onClick={() => setCompareView('photo')}
                        className="cs-p-segmented-btn"
                      >
                        {PREVIEW_COPY.result.viewPhotoLabel}
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Right Column: Clear Print Hierarchy */}
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded-[7px] border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-mint)] px-2.5 py-0.5 text-xs font-bold">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{PREVIEW_COPY.result.readyBadge}</span>
                  </span>
                  <h1
                    id={headingId}
                    className="text-2xl sm:text-3xl font-bold leading-tight tracking-[-0.02em]"
                  >
                    {PREVIEW_COPY.result.title}
                  </h1>
                  {result.sceneSummary ? (
                    <p className="text-sm text-[var(--cs-p-muted)]">
                      {result.sceneSummary}
                    </p>
                  ) : null}
                </div>

                <fieldset className="border-0 p-0 m-0 space-y-1.5">
                  <legend className="text-xs font-bold uppercase tracking-wider text-[var(--cs-p-muted)]">
                    {PREVIEW_COPY.result.pdfLayoutLabel}
                  </legend>
                  <div className="grid grid-cols-3 gap-2">
                    {PREVIEW_COPY.result.pdfLayouts.map((layoutOption) => (
                      <button
                        key={layoutOption.id}
                        type="button"
                        aria-pressed={pdfLayout === layoutOption.id}
                        onClick={() => {
                          setPdfLayout(layoutOption.id);
                          setPdfError(null);
                        }}
                        className="cs-p-chip text-center !px-2"
                      >
                        <PdfLayoutGraphic layout={layoutOption.id} />
                        <span className="block text-xs">{layoutOption.label}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>

                {pdfError ? (
                  <UiCard
                    tone="danger"
                    className="!p-3 text-sm font-bold"
                    role="alert"
                  >
                    {pdfError}
                  </UiCard>
                ) : null}

                {/* Single dominant primary action */}
                <button
                  type="button"
                  disabled={isExportingPdf || isSharingPdf}
                  onClick={() => void handleDownloadPdf()}
                  className="cs-p-btn-primary cs-p-btn-mint-shadow"
                >
                  <FileDown className="h-5 w-5" aria-hidden="true" />
                  <span>
                    {isExportingPdf
                      ? PREVIEW_COPY.result.exportingPdfCta
                      : PREVIEW_COPY.result.downloadPdfCta}
                  </span>
                </button>

                {/* Grouped secondary row */}
                <div
                  className={`grid gap-2 ${
                    supportsWebShare ? 'grid-cols-2' : 'grid-cols-1'
                  }`}
                >
                  {supportsWebShare ? (
                    <button
                      type="button"
                      disabled={isExportingPdf || isSharingPdf}
                      onClick={() => void handleSharePdf()}
                      className="cs-p-btn-ghost w-full"
                    >
                      <Share2 className="h-4 w-4" aria-hidden="true" />
                      <span>{PREVIEW_COPY.result.shareCta}</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void handleDownloadPng()}
                    className="cs-p-btn-ghost w-full"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>{PREVIEW_COPY.result.downloadPngCta}</span>
                  </button>
                </div>

                {/* Clean subtle next-step actions */}
                <div className="flex flex-wrap items-center gap-3 border-t-2 border-[var(--cs-p-border)]/15 pt-3 text-sm font-bold">
                  {photo ? (
                    <button
                      type="button"
                      onClick={() => {
                        setResult(null);
                        setCompareView('drawing');
                        setPdfError(null);
                        setStatusBanner(null);
                        setErrorBanner(null);
                        setErrorDetails(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[8px] px-2 py-1 text-[var(--cs-p-ink)] hover:bg-[var(--cs-p-bg)] cursor-pointer"
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      <span>{PREVIEW_COPY.result.retrySamePhotoCta}</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={resetCreator}
                    className="inline-flex items-center gap-1.5 rounded-[8px] px-2 py-1 text-[var(--cs-p-muted)] hover:bg-[var(--cs-p-bg)] hover:text-[var(--cs-p-ink)] cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>{PREVIEW_COPY.result.resetCta}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* STATE B: Focused 2-Column Studio Card */
          <div className="rounded-[20px] border-[2.5px] border-[var(--cs-p-border)] bg-[var(--cs-p-surface)] p-4 sm:p-6 shadow-[6px_6px_0_var(--cs-p-border)] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--cs-p-border)]/15 pb-3">
              <div className="space-y-1">
                <h1
                  id={headingId}
                  className="text-xl sm:text-2xl font-bold leading-tight tracking-[-0.02em]"
                >
                  {PREVIEW_COPY.studio.title}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeInvite ? (
                  <button
                    type="button"
                    onClick={() => void handleLogoutInvite()}
                    className="text-xs font-bold text-[var(--cs-p-muted)] underline underline-offset-2 hover:text-[var(--cs-p-ink)] cursor-pointer"
                  >
                    {PREVIEW_COPY.invite.logoutCta}
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={isValidatingPhoto || isGenerating}
                  onClick={resetCreator}
                  className="cs-p-btn-ghost !min-h-[38px] !px-3 text-xs"
                >
                  {PREVIEW_COPY.studio.removePhotoCta}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(240px,320px)_1fr] md:gap-8 md:items-start">
              {/* Left Column: Photo Sheet Preview + Progress */}
              <div className="space-y-3">
                <div
                  onDragOver={(event) => {
                    if (!isGenerating && !isValidatingPhoto) {
                      event.preventDefault();
                    }
                  }}
                  onDrop={handleDropFile}
                  className={`mx-auto aspect-[1/1.414] h-[30dvh] min-h-[210px] max-h-[320px] md:h-auto md:max-h-none md:w-full rounded-[14px] border-[2.5px] border-[var(--cs-p-border)] bg-white shadow-[4px_4px_0_var(--cs-p-border)] overflow-hidden ${
                    isGenerating ? 'cs-sheet-loading' : ''
                  }`}
                  role="img"
                  aria-label="Anteprima della foto caricata"
                >
                  {photo ? (
                    <img
                      src={photo.previewUrl}
                      alt={`Anteprima della foto ${photo.name}`}
                      className="cs-sheet-media block h-full w-full bg-white object-cover"
                    />
                  ) : null}
                </div>

                {isGenerating ? (
                  <div className="space-y-2 rounded-[12px] border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-bg)] p-3">
                    <div
                      aria-hidden="true"
                      className="flex items-center justify-between gap-2 text-xs font-bold"
                    >
                      <span className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--cs-p-border)] bg-[var(--cs-p-yellow)] px-1.5 py-0.5">
                        <Camera className="h-3 w-3" />
                        <span>1</span>
                      </span>
                      <span className="h-0.5 flex-1 bg-[var(--cs-p-border)]/25" />
                      <span className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--cs-p-border)] bg-[var(--cs-p-mint)] px-1.5 py-0.5">
                        <Sparkles className="h-3 w-3" />
                        <span>2</span>
                      </span>
                      <span className="h-0.5 flex-1 bg-[var(--cs-p-border)]/25" />
                      <span className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--cs-p-border)] bg-white px-1.5 py-0.5">
                        <FileDown className="h-3 w-3" />
                        <span>3</span>
                      </span>
                    </div>
                    <progress
                      className="cs-progress"
                      aria-label={PREVIEW_COPY.studio.generatingCta}
                    />
                    <p className="text-center text-xs font-bold text-[var(--cs-p-muted)]">
                      {PREVIEW_COPY.studio.generatingCta}
                    </p>
                  </div>
                ) : (
                  <UiFileButton
                    id="preview-photo-change"
                    variant="secondary"
                    size="compact"
                    className="w-full"
                    accept={ORDER_CONFIG.acceptedMimeTypes.join(',')}
                    disabled={isValidatingPhoto || isGenerating}
                    onFileSelect={(file) => void acceptValidatedFile(file)}
                  >
                    {isValidatingPhoto
                      ? PREVIEW_COPY.dropzone.checkingCta
                      : PREVIEW_COPY.studio.changePhotoCta}
                  </UiFileButton>
                )}
              </div>

              {/* Right Column: Clean 2-Step Customization Form */}
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void handleGenerate();
                }}
                aria-labelledby={headingId}
                className="space-y-4"
              >
                {photo?.qualityWarning ? (
                  <UiCard tone="yellow" className="!p-3 text-xs font-bold">
                    {photo.qualityWarning}
                  </UiCard>
                ) : null}

                {/* Step 1: Mode */}
                <fieldset className="border-0 p-0 m-0 space-y-1.5">
                  <legend className="text-sm font-bold">
                    {PREVIEW_COPY.studio.modeLabel}
                  </legend>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {PREVIEW_COPY.studio.modes.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={mode === option.id}
                        disabled={isGenerating}
                        onClick={() => setMode(option.id)}
                        className="cs-p-chip"
                      >
                        <span className="flex items-center gap-1.5 text-sm font-bold">
                          {option.id === 'creativa' ? (
                            <Sparkles
                              className="h-4 w-4 shrink-0"
                              aria-hidden="true"
                            />
                          ) : null}
                          <span>{option.label}</span>
                        </span>
                        <small className="mt-0.5 block text-xs font-normal text-[var(--cs-p-muted)]">
                          {option.description}
                        </small>
                      </button>
                    ))}
                  </div>
                </fieldset>

                {/* Step 2: Smooth expanding Creative drawer */}
                <div
                  className="cs-p-creative-drawer"
                  data-open={mode === 'creativa' ? 'true' : 'false'}
                  aria-hidden={mode !== 'creativa' ? true : undefined}
                  inert={mode !== 'creativa' ? true : undefined}
                >
                  <div className="space-y-4 pt-1 pb-0.5">
                    <fieldset className="border-0 p-0 m-0 space-y-1.5">
                      <legend className="text-sm font-bold">
                        {PREVIEW_COPY.studio.themeLabel}
                      </legend>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {BOOK_THEMES.map((theme) => (
                          <button
                            key={theme.id}
                            type="button"
                            aria-pressed={themeId === theme.id}
                            disabled={isGenerating}
                            onClick={() => setThemeId(theme.id)}
                            className="cs-p-chip flex items-center gap-2 !p-2"
                          >
                            <span className="h-9 w-12 shrink-0 overflow-hidden rounded-[6px] border-2 border-[var(--cs-p-border)] bg-white">
                              {theme.renderIllustration('h-full w-full')}
                            </span>
                            <span className="min-w-0 truncate text-sm font-bold">
                              {theme.name}
                            </span>
                          </button>
                        ))}
                      </div>
                    </fieldset>

                    <fieldset className="border-0 p-0 m-0 space-y-1.5">
                      <legend className="text-sm font-bold">
                        {PREVIEW_COPY.studio.ageLabel}
                      </legend>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {PREVIEW_COPY.studio.ages.map((ageOption) => (
                          <button
                            key={ageOption.id}
                            type="button"
                            aria-pressed={ageGroup === ageOption.id}
                            disabled={isGenerating}
                            onClick={() => setAgeGroup(ageOption.id)}
                            className="cs-p-chip text-center !px-2"
                          >
                            <span className="block text-sm font-bold">
                              {ageOption.yearsLabel}
                            </span>
                            <span className="block text-[11px] font-medium text-[var(--cs-p-muted)]">
                              {ageOption.detailLabel}
                            </span>
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  </div>
                </div>

                {/* Collapsed Admin controls via native <details> */}
                {isAdmin ? (
                  <details className="rounded-[12px] border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-sky)] px-3 py-2">
                    <summary className="flex cursor-pointer list-none items-center gap-2 py-1 text-xs font-bold uppercase tracking-wider">
                      <SlidersHorizontal
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{PREVIEW_COPY.studio.adminDisclosureLabel}</span>
                    </summary>
                    <div className="grid grid-cols-1 gap-2.5 pt-2.5 pb-1 sm:grid-cols-2">
                      <label className="block space-y-1">
                        <span className="text-xs font-bold">
                          Versione prompt
                        </span>
                        <select
                          value={selectedPromptVersion}
                          onChange={(event) =>
                            setSelectedPromptVersion(event.target.value)
                          }
                          className="w-full rounded-[8px] border-2 border-[var(--cs-p-border)] bg-white px-2.5 py-2 text-xs font-bold"
                        >
                          {promptVersions.map((version) => (
                            <option key={version} value={version}>
                              {version}
                              {version === activePromptVersion
                                ? ' (attiva)'
                                : ''}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-bold">Provider AI</span>
                        <select
                          value={selectedProviderId}
                          onChange={(event) =>
                            setSelectedProviderId(
                              event.target.value as ProviderId
                            )
                          }
                          className="w-full rounded-[8px] border-2 border-[var(--cs-p-border)] bg-white px-2.5 py-2 text-xs font-bold"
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
                        </select>
                      </label>
                    </div>
                  </details>
                ) : null}

                {TURNSTILE_SITE_KEY && !isAdmin ? (
                  <div className="rounded-[11px] border-2 border-[var(--cs-p-border)] bg-white p-2.5">
                    <TurnstileWidget
                      resetCounter={turnstileResetCounter}
                      onTokenChange={setTurnstileToken}
                    />
                  </div>
                ) : null}

                <label
                  htmlFor="preview-rights-checkbox"
                  className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[11px] border-2 border-[var(--cs-p-border)]/25 bg-[var(--cs-p-bg)] px-3 py-2 text-sm font-medium"
                >
                  <input
                    id="preview-rights-checkbox"
                    name="acceptedRights"
                    type="checkbox"
                    checked={acceptedRights}
                    disabled={isGenerating}
                    onChange={(event) =>
                      handleRightsToggle(event.target.checked)
                    }
                    className="m-0 h-5 w-5 flex-none accent-[var(--cs-p-ink)]"
                  />
                  <span>{PREVIEW_COPY.studio.rightsLabel}</span>
                </label>

                {errorBanner ? (
                  <UiCard
                    tone="danger"
                    className="!p-3 space-y-2"
                    role="alert"
                  >
                    <p className="text-sm font-bold">{errorBanner}</p>
                    {isAdmin && errorDetails ? (
                      <div className="rounded-[8px] border-2 border-[var(--cs-p-border)] bg-white p-2.5 text-xs text-[var(--cs-p-ink)] space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold uppercase tracking-wider text-[11px]">
                            Dettaglio Admin
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyAdminError()}
                            className="inline-flex items-center gap-1 rounded-[6px] border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-yellow)] px-2 py-0.5 text-[11px] font-bold cursor-pointer"
                          >
                            {copiedError ? (
                              <>
                                <Check className="h-3 w-3" aria-hidden="true" />
                                <span>Copiato</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" aria-hidden="true" />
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
                ) : null}

                <button
                  type="submit"
                  disabled={
                    !acceptedRights || isGenerating || isValidatingPhoto
                  }
                  className="cs-p-btn-primary"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isGenerating
                      ? PREVIEW_COPY.studio.generatingCta
                      : PREVIEW_COPY.studio.generateCta}
                  </span>
                </button>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Full-size inspection modal for generated page */}
      <ModalDialog
        open={zoomResultOpen && Boolean(displayedResultSrc)}
        size="examples"
        title={
          compareView === 'photo'
            ? PREVIEW_COPY.result.viewPhotoLabel
            : PREVIEW_COPY.result.viewDrawingLabel
        }
        closeLabel="Chiudi anteprima"
        onRequestClose={() => setZoomResultOpen(false)}
      >
        {displayedResultSrc ? (
          <div className="space-y-3 px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-1">
            <img
              src={displayedResultSrc}
              alt={displayedResultAlt}
              className="mx-auto max-h-[75dvh] w-auto max-w-full rounded-[10px] border-[3px] border-[var(--cs-border)] bg-white"
            />
          </div>
        ) : null}
      </ModalDialog>
    </section>
  );
}
