import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  Check,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  ZoomIn,
} from 'lucide-react';
import {
  ACCEPTED_IMAGE_MIME_TYPES,
  PINTEREST_CREATE_PIN_URL,
  PINTEREST_SEO_BOARDS,
  SOCIAL_BOARD_MAX_LENGTH,
  SOCIAL_NOTES_MAX_LENGTH,
  SOCIAL_OVERLAY_HEADLINE_MAX_LENGTH,
  SOCIAL_SEO_DESCRIPTION_MAX_LENGTH,
  SOCIAL_SEO_TITLE_MAX_LENGTH,
} from '../../../shared/config/index.ts';
import { useAuth } from '../modules/auth';
import { validateSinglePhotoFile } from '../modules/media-validation';
import {
  socialPostsApiClient,
  type AdminSocialSourcesResponse,
  type SocialPostDetailDto,
  type SocialPostKind,
  type SocialPostSourceItem,
  type SocialPostSourceKind,
  type SocialPostStatus,
  type SocialPostSummaryDto,
} from '../modules/social-posts';
import {
  ModalDialog,
  UiBadge,
  UiButton,
  UiCard,
  UiChip,
  UiFileButton,
  UiIcon,
  UiInput,
  UiTextarea,
  UiToast,
  type UiToastVariant,
} from './ui';

type StatusFilter = 'all' | SocialPostStatus;

interface UploadFileState {
  file: File;
  previewUrl: string;
}

const ACCEPT_MIME = ACCEPTED_IMAGE_MIME_TYPES.join(',');

const STATUS_LABEL: Record<SocialPostStatus, string> = {
  draft: 'Bozza',
  ready: 'Pronto',
  published: 'Pubblicato',
};

const STATUS_BADGE_TONE: Record<SocialPostStatus, 'yellow' | 'blue' | 'mint'> =
  {
    draft: 'yellow',
    ready: 'blue',
    published: 'mint',
  };

const KIND_LABEL: Record<SocialPostKind, string> = {
  before_after: 'Prima → Dopo',
  free_drawing: 'Disegno Gratuito',
};

function formatDateTime(ms: number | null): string {
  if (!ms) return '—';
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function supportsImageWebShare(): boolean {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function' ||
    typeof File === 'undefined'
  ) {
    return false;
  }
  try {
    const probe = new File(['x'], 'pin.jpg', { type: 'image/jpeg' });
    return Boolean(navigator.canShare({ files: [probe] }));
  } catch {
    return false;
  }
}

function parseKeywordsInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((part) => part.replace(/#/g, '').trim().toLowerCase())
        .filter((part) => part.length >= 2 && part.length <= 40)
    )
  ).slice(0, 8);
}

export interface AdminSocialPanelProps {
  onOpenGuide?: () => void;
}

/**
 * Admin console panel for Scenario #1 (Pinterest End-to-End):
 * prepares 1000x1500 Pins, Gemini SEO copy + deterministic offline fallback,
 * 1-click copy, direct Pinterest composer link, and server-only status history.
 */
export function AdminSocialPanel({ onOpenGuide }: AdminSocialPanelProps) {
  const { authReady, isAdmin, idToken, refreshIdToken } = useAuth();
  const idTokenRef = useRef<string | null>(idToken);
  idTokenRef.current = idToken;

  const getToken = useCallback(
    async () => (await refreshIdToken(false)) ?? idTokenRef.current,
    [refreshIdToken]
  );

  const boardsDatalistId = useId();
  const privacyCheckboxId = useId();
  const updateOverlayCheckboxId = useId();

  const [sources, setSources] = useState<AdminSocialSourcesResponse | null>(
    null
  );
  const [posts, setPosts] = useState<SocialPostSummaryDto[]>([]);
  const [activePost, setActivePost] = useState<SocialPostDetailDto | null>(
    null
  );
  const activePostIdRef = useRef<string | null>(null);
  activePostIdRef.current = activePost?.id ?? null;
  const [isLoading, setIsLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [toast, setToast] = useState<{
    message: string;
    variant: UiToastVariant;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback(
    (message: string, variant: UiToastVariant = 'success') => {
      setToast({ message, variant });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 3200);
    },
    []
  );

  // Composer form state
  const [kind, setKind] = useState<SocialPostKind>('before_after');
  const [sourceKind, setSourceKind] =
    useState<SocialPostSourceKind>('landing_example');
  const [selectedSourceId, setSelectedSourceId] = useState<string>('');
  const [subjectTitle, setSubjectTitle] = useState('');
  const [customNotes, setCustomNotes] = useState('');
  const [privacyConfirmed, setPrivacyConfirmed] = useState(false);

  const [customPhoto, setCustomPhoto] = useState<UploadFileState | null>(null);
  const [customDrawing, setCustomDrawing] = useState<UploadFileState | null>(
    null
  );
  const customPhotoRef = useRef<UploadFileState | null>(null);
  const customDrawingRef = useRef<UploadFileState | null>(null);
  customPhotoRef.current = customPhoto;
  customDrawingRef.current = customDrawing;

  // Active kit editor state
  const [editOverlayHeadline, setEditOverlayHeadline] = useState('');
  const [editSeoTitle, setEditSeoTitle] = useState('');
  const [editSeoDescription, setEditSeoDescription] = useState('');
  const [editBoard, setEditBoard] = useState('');
  const [editDestinationUrl, setEditDestinationUrl] = useState('');
  const [editKeywordsText, setEditKeywordsText] = useState('');
  const [editPublishedUrl, setEditPublishedUrl] = useState('');
  const [regenNotes, setRegenNotes] = useState('');
  const [regenUpdateOverlay, setRegenUpdateOverlay] = useState(false);

  // History filter & modal zoom
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [zoomOpen, setZoomOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Cached Pin blob for synchronous Web Share user activation on mobile
  const cachedPinBlobRef = useRef<{
    postId: string;
    updatedAtMs: number;
    blob: Blob;
    filename: string;
  } | null>(null);

  const canShareImage = useMemo(() => supportsImageWebShare(), []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (customPhotoRef.current) {
        URL.revokeObjectURL(customPhotoRef.current.previewUrl);
      }
      if (customDrawingRef.current) {
        URL.revokeObjectURL(customDrawingRef.current.previewUrl);
      }
    };
  }, []);

  const syncEditorFromPost = useCallback((post: SocialPostDetailDto | null) => {
    if (!post) {
      setEditOverlayHeadline('');
      setEditSeoTitle('');
      setEditSeoDescription('');
      setEditBoard('');
      setEditDestinationUrl('');
      setEditKeywordsText('');
      setEditPublishedUrl('');
      return;
    }
    setEditOverlayHeadline(post.overlayHeadline);
    setEditSeoTitle(post.seoTitle);
    setEditSeoDescription(post.seoDescription);
    setEditBoard(post.suggestedBoard);
    setEditDestinationUrl(post.destinationUrl);
    setEditKeywordsText(post.keywords.join(', '));
    setEditPublishedUrl(post.publishedUrl ?? '');
  }, []);

  const loadAll = useCallback(async () => {
    if (!authReady || !isAdmin) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const token = await getToken();
      const [sourceList, postList] = await Promise.all([
        socialPostsApiClient.listSources(token),
        socialPostsApiClient.listPosts(token),
      ]);
      setSources(sourceList);
      setPosts(postList);

      if (postList.length > 0) {
        const currentId = activePostIdRef.current;
        const targetId =
          currentId && postList.some((item) => item.id === currentId)
            ? currentId
            : postList[0].id;
        const detail = await socialPostsApiClient
          .getPost(targetId, token)
          .catch(() => null);
        if (detail) {
          setActivePost(detail);
          syncEditorFromPost(detail);
        }
      } else {
        setActivePost(null);
        syncEditorFromPost(null);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossibile caricare il preparatore post social.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [authReady, getToken, isAdmin, syncEditorFromPost]);

  useEffect(() => {
    if (authReady && isAdmin) {
      void loadAll();
    } else {
      setSources(null);
      setPosts([]);
      setActivePost(null);
    }
  }, [authReady, isAdmin, loadAll]);

  // Warm-cache active Pin image blob when Web Share is supported
  useEffect(() => {
    if (!canShareImage || !activePost || !isAdmin) return;
    const postId = activePost.id;
    const updatedAtMs = activePost.updatedAtMs;
    if (
      cachedPinBlobRef.current &&
      cachedPinBlobRef.current.postId === postId &&
      cachedPinBlobRef.current.updatedAtMs === updatedAtMs
    ) {
      return;
    }
    let cancelled = false;
    void getToken().then((token) =>
      socialPostsApiClient
        .fetchPinImageBlob(postId, token)
        .then(({ blob, filename }) => {
          if (!cancelled) {
            cachedPinBlobRef.current = { postId, updatedAtMs, blob, filename };
          }
        })
        .catch(() => undefined)
    );
    return () => {
      cancelled = true;
    };
  }, [activePost, canShareImage, getToken, isAdmin]);

  const compatibleSources = useMemo<SocialPostSourceItem[]>(() => {
    if (!sources || sourceKind === 'custom_upload') return [];
    const pool =
      sourceKind === 'landing_example'
        ? sources.landingExamples
        : sourceKind === 'free_book_page'
          ? sources.freeBookPages
          : sources.readyDrawings;
    return pool.filter((item) => item.supportedKinds.includes(kind));
  }, [kind, sourceKind, sources]);

  // Keep sourceKind and selectedSourceId aligned with selected Pin kind
  useEffect(() => {
    if (kind === 'before_after' && sourceKind === 'free_book_page') {
      setSourceKind('landing_example');
      return;
    }
    if (sourceKind === 'custom_upload') {
      return;
    }
    const stillValid = compatibleSources.some(
      (item) => item.sourceId === selectedSourceId
    );
    if (!stillValid) {
      setSelectedSourceId(compatibleSources[0]?.sourceId ?? '');
    }
  }, [compatibleSources, kind, selectedSourceId, sourceKind]);

  const selectedSourceItem = useMemo(
    () =>
      compatibleSources.find((item) => item.sourceId === selectedSourceId) ??
      null,
    [compatibleSources, selectedSourceId]
  );

  const counts = useMemo(() => {
    let ready = 0;
    let published = 0;
    let draft = 0;
    for (const post of posts) {
      if (post.status === 'published') published += 1;
      else if (post.status === 'ready') ready += 1;
      else draft += 1;
    }
    return { total: posts.length, ready, published, draft };
  }, [posts]);

  const filteredPosts = useMemo(() => {
    if (statusFilter === 'all') return posts;
    return posts.filter((post) => post.status === statusFilter);
  }, [posts, statusFilter]);

  if (!isAdmin) return null;

  const handleSelectUpload = async (
    target: 'photo' | 'drawing',
    file: File
  ) => {
    setErrorMsg(null);
    const validation = await validateSinglePhotoFile(file);
    if (!validation.accepted) {
      setErrorMsg(
        validation.rejected?.reason ?? 'File immagine non valido o troppo piccolo.'
      );
      return;
    }
    const nextState: UploadFileState = {
      file: validation.accepted.file,
      previewUrl: validation.accepted.previewUrl,
    };
    if (target === 'photo') {
      if (customPhotoRef.current) {
        URL.revokeObjectURL(customPhotoRef.current.previewUrl);
      }
      setCustomPhoto(nextState);
    } else {
      if (customDrawingRef.current) {
        URL.revokeObjectURL(customDrawingRef.current.previewUrl);
      }
      setCustomDrawing(nextState);
    }
  };

  const handleOpenPost = async (postId: string) => {
    setBusyAction(`open:${postId}`);
    setErrorMsg(null);
    try {
      const token = await getToken();
      const detail = await socialPostsApiClient.getPost(postId, token);
      setActivePost(detail);
      syncEditorFromPost(detail);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Impossibile aprire il kit Pin.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const canCreate =
    privacyConfirmed &&
    (sourceKind === 'custom_upload'
      ? Boolean(customDrawing) &&
        (kind === 'free_drawing' || Boolean(customPhoto))
      : Boolean(selectedSourceId));

  const handleCreatePin = async () => {
    if (!privacyConfirmed) {
      setErrorMsg(
        'Spunta prima la conferma privacy obbligatoria per procedere.'
      );
      return;
    }
    if (!canCreate) {
      setErrorMsg(
        'Seleziona una sorgente valida (o carica i file richiesti) prima di generare il Pin.'
      );
      return;
    }

    setBusyAction('create');
    setErrorMsg(null);
    try {
      const token = await getToken();
      const created = await socialPostsApiClient.createPost(
        {
          channel: 'pinterest',
          kind,
          sourceKind,
          ...(sourceKind !== 'custom_upload'
            ? { sourceId: selectedSourceId }
            : {}),
          ...(subjectTitle.trim() ? { subjectTitle: subjectTitle.trim() } : {}),
          ...(customNotes.trim() ? { customNotes: customNotes.trim() } : {}),
          privacyConfirmed: true,
          ...(sourceKind === 'custom_upload' && customPhoto
            ? { photoFile: customPhoto.file }
            : {}),
          ...(sourceKind === 'custom_upload' && customDrawing
            ? { drawingFile: customDrawing.file }
            : {}),
        },
        token
      );
      setActivePost(created);
      syncEditorFromPost(created);
      setPosts((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
      setPrivacyConfirmed(false);
      setCustomNotes('');
      showToast('Pin 1000×1500 e testi SEO pronti!', 'success');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Impossibile generare il Pin.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveKit = async (nextStatus?: SocialPostStatus) => {
    if (!activePost) return;
    setBusyAction(nextStatus ? `status:${nextStatus}` : 'save');
    setErrorMsg(null);
    try {
      const token = await getToken();
      const updated = await socialPostsApiClient.updatePost(
        activePost.id,
        {
          overlayHeadline: editOverlayHeadline.trim(),
          seoTitle: editSeoTitle.trim(),
          seoDescription: editSeoDescription.trim(),
          suggestedBoard: editBoard.trim(),
          destinationUrl: editDestinationUrl.trim(),
          keywords: parseKeywordsInput(editKeywordsText),
          publishedUrl: editPublishedUrl.trim() || null,
          ...(nextStatus ? { status: nextStatus } : {}),
        },
        token
      );
      setActivePost(updated);
      syncEditorFromPost(updated);
      setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      if (nextStatus === 'published') {
        showToast('Segnato come pubblicato nello storico!', 'success');
      } else if (nextStatus === 'ready') {
        showToast('Stato aggiornato a Pronto.', 'info');
      } else {
        showToast('Modifiche al kit salvate.', 'success');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Impossibile salvare il kit Pin.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRecomposePin = async () => {
    if (!activePost) return;
    setBusyAction('recompose');
    setErrorMsg(null);
    try {
      const token = await getToken();
      const updated = await socialPostsApiClient.updatePost(
        activePost.id,
        { recomposePin: true },
        token
      );
      setActivePost(updated);
      syncEditorFromPost(updated);
      setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      showToast('Grafica Pin 1000×1500 aggiornata!', 'success');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossibile ricomporre la grafica del Pin.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegenerateCopy = async () => {
    if (!activePost) return;
    setBusyAction('regen');
    setErrorMsg(null);
    try {
      const token = await getToken();
      const res = await socialPostsApiClient.regenerateCopy(
        activePost.id,
        {
          customNotes: regenNotes.trim() || undefined,
          updateOverlay: regenUpdateOverlay,
        },
        token
      );
      setActivePost(res.post);
      syncEditorFromPost(res.post);
      setPosts((prev) =>
        prev.map((p) => (p.id === res.post.id ? res.post : p))
      );
      showToast(
        res.copySource === 'gemini'
          ? 'Testi SEO rigenerati con Gemini!'
          : 'Testi SEO aggiornati (fallback locale).',
        'success'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossibile rigenerare i testi SEO.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPin = async () => {
    if (!activePost) return;
    setBusyAction('download');
    setErrorMsg(null);
    try {
      const token = await getToken();
      await socialPostsApiClient.downloadPinImage(activePost.id, token);
      showToast('Immagine Pin 1000×1500 scaricata.', 'success');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossibile scaricare l’immagine Pin.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSharePin = async () => {
    if (!activePost || !canShareImage) return;
    const cached = cachedPinBlobRef.current;
    if (
      cached &&
      cached.postId === activePost.id &&
      cached.updatedAtMs === activePost.updatedAtMs
    ) {
      try {
        const file = new File([cached.blob], cached.filename, {
          type: cached.blob.type || 'image/jpeg',
        });
        await navigator.share({
          files: [file],
          title: editSeoTitle.trim() || activePost.seoTitle,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    setBusyAction('share');
    try {
      const token = await getToken();
      const { blob, filename } = await socialPostsApiClient.fetchPinImageBlob(
        activePost.id,
        token
      );
      cachedPinBlobRef.current = {
        postId: activePost.id,
        updatedAtMs: activePost.updatedAtMs,
        blob,
        filename,
      };
      showToast('Pin pronto! Tocca di nuovo Condividi per inviarlo.', 'info');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Impossibile preparare il Pin.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickMarkPublished = async (post: SocialPostSummaryDto) => {
    const nextStatus: SocialPostStatus =
      post.status === 'published' ? 'ready' : 'published';
    setBusyAction(`quick:${post.id}`);
    setErrorMsg(null);
    try {
      const token = await getToken();
      const updated = await socialPostsApiClient.updatePost(
        post.id,
        { status: nextStatus },
        token
      );
      setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      if (activePost?.id === updated.id) {
        setActivePost(updated);
        syncEditorFromPost(updated);
      }
      showToast(
        nextStatus === 'published'
          ? 'Post segnato come pubblicato.'
          : 'Post riportato a Pronto.',
        'success'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Aggiornamento stato non riuscito.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeletePost = async (postId: string) => {
    setBusyAction(`delete:${postId}`);
    setErrorMsg(null);
    try {
      const token = await getToken();
      await socialPostsApiClient.deletePost(postId, token);
      const remaining = posts.filter((p) => p.id !== postId);
      setPosts(remaining);
      setConfirmDeleteId(null);
      if (activePost?.id === postId) {
        if (remaining.length > 0) {
          const nextDetail = await socialPostsApiClient.getPost(
            remaining[0].id,
            token
          );
          setActivePost(nextDetail);
          syncEditorFromPost(nextDetail);
        } else {
          setActivePost(null);
          syncEditorFromPost(null);
        }
      }
      showToast('Post eliminato dallo storico.', 'info');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Impossibile eliminare il post.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyField = async (label: string, value: string) => {
    const ok = await copyTextToClipboard(value);
    if (ok) {
      showToast(`${label} copiato negli appunti!`, 'success');
    } else {
      showToast(`Copia manuale richiesta per ${label}.`, 'warning');
    }
  };

  const boardOptions = sources?.suggestedBoards ?? PINTEREST_SEO_BOARDS;

  return (
    <section
      aria-label="Preparatore Post Social Pinterest"
      className="cs-card space-y-6"
    >
      <UiToast
        message={toast?.message ?? null}
        variant={toast?.variant ?? 'success'}
        onDismiss={() => setToast(null)}
      />

      {/* Header + KPI Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--cs-ink-muted)]">
            Scenario #1 · Pinterest End-to-End (1000×1500 · Costo 0 €)
          </p>
          <h3 className="text-lg font-bold text-[var(--cs-ink)]">
            Preparatore Post Social
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <UiBadge tone="white" className="font-mono-num">
            {counts.total} totali
          </UiBadge>
          <UiBadge tone="blue" className="font-mono-num">
            {counts.ready} pronti
          </UiBadge>
          <UiBadge tone="mint" className="font-mono-num">
            {counts.published} pubblicati
          </UiBadge>
          {onOpenGuide ? (
            <UiButton
              variant="secondary"
              size="compact"
              onClick={onOpenGuide}
            >
              <BookMarked className="h-4 w-4" aria-hidden="true" />
              <span>Guida Pinterest</span>
            </UiButton>
          ) : null}
          <UiButton
            variant="secondary"
            size="compact"
            disabled={isLoading}
            onClick={() => void loadAll()}
          >
            <RefreshCw
              className={`h-4 w-4 ${isLoading ? 'cs-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Aggiorna</span>
          </UiButton>
        </div>
      </div>

      {errorMsg ? (
        <UiCard
          tone="danger"
          padding="compact"
          className="text-sm font-bold"
          role="alert"
        >
          {errorMsg}
        </UiCard>
      ) : null}

      {/* Block 1: Compose New Pinterest Pin */}
      <UiCard tone="surface" padding="default" elevation="sm" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-base font-bold text-[var(--cs-ink)]">
              1. Crea un nuovo Pin verticale (1000×1500 px)
            </h4>
            <p className="text-xs text-[var(--cs-ink-muted)]">
              Scegli la formula, seleziona un’immagine sicura e genera grafica +
              testi SEO pronti per Pinterest.
            </p>
          </div>
          <UiBadge tone="yellow">Alternanza consigliata 50% / 50%</UiBadge>
        </div>

        {/* Pin Kind Selection */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-[var(--cs-ink)]">
            Tipo di Pin e link di destinazione
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <UiChip
              pressed={kind === 'before_after'}
              subtitle="Foto + disegno B/N · porta a /#crea"
              onClick={() => setKind('before_after')}
            >
              Prima → Dopo
            </UiChip>
            <UiChip
              pressed={kind === 'free_drawing'}
              subtitle="Foglio A4 gratuito · porta a /#libri-gratuiti"
              onClick={() => setKind('free_drawing')}
            >
              Disegno Gratuito
            </UiChip>
          </div>
        </div>

        {/* Source Category Tabs */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-[var(--cs-ink)]">
            Origine immagine
          </p>
          <div className="flex flex-wrap gap-2">
            <UiChip
              pressed={sourceKind === 'landing_example'}
              onClick={() => setSourceKind('landing_example')}
            >
              Esempi Landing ({sources?.landingExamples.length ?? 0})
            </UiChip>
            {kind === 'free_drawing' ? (
              <UiChip
                pressed={sourceKind === 'free_book_page'}
                onClick={() => setSourceKind('free_book_page')}
              >
                Libri Gratuiti ({sources?.freeBookPages.length ?? 0})
              </UiChip>
            ) : null}
            <UiChip
              pressed={sourceKind === 'ready_drawing'}
              onClick={() => setSourceKind('ready_drawing')}
            >
              Immagini disponibili ({sources?.readyDrawings.length ?? 0})
            </UiChip>
            <UiChip
              pressed={sourceKind === 'custom_upload'}
              onClick={() => setSourceKind('custom_upload')}
            >
              Carica file in RAM
            </UiChip>
          </div>
        </div>

        {/* Source Picker Grid or Upload */}
        {sourceKind === 'custom_upload' ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {kind === 'before_after' ? (
              <UiCard tone="sky" padding="compact" elevation="flat" className="space-y-2">
                <p className="text-xs font-bold text-[var(--cs-ink)]">
                  Foto originale (per Prima → Dopo)
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <UiFileButton
                    variant="secondary"
                    size="sm"
                    accept={ACCEPT_MIME}
                    onFileSelect={(file) => void handleSelectUpload('photo', file)}
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>{customPhoto ? 'Cambia foto' : 'Scegli foto'}</span>
                  </UiFileButton>
                  {customPhoto ? (
                    <span className="text-xs font-bold text-[var(--cs-ink-muted)] truncate max-w-[200px]">
                      {customPhoto.file.name}
                    </span>
                  ) : null}
                </div>
                {customPhoto ? (
                  <img
                    src={customPhoto.previewUrl}
                    alt="Anteprima foto caricata"
                    className="h-28 w-auto rounded-[8px] border-2 border-[var(--cs-border)] bg-white object-contain"
                  />
                ) : null}
              </UiCard>
            ) : null}

            <UiCard tone="sky" padding="compact" elevation="flat" className="space-y-2">
              <p className="text-xs font-bold text-[var(--cs-ink)]">
                Disegno in bianco e nero (A4)
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <UiFileButton
                  variant="secondary"
                  size="sm"
                  accept={ACCEPT_MIME}
                  onFileSelect={(file) => void handleSelectUpload('drawing', file)}
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {customDrawing ? 'Cambia disegno' : 'Scegli disegno'}
                  </span>
                </UiFileButton>
                {customDrawing ? (
                  <span className="text-xs font-bold text-[var(--cs-ink-muted)] truncate max-w-[200px]">
                    {customDrawing.file.name}
                  </span>
                ) : null}
              </div>
              {customDrawing ? (
                <img
                  src={customDrawing.previewUrl}
                  alt="Anteprima disegno caricato"
                  className="h-28 w-auto rounded-[8px] border-2 border-[var(--cs-border)] bg-white object-contain"
                />
              ) : null}
            </UiCard>
          </div>
        ) : compatibleSources.length === 0 ? (
          <UiCard
            tone="surface"
            padding="compact"
            elevation="dashed"
            className="text-center text-xs font-bold text-[var(--cs-ink-muted)]"
          >
            {isLoading
              ? 'Caricamento sorgenti disponibili…'
              : 'Nessuna sorgente compatibile trovata per questa scheda.'}
          </UiCard>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5 max-h-[340px] overflow-y-auto p-1">
            {compatibleSources.map((item) => {
              const isSelected = item.sourceId === selectedSourceId;
              return (
                <button
                  key={item.sourceId}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedSourceId(item.sourceId)}
                  className={`text-left rounded-[12px] border-[3px] border-[var(--cs-border)] p-2 space-y-1.5 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[var(--cs-mint)]'
                      : 'bg-white hover:bg-[var(--cs-bg)]'
                  }`}
                >
                  <div className="grid grid-cols-2 gap-1.5">
                    {item.photoPreviewDataUrl ? (
                      <img
                        src={item.photoPreviewDataUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="aspect-[3/4] w-full rounded-[6px] border border-[var(--cs-border)] bg-white object-cover"
                      />
                    ) : null}
                    {item.drawingPreviewDataUrl ? (
                      <img
                        src={item.drawingPreviewDataUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className={`aspect-[3/4] w-full rounded-[6px] border border-[var(--cs-border)] bg-white object-contain ${
                          item.photoPreviewDataUrl ? '' : 'col-span-2'
                        }`}
                      />
                    ) : null}
                  </div>
                  <p className="text-xs font-bold text-[var(--cs-ink)] line-clamp-2">
                    {item.label}
                  </p>
                  <p className="text-[11px] text-[var(--cs-ink-muted)] truncate">
                    {item.groupLabel}
                  </p>
                  {item.containsPersonWarning ? (
                    <span className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-yellow)] px-1.5 py-0.5 text-[10px] font-bold">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      <span>Verifica privacy</span>
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        )}

        {selectedSourceItem?.containsPersonWarning ? (
          <UiCard tone="yellow" padding="compact" elevation="flat" className="text-xs font-bold flex items-start gap-2">
            <UiIcon icon={AlertTriangle} size="sm" />
            <span>
              Attenzione: questa sorgente appartiene alla categoria Persone.
              Usa solo soggetti non riconoscibili o sostituisci con animali,
              giocattoli o paesaggi.
            </span>
          </UiCard>
        ) : null}

        {/* Optional Subject & Editorial Hint */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-xs font-bold text-[var(--cs-ink)]">
              Soggetto (opzionale)
            </span>
            <UiInput
              controlSize="sm"
              maxLength={80}
              value={subjectTitle}
              onChange={(e) => setSubjectTitle(e.target.value)}
              placeholder="Es. Gattino tra le stelle, Trenino nello spazio…"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-bold text-[var(--cs-ink)]">
              Nota per testi SEO (opzionale)
            </span>
            <UiInput
              controlSize="sm"
              maxLength={SOCIAL_NOTES_MAX_LENGTH}
              value={customNotes}
              onChange={(e) => setCustomNotes(e.target.value)}
              placeholder="Es. idea weekend piovoso, Pasqua, attività 3-5 anni…"
            />
          </label>
        </div>

        {/* Mandatory Privacy Confirmation */}
        <UiCard tone="yellow" padding="compact" elevation="flat">
          <label
            htmlFor={privacyCheckboxId}
            className="flex items-start gap-3 cursor-pointer text-xs sm:text-sm font-bold text-[var(--cs-ink)]"
          >
            <input
              id={privacyCheckboxId}
              type="checkbox"
              checked={privacyConfirmed}
              onChange={(e) => setPrivacyConfirmed(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--cs-ink)]"
            />
            <span>
              Confermo che non è una foto caricata dagli utenti e non contiene
              volti di minori reali.
            </span>
          </label>
        </UiCard>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--cs-ink-muted)]">
            Link automatico nel Pin:{' '}
            <code className="font-mono-num font-bold text-[var(--cs-ink)]">
              {kind === 'before_after' ? '/#crea' : '/#libri-gratuiti'}
            </code>
          </p>

          <UiButton
            variant="mint"
            size="compact"
            loading={busyAction === 'create'}
            disabled={!canCreate || busyAction !== null}
            onClick={() => void handleCreatePin()}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Genera Pin 1000×1500 + Testi SEO</span>
          </UiButton>
        </div>
      </UiCard>

      {/* Block 2 & 3: Active Pin Preview + 1-Click Copy + Pinterest Link */}
      {activePost ? (
        <UiCard tone="surface" padding="default" elevation="sm" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--cs-border)]/15 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-base font-bold text-[var(--cs-ink)]">
                2. Kit Pin pronto per Pinterest
              </h4>
              <UiBadge tone={STATUS_BADGE_TONE[activePost.status]}>
                {STATUS_LABEL[activePost.status]}
              </UiBadge>
              <UiBadge tone="white">{KIND_LABEL[activePost.kind]}</UiBadge>
              <UiBadge tone={activePost.copySource === 'gemini' ? 'lavender' : 'white'}>
                {activePost.copySource === 'gemini'
                  ? `SEO: ${activePost.copyModel ?? 'gemini-3.1-flash-lite'}`
                  : 'SEO: Fallback offline'}
              </UiBadge>
            </div>
            <span className="text-xs font-mono-num font-bold text-[var(--cs-ink-muted)]">
              {activePost.pinWidth}×{activePost.pinHeight} px
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[300px_1fr]">
            {/* Left Column: Pin Preview & Image Actions */}
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                aria-label="Ingrandisci anteprima Pin"
                className="group relative block w-full overflow-hidden rounded-[12px] border-[3px] border-[var(--cs-border)] bg-[var(--cs-bg)] cursor-pointer"
              >
                {activePost.previewDataUrl ? (
                  <img
                    src={activePost.previewDataUrl}
                    alt={`Anteprima Pin ${activePost.seoTitle}`}
                    className="aspect-[2/3] w-full object-contain"
                  />
                ) : null}
                <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-2 py-1 text-xs font-bold text-[var(--cs-ink)]">
                  <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ingrandisci</span>
                </span>
              </button>

              <div className="space-y-2">
                <UiButton
                  variant="primary"
                  size="compact"
                  loading={busyAction === 'download'}
                  disabled={busyAction !== null}
                  onClick={() => void handleDownloadPin()}
                  className="w-full"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Scarica Pin (1000×1500)</span>
                </UiButton>

                {canShareImage ? (
                  <UiButton
                    variant="secondary"
                    size="compact"
                    loading={busyAction === 'share'}
                    disabled={busyAction !== null}
                    onClick={() => void handleSharePin()}
                    className="w-full"
                  >
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    <span>Condividi immagine</span>
                  </UiButton>
                ) : null}

                <UiButton
                  variant="secondary"
                  size="compact"
                  loading={busyAction === 'recompose'}
                  disabled={busyAction !== null}
                  onClick={() => void handleRecomposePin()}
                  className="w-full"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>Ricomponi grafica</span>
                </UiButton>

                <a
                  href={PINTEREST_CREATE_PIN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cs-btn cs-btn-yellow cs-btn-compact w-full"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  <span>Apri Pinterest (Crea Pin)</span>
                </a>
              </div>
            </div>

            {/* Right Column: Editable SEO Copy + 1-Click Copy + Status */}
            <div className="space-y-3.5">
              {/* Overlay headline */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="social-overlay-headline"
                    className="text-xs font-bold text-[var(--cs-ink)]"
                  >
                    Testo sull’immagine Pin (ricompone la grafica al salvataggio)
                  </label>
                  <span className="text-[11px] font-mono-num text-[var(--cs-ink-muted)]">
                    {editOverlayHeadline.length}/{SOCIAL_OVERLAY_HEADLINE_MAX_LENGTH}
                  </span>
                </div>
                <UiInput
                  id="social-overlay-headline"
                  controlSize="sm"
                  maxLength={SOCIAL_OVERLAY_HEADLINE_MAX_LENGTH}
                  value={editOverlayHeadline}
                  onChange={(e) => setEditOverlayHeadline(e.target.value)}
                />
              </div>

              {/* SEO Title + 1-click copy */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="social-seo-title"
                    className="text-xs font-bold text-[var(--cs-ink)]"
                  >
                    Titolo SEO Pinterest
                  </label>
                  <span className="text-[11px] font-mono-num text-[var(--cs-ink-muted)]">
                    {editSeoTitle.length}/{SOCIAL_SEO_TITLE_MAX_LENGTH}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <UiInput
                    id="social-seo-title"
                    controlSize="sm"
                    maxLength={SOCIAL_SEO_TITLE_MAX_LENGTH}
                    value={editSeoTitle}
                    onChange={(e) => setEditSeoTitle(e.target.value)}
                  />
                  <UiButton
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleCopyField('Titolo SEO', editSeoTitle)}
                    className="shrink-0"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copia</span>
                  </UiButton>
                </div>
              </div>

              {/* SEO Description + 1-click copy */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="social-seo-desc"
                    className="text-xs font-bold text-[var(--cs-ink)]"
                  >
                    Descrizione SEO Pinterest
                  </label>
                  <span className="text-[11px] font-mono-num text-[var(--cs-ink-muted)]">
                    {editSeoDescription.length}/{SOCIAL_SEO_DESCRIPTION_MAX_LENGTH}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <UiTextarea
                    id="social-seo-desc"
                    maxLength={SOCIAL_SEO_DESCRIPTION_MAX_LENGTH}
                    value={editSeoDescription}
                    onChange={(e) => setEditSeoDescription(e.target.value)}
                  />
                  <UiButton
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      void handleCopyField('Descrizione SEO', editSeoDescription)
                    }
                    className="shrink-0"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copia</span>
                  </UiButton>
                </div>
              </div>

              {/* Board + Destination Link */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="social-board"
                    className="text-xs font-bold text-[var(--cs-ink)]"
                  >
                    Bacheca consigliata
                  </label>
                  <div className="flex items-center gap-2">
                    <UiInput
                      id="social-board"
                      controlSize="sm"
                      list={boardsDatalistId}
                      maxLength={SOCIAL_BOARD_MAX_LENGTH}
                      value={editBoard}
                      onChange={(e) => setEditBoard(e.target.value)}
                    />
                    <datalist id={boardsDatalistId}>
                      {boardOptions.map((board) => (
                        <option key={board} value={board} />
                      ))}
                    </datalist>
                    <UiButton
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleCopyField('Bacheca', editBoard)}
                      className="shrink-0"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copia</span>
                    </UiButton>
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="social-dest-url"
                    className="text-xs font-bold text-[var(--cs-ink)]"
                  >
                    Link di destinazione
                  </label>
                  <div className="flex items-center gap-2">
                    <UiInput
                      id="social-dest-url"
                      controlSize="sm"
                      mono
                      value={editDestinationUrl}
                      onChange={(e) => setEditDestinationUrl(e.target.value)}
                    />
                    <UiButton
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        void handleCopyField('Link', editDestinationUrl)
                      }
                      className="shrink-0"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copia</span>
                    </UiButton>
                  </div>
                </div>
              </div>

              {/* Keywords & Regenerate */}
              <div className="rounded-[10px] border-2 border-[var(--cs-border)]/20 bg-[var(--cs-bg)]/70 p-3 space-y-2.5">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--cs-ink)]">
                    Parole chiave (separate da virgola)
                  </span>
                  <UiInput
                    controlSize="sm"
                    value={editKeywordsText}
                    onChange={(e) => setEditKeywordsText(e.target.value)}
                  />
                </label>

                <div className="flex flex-wrap items-end gap-2">
                  <label className="flex-1 min-w-[200px] space-y-1">
                    <span className="text-[11px] font-bold text-[var(--cs-ink-muted)]">
                      Istruzione per rigenerazione testi
                    </span>
                    <UiInput
                      controlSize="sm"
                      maxLength={SOCIAL_NOTES_MAX_LENGTH}
                      value={regenNotes}
                      onChange={(e) => setRegenNotes(e.target.value)}
                      placeholder="Es. più orientato a maestre / Natale…"
                    />
                  </label>
                  <label
                    htmlFor={updateOverlayCheckboxId}
                    className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer pb-2"
                  >
                    <input
                      id={updateOverlayCheckboxId}
                      type="checkbox"
                      checked={regenUpdateOverlay}
                      onChange={(e) => setRegenUpdateOverlay(e.target.checked)}
                      className="h-4 w-4 accent-[var(--cs-ink)]"
                    />
                    <span>Aggiorna titolo sul Pin</span>
                  </label>
                  <UiButton
                    variant="secondary"
                    size="sm"
                    loading={busyAction === 'regen'}
                    disabled={busyAction !== null}
                    onClick={() => void handleRegenerateCopy()}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Rigenera testi</span>
                  </UiButton>
                </div>
              </div>

              {/* Published URL + Save / Mark Published Actions */}
              <div className="space-y-2 pt-1">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--cs-ink)]">
                    URL del Pin pubblicato su Pinterest (opzionale)
                  </span>
                  <UiInput
                    controlSize="sm"
                    mono
                    value={editPublishedUrl}
                    onChange={(e) => setEditPublishedUrl(e.target.value)}
                    placeholder="https://www.pinterest.com/pin/..."
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <UiButton
                      variant="secondary"
                      size="compact"
                      loading={busyAction === 'save'}
                      disabled={busyAction !== null}
                      onClick={() => void handleSaveKit()}
                    >
                      <span>Salva modifiche</span>
                    </UiButton>

                    {activePost.status !== 'published' ? (
                      <UiButton
                        variant="mint"
                        size="compact"
                        loading={busyAction === 'status:published'}
                        disabled={busyAction !== null}
                        onClick={() => void handleSaveKit('published')}
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Segna come pubblicato</span>
                      </UiButton>
                    ) : (
                      <UiButton
                        variant="yellow"
                        size="compact"
                        loading={busyAction === 'status:ready'}
                        disabled={busyAction !== null}
                        onClick={() => void handleSaveKit('ready')}
                      >
                        <span>Riporta a Pronto</span>
                      </UiButton>
                    )}
                  </div>

                  {confirmDeleteId === activePost.id ? (
                    <div className="flex items-center gap-2">
                      <UiButton
                        variant="secondary"
                        size="sm"
                        disabled={busyAction !== null}
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Annulla
                      </UiButton>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleDeletePost(activePost.id)}
                        className="inline-flex items-center gap-1 rounded-[8px] border-2 border-[var(--cs-border)] bg-[var(--cs-danger-bg)] px-3 py-1.5 text-xs font-bold text-[var(--cs-danger-ink)] cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Conferma elimina</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => setConfirmDeleteId(activePost.id)}
                      className="inline-flex items-center gap-1 rounded-[8px] border-2 border-[var(--cs-border)] bg-[var(--cs-danger-bg)] px-3 py-1.5 text-xs font-bold text-[var(--cs-danger-ink)] cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Elimina</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </UiCard>
      ) : null}

      {/* Block 4: History List */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-base font-bold text-[var(--cs-ink)]">
            3. Storico Pin preparati ({filteredPosts.length})
          </h4>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Tutti (${counts.total})` },
                { id: 'ready', label: `Pronti (${counts.ready})` },
                { id: 'draft', label: `Bozze (${counts.draft})` },
                { id: 'published', label: `Pubblicati (${counts.published})` },
              ] as const
            ).map((filter) => (
              <UiChip
                key={filter.id}
                pressed={statusFilter === filter.id}
                onClick={() => setStatusFilter(filter.id)}
              >
                {filter.label}
              </UiChip>
            ))}
          </div>
        </div>

        {filteredPosts.length === 0 ? (
          <UiCard
            tone="surface"
            padding="relaxed"
            elevation="dashed"
            className="text-center text-sm font-bold text-[var(--cs-ink-muted)]"
          >
            {posts.length === 0
              ? 'Nessun Pin Pinterest ancora preparato. Crea il primo kit qui sopra!'
              : 'Nessun Pin corrisponde al filtro selezionato.'}
          </UiCard>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredPosts.map((item, idx) => {
              const isSelected = activePost?.id === item.id;
              return (
                <article
                  key={item.id}
                  className={`rounded-[12px] border-[3px] border-[var(--cs-border)] p-3 flex gap-3 ${
                    isSelected ? 'bg-[var(--cs-sky)]' : 'bg-white'
                  } ${idx >= 8 ? 'cs-deferred-card' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => void handleOpenPost(item.id)}
                    className="w-20 shrink-0 overflow-hidden rounded-[8px] border-2 border-[var(--cs-border)] bg-[var(--cs-bg)] cursor-pointer self-start"
                    aria-label={`Apri kit ${item.seoTitle}`}
                  >
                    {item.thumbnailDataUrl ? (
                      <img
                        src={item.thumbnailDataUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="aspect-[2/3] w-full object-cover"
                      />
                    ) : (
                      <span className="grid aspect-[2/3] place-items-center text-[10px] font-bold text-[var(--cs-ink-muted)]">
                        Pin
                      </span>
                    )}
                  </button>

                  <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <UiBadge tone={STATUS_BADGE_TONE[item.status]}>
                          {STATUS_LABEL[item.status]}
                        </UiBadge>
                        <UiBadge tone="white">{KIND_LABEL[item.kind]}</UiBadge>
                      </div>
                      <p className="text-sm font-bold text-[var(--cs-ink)] line-clamp-2">
                        {item.seoTitle}
                      </p>
                      <p className="text-xs text-[var(--cs-ink-muted)] truncate">
                        Bacheca: {item.suggestedBoard}
                      </p>
                      <p className="text-[11px] font-mono-num text-[var(--cs-ink-muted)]">
                        Creato: {formatDateTime(item.createdAtMs)}
                        {item.publishedAtMs
                          ? ` · Pubblicato: ${formatDateTime(item.publishedAtMs)}`
                          : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <UiButton
                        variant={isSelected ? 'primary' : 'secondary'}
                        size="sm"
                        loading={busyAction === `open:${item.id}`}
                        disabled={busyAction !== null}
                        onClick={() => void handleOpenPost(item.id)}
                      >
                        <span>{isSelected ? 'Aperto' : 'Apri kit'}</span>
                      </UiButton>
                      <UiButton
                        variant={item.status === 'published' ? 'yellow' : 'mint'}
                        size="sm"
                        loading={busyAction === `quick:${item.id}`}
                        disabled={busyAction !== null}
                        onClick={() => void handleQuickMarkPublished(item)}
                      >
                        <span>
                          {item.status === 'published'
                            ? 'Riporta Pronto'
                            : 'Segna pubblicato'}
                        </span>
                      </UiButton>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleDeletePost(item.id)}
                        aria-label={`Elimina ${item.seoTitle}`}
                        className="inline-flex items-center gap-1 rounded-[8px] border-2 border-[var(--cs-border)] bg-[var(--cs-danger-bg)] px-2.5 py-1.5 text-xs font-bold text-[var(--cs-danger-ink)] cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Native <dialog> Zoom Modal for 1000x1500 Pin Preview */}
      <ModalDialog
        open={zoomOpen && Boolean(activePost?.previewDataUrl)}
        title={activePost?.seoTitle || 'Anteprima Pin 1000×1500'}
        size="wide"
        onRequestClose={() => setZoomOpen(false)}
      >
        <div className="p-4 flex flex-col items-center gap-4">
          {activePost?.previewDataUrl ? (
            <img
              src={activePost.previewDataUrl}
              alt={activePost.seoTitle}
              className="max-h-[75dvh] w-auto rounded-[12px] border-[3px] border-[var(--cs-border)] bg-[var(--cs-bg)] object-contain"
            />
          ) : null}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <UiButton
              variant="primary"
              size="compact"
              onClick={() => void handleDownloadPin()}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Scarica Pin (1000×1500)</span>
            </UiButton>
            <a
              href={PINTEREST_CREATE_PIN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="cs-btn cs-btn-yellow cs-btn-compact"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              <span>Apri Pinterest (Crea Pin)</span>
            </a>
          </div>
        </div>
      </ModalDialog>
    </section>
  );
}
