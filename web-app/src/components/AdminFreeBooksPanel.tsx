import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Eye,
  EyeOff,
  ImagePlus,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  FREE_BOOK_ACCENT_TONES,
  MAX_FREE_BOOK_PAGES,
} from '../../../shared/config/index.ts';
import { ORDER_CONFIG } from '../config/orderConfig';
import { SITE_TEMPLATE } from '../config/siteTemplate';
import { BOOK_THEMES, type ThemeId } from '../data/themes';
import { useAuth } from '../modules/auth';
import {
  freeBooksClient,
  type AdminFreeBookSourceItem,
  type AdminFreeBookSourcesResponse,
  type AdminTransformPhotoPreviewResponse,
  type ColoringAgeGroup,
  type ColoringStyleMode,
  type FreeBookAccentTone,
  type FreeBookAdminDto,
  type ProviderId,
} from '../modules/free-books';
import {
  validateSinglePhotoFile,
  type ValidatedPhoto,
} from '../modules/media-validation';
import { UiBadge, UiButton, UiCard, UiChip, UiFileButton } from './ui';

type SourceTabMode = 'ready' | 'photo_source' | 'device';

const ACCENT_TONE_LABELS: Record<FreeBookAccentTone, string> = {
  yellow: 'Giallo',
  mint: 'Menta',
  pink: 'Rosa',
  lavender: 'Lavanda',
  sky: 'Cielo',
};

const ACCENT_TONE_SWATCH: Record<FreeBookAccentTone, string> = {
  yellow: 'bg-[var(--cs-yellow)]',
  mint: 'bg-[var(--cs-mint)]',
  pink: 'bg-[var(--cs-pink)]',
  lavender: 'bg-[var(--cs-lavender)]',
  sky: 'bg-[var(--cs-sky)]',
};

export function AdminFreeBooksPanel() {
  const {
    isAdmin,
    idToken,
    promptVersions,
    activePromptVersion,
    providers,
    refreshIdToken,
  } = useAuth();

  const idTokenRef = useRef<string | null>(idToken);
  idTokenRef.current = idToken;
  const getFreshToken = useCallback(async () => {
    return (await refreshIdToken(false)) ?? idTokenRef.current;
  }, [refreshIdToken]);

  const [books, setBooks] = useState<FreeBookAdminDto[]>([]);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [sources, setSources] = useState<AdminFreeBookSourcesResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Create book form state
  const [showNewBookForm, setShowNewBookForm] = useState(false);
  const [newBookTitle, setNewBookTitle] = useState('');
  const [newBookDesc, setNewBookDesc] = useState('');
  const [newBookTone, setNewBookTone] = useState<FreeBookAccentTone>('mint');

  // Edit active book metadata state
  const [editBookTitle, setEditBookTitle] = useState('');
  const [editBookDesc, setEditBookDesc] = useState('');
  const [editBookTone, setEditBookTone] = useState<FreeBookAccentTone>('yellow');
  const [confirmDeleteBookId, setConfirmDeleteBookId] = useState<string | null>(
    null
  );

  // Inline page rename state
  const [renamingPageId, setRenamingPageId] = useState<string | null>(null);
  const [renamingPageTitle, setRenamingPageTitle] = useState('');

  // Add page workflow state
  const [sourceTab, setSourceTab] = useState<SourceTabMode>('ready');
  const [readyGroupFilter, setReadyGroupFilter] = useState<string>('ALL');
  const [photoGroupFilter, setPhotoGroupFilter] = useState<string>('ALL');
  const [selectedReadySource, setSelectedReadySource] =
    useState<AdminFreeBookSourceItem | null>(null);
  const [selectedPhotoSource, setSelectedPhotoSource] =
    useState<AdminFreeBookSourceItem | null>(null);

  const [devicePhoto, setDevicePhoto] = useState<ValidatedPhoto | null>(null);
  const [deviceIsAlreadyDrawing, setDeviceIsAlreadyDrawing] = useState(false);

  // AI Transform parameters
  const [aiMode, setAiMode] = useState<ColoringStyleMode>('creativa');
  const [aiThemeId, setAiThemeId] = useState<ThemeId>('dinosauri');
  const [aiAgeGroup, setAiAgeGroup] = useState<ColoringAgeGroup>('3-4');
  const [aiPromptVersion, setAiPromptVersion] = useState('');
  const [aiProviderId, setAiProviderId] = useState<ProviderId | ''>('');
  const [transformedPreview, setTransformedPreview] =
    useState<AdminTransformPhotoPreviewResponse | null>(null);

  // Final page save fields
  const [pageTitleInput, setPageTitleInput] = useState('');
  const [setAsCover, setSetAsCover] = useState(false);

  const devicePhotoRef = useRef<ValidatedPhoto | null>(null);
  devicePhotoRef.current = devicePhoto;

  useEffect(() => {
    return () => {
      if (devicePhotoRef.current) {
        URL.revokeObjectURL(devicePhotoRef.current.previewUrl);
      }
    };
  }, []);

  useEffect(() => {
    if (activePromptVersion && !aiPromptVersion) {
      setAiPromptVersion(activePromptVersion);
    }
    const defProvider = providers.find((p) => p.isDefault);
    if (defProvider && !aiProviderId) {
      setAiProviderId(defProvider.id);
    }
  }, [activePromptVersion, aiPromptVersion, providers, aiProviderId]);

  const loadAll = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const token = await getFreshToken();
      const [bookList, sourceList] = await Promise.all([
        freeBooksClient.listAdminBooks(token),
        freeBooksClient.listAdminSources(token),
      ]);
      setBooks(bookList);
      setSources(sourceList);
      setSelectedBookId((prev) => {
        if (prev && bookList.some((b) => b.id === prev)) return prev;
        return bookList[0]?.id ?? null;
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Impossibile caricare i libri gratuiti.'
      );
    } finally {
      setLoading(false);
    }
  }, [getFreshToken, isAdmin]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activeBook =
    books.find((b) => b.id === selectedBookId) ?? books[0] ?? null;

  useEffect(() => {
    if (!activeBook) return;
    setEditBookTitle(activeBook.title);
    setEditBookDesc(activeBook.description);
    setEditBookTone(activeBook.accentTone);
    setConfirmDeleteBookId(null);
    setRenamingPageId(null);
  }, [activeBook]);

  const syncUpdatedBook = (updated: FreeBookAdminDto) => {
    setBooks((prev) =>
      prev
        .map((b) => (b.id === updated.id ? updated : b))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAtMs - b.createdAtMs)
    );
  };

  const handleCreateBook = async (event: FormEvent) => {
    event.preventDefault();
    if (!newBookTitle.trim() || busyKey) return;
    setBusyKey('create-book');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const token = await getFreshToken();
      const created = await freeBooksClient.createBook(
        {
          title: newBookTitle.trim(),
          description: newBookDesc.trim(),
          accentTone: newBookTone,
          published: false,
        },
        token
      );
      setBooks((prev) => [...prev, created]);
      setSelectedBookId(created.id);
      setNewBookTitle('');
      setNewBookDesc('');
      setShowNewBookForm(false);
      setStatusMessage(
        `Libro «${created.title}» creato come bozza. Aggiungi 4 pagine e poi pubblicalo!`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore creazione libro.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveBookDetails = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeBook || busyKey) return;
    setBusyKey('save-book-meta');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const token = await getFreshToken();
      const updated = await freeBooksClient.updateBook(
        activeBook.id,
        {
          title: editBookTitle.trim(),
          description: editBookDesc.trim(),
          accentTone: editBookTone,
        },
        token
      );
      syncUpdatedBook(updated);
      setStatusMessage('Dettagli libro salvati.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Impossibile salvare il libro.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleTogglePublished = async (book: FreeBookAdminDto) => {
    if (busyKey) return;
    setBusyKey(`publish:${book.id}`);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const token = await getFreshToken();
      const updated = await freeBooksClient.updateBook(
        book.id,
        { published: !book.published },
        token
      );
      syncUpdatedBook(updated);
      setStatusMessage(
        updated.published
          ? `Libro «${updated.title}» pubblicato sulla landing page!`
          : `Libro «${updated.title}» riportato in bozza.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Impossibile cambiare visibilità.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteBook = async (book: FreeBookAdminDto) => {
    if (busyKey) return;
    setBusyKey(`delete-book:${book.id}`);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const token = await getFreshToken();
      await freeBooksClient.deleteBook(book.id, token);
      const remaining = books.filter((b) => b.id !== book.id);
      setBooks(remaining);
      setSelectedBookId(remaining[0]?.id ?? null);
      setConfirmDeleteBookId(null);
      setStatusMessage(`Libro «${book.title}» eliminato.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Impossibile eliminare il libro.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleMoveBook = async (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (busyKey || targetIdx < 0 || targetIdx >= books.length) return;
    const current = books[idx];
    const neighbor = books[targetIdx];
    setBusyKey(`move-book:${current.id}`);
    setErrorMessage(null);
    try {
      const token = await getFreshToken();
      const nextSortA = targetIdx;
      const nextSortB = idx;
      const [uA, uB] = await Promise.all([
        freeBooksClient.updateBook(current.id, { sortOrder: nextSortA }, token),
        freeBooksClient.updateBook(neighbor.id, { sortOrder: nextSortB }, token),
      ]);
      syncUpdatedBook(uA);
      syncUpdatedBook(uB);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Impossibile riordinare i libri.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleMovePage = async (pageIdx: number, direction: -1 | 1) => {
    if (!activeBook || busyKey) return;
    const targetIdx = pageIdx + direction;
    if (targetIdx < 0 || targetIdx >= activeBook.pages.length) return;
    const ids = activeBook.pages.map((p) => p.id);
    const [moved] = ids.splice(pageIdx, 1);
    ids.splice(targetIdx, 0, moved);

    setBusyKey(`move-page:${moved}`);
    setErrorMessage(null);
    try {
      const token = await getFreshToken();
      const updated = await freeBooksClient.updateBook(
        activeBook.id,
        { pageOrderIds: ids },
        token
      );
      syncUpdatedBook(updated);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Impossibile spostare la pagina.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleSetCover = async (pageId: string) => {
    if (!activeBook || busyKey) return;
    setBusyKey(`cover:${pageId}`);
    setErrorMessage(null);
    try {
      const token = await getFreshToken();
      const updated = await freeBooksClient.updateBook(
        activeBook.id,
        { coverPageId: pageId },
        token
      );
      syncUpdatedBook(updated);
      setStatusMessage('Copertina del libro aggiornata.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Impossibile impostare la copertina.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleRenamePage = async (pageId: string) => {
    if (!activeBook || busyKey || !renamingPageTitle.trim()) return;
    setBusyKey(`rename-page:${pageId}`);
    setErrorMessage(null);
    try {
      const token = await getFreshToken();
      const updated = await freeBooksClient.updatePage(
        activeBook.id,
        pageId,
        { title: renamingPageTitle.trim() },
        token
      );
      syncUpdatedBook(updated);
      setRenamingPageId(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Impossibile rinominare la pagina.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeletePage = async (pageId: string) => {
    if (!activeBook || busyKey) return;
    setBusyKey(`delete-page:${pageId}`);
    setErrorMessage(null);
    try {
      const token = await getFreshToken();
      const updated = await freeBooksClient.deletePage(
        activeBook.id,
        pageId,
        token
      );
      syncUpdatedBook(updated);
      setStatusMessage('Pagina rimossa dal libro.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Impossibile rimuovere la pagina.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeviceFileSelect = async (file: File) => {
    setErrorMessage(null);
    setTransformedPreview(null);
    const { accepted, rejected } = await validateSinglePhotoFile(file);
    if (rejected || !accepted) {
      setErrorMessage(rejected?.reason ?? 'Immagine non valida.');
      return;
    }
    if (devicePhotoRef.current) {
      URL.revokeObjectURL(devicePhotoRef.current.previewUrl);
    }
    setDevicePhoto(accepted);
    setPageTitleInput(file.name.replace(/\.[^.]+$/, ''));
  };

  const handleTransformWithAi = async () => {
    if (busyKey) return;
    if (sourceTab === 'photo_source' && !selectedPhotoSource) {
      setErrorMessage('Seleziona prima una foto dal dataset o dagli esempi.');
      return;
    }
    if (sourceTab === 'device' && !devicePhoto) {
      setErrorMessage('Carica prima una foto dal tuo dispositivo.');
      return;
    }

    setBusyKey('transform-ai');
    setErrorMessage(null);
    setStatusMessage(null);
    setTransformedPreview(null);
    try {
      const token = await getFreshToken();
      const res = await freeBooksClient.transformPhoto(
        {
          file: sourceTab === 'device' ? devicePhoto?.file : undefined,
          sourceId:
            sourceTab === 'photo_source'
              ? selectedPhotoSource?.sourceId
              : undefined,
          mode: aiMode,
          themeId: aiMode === 'creativa' ? aiThemeId : undefined,
          ageGroup: aiMode === 'creativa' ? aiAgeGroup : undefined,
          providerId: aiProviderId || undefined,
          promptVersion: aiPromptVersion || undefined,
        },
        token
      );
      setTransformedPreview(res);
      if (!pageTitleInput.trim()) {
        const baseLabel =
          sourceTab === 'photo_source'
            ? selectedPhotoSource?.label
            : devicePhoto?.name.replace(/\.[^.]+$/, '');
        setPageTitleInput(baseLabel || 'Nuovo disegno da colorare');
      }
      setStatusMessage(
        `Disegno generato con ${res.model} ($${res.estimatedCostUsd.toFixed(4)}). Controlla l’anteprima e salvalo nel libro!`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Errore durante la trasformazione AI.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveReadyDrawing = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeBook || !selectedReadySource || busyKey) return;
    setBusyKey('save-page');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const token = await getFreshToken();
      const updated = await freeBooksClient.addPageToBook(
        activeBook.id,
        {
          title: pageTitleInput.trim() || selectedReadySource.label,
          sourceId: selectedReadySource.sourceId,
          setAsCover,
        },
        token
      );
      syncUpdatedBook(updated);
      setSelectedReadySource(null);
      setPageTitleInput('');
      setSetAsCover(false);
      setStatusMessage('Disegno aggiunto al libro!');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore salvataggio pagina.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveTransformedOrDevicePage = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeBook || busyKey) return;

    const directUpload = sourceTab === 'device' && deviceIsAlreadyDrawing;
    if (directUpload && !devicePhoto) {
      setErrorMessage('Carica prima il file del disegno.');
      return;
    }
    if (!directUpload && !transformedPreview) {
      setErrorMessage('Esegui prima la trasformazione AI per vedere l’anteprima.');
      return;
    }

    setBusyKey('save-page');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const token = await getFreshToken();
      const updated = await freeBooksClient.addPageToBook(
        activeBook.id,
        directUpload
          ? {
              title:
                pageTitleInput.trim() ||
                devicePhoto!.name.replace(/\.[^.]+$/, ''),
              drawingFile: devicePhoto!.file,
              mode: aiMode,
              themeId: aiMode === 'creativa' ? aiThemeId : undefined,
              ageGroup: aiMode === 'creativa' ? aiAgeGroup : undefined,
              setAsCover,
            }
          : {
              title: pageTitleInput.trim() || 'Nuovo disegno',
              drawingDataUrl: transformedPreview!.drawingDataUrl,
              mode: transformedPreview!.mode,
              themeId: transformedPreview!.themeId,
              ageGroup: transformedPreview!.ageGroup,
              setAsCover,
            },
        token
      );
      syncUpdatedBook(updated);
      setTransformedPreview(null);
      setSelectedPhotoSource(null);
      if (devicePhotoRef.current) {
        URL.revokeObjectURL(devicePhotoRef.current.previewUrl);
        setDevicePhoto(null);
      }
      setPageTitleInput('');
      setSetAsCover(false);
      setStatusMessage('Nuova pagina salvata su Firestore nel libro!');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore salvataggio pagina.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const readyGroups = useMemo(() => {
    if (!sources) return [];
    return Array.from(new Set(sources.readyDrawings.map((i) => i.groupLabel)));
  }, [sources]);

  const photoGroups = useMemo(() => {
    if (!sources) return [];
    return Array.from(
      new Set(sources.transformablePhotos.map((i) => i.groupLabel))
    );
  }, [sources]);

  const filteredReadyDrawings = useMemo(() => {
    if (!sources) return [];
    if (readyGroupFilter === 'ALL') return sources.readyDrawings;
    return sources.readyDrawings.filter(
      (i) => i.groupLabel === readyGroupFilter
    );
  }, [readyGroupFilter, sources]);

  const filteredTransformablePhotos = useMemo(() => {
    if (!sources) return [];
    if (photoGroupFilter === 'ALL') return sources.transformablePhotos;
    return sources.transformablePhotos.filter(
      (i) => i.groupLabel === photoGroupFilter
    );
  }, [photoGroupFilter, sources]);

  const renderAiControls = () => (
    <div className="space-y-3 rounded-[12px] border-2 border-[var(--cs-border)] bg-white p-3.5">
      <fieldset className="border-0 p-0 m-0 space-y-1.5">
        <legend className="text-xs font-bold uppercase tracking-wide text-[var(--cs-ink-muted)]">
          Modalità trasformazione
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {SITE_TEMPLATE.creator.modeOptions.map((opt) => (
            <UiChip
              key={opt.id}
              pressed={aiMode === opt.id}
              subtitle={opt.description}
              onClick={() => setAiMode(opt.id)}
            >
              {opt.label}
            </UiChip>
          ))}
        </div>
      </fieldset>

      {aiMode === 'creativa' ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <fieldset className="border-0 p-0 m-0 space-y-1.5">
            <legend className="text-xs font-bold uppercase tracking-wide text-[var(--cs-ink-muted)]">
              Tema
            </legend>
            <div className="grid grid-cols-2 gap-1.5">
              {BOOK_THEMES.map((theme) => (
                <UiChip
                  key={theme.id}
                  pressed={aiThemeId === theme.id}
                  onClick={() => setAiThemeId(theme.id)}
                >
                  {theme.name}
                </UiChip>
              ))}
            </div>
          </fieldset>

          <fieldset className="border-0 p-0 m-0 space-y-1.5">
            <legend className="text-xs font-bold uppercase tracking-wide text-[var(--cs-ink-muted)]">
              Fascia d’età
            </legend>
            <div className="grid grid-cols-4 gap-1.5">
              {SITE_TEMPLATE.creator.ageOptions.map((age) => (
                <UiChip
                  key={age.id}
                  centered
                  pressed={aiAgeGroup === age.id}
                  onClick={() => setAiAgeGroup(age.id)}
                >
                  {age.label}
                </UiChip>
              ))}
            </div>
          </fieldset>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="block space-y-1">
          <span className="text-xs font-bold">Versione prompt</span>
          <select
            value={aiPromptVersion}
            onChange={(e) => setAiPromptVersion(e.target.value)}
            className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-2.5 py-2 text-sm font-bold"
          >
            {promptVersions.map((v) => (
              <option key={v} value={v}>
                {v}
                {v === activePromptVersion ? ' (attiva)' : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-bold">Provider AI</span>
          <select
            value={aiProviderId}
            onChange={(e) => setAiProviderId(e.target.value as ProviderId)}
            className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-2.5 py-2 text-sm font-bold"
          >
            {providers.map((p) => (
              <option key={p.id} value={p.id} disabled={!p.configured}>
                {p.label} · {p.model}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {statusMessage ? (
        <UiCard tone="mint" className="!p-3 text-sm font-bold" role="status">
          {statusMessage}
        </UiCard>
      ) : null}

      {errorMessage ? (
        <UiCard tone="danger" className="!p-3 text-sm font-bold" role="alert">
          {errorMessage}
        </UiCard>
      ) : null}

      {/* Top Row: Books Selector + Create New Book */}
      <UiCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
              <span>Libri Tematici Free ({books.length})</span>
            </h2>
            <p className="text-xs text-[var(--cs-ink-muted)]">
              Ogni libro raccoglie idealmente 4 pagine da colorare ed è salvato su Firestore Free Tier.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <UiButton
              variant="secondary"
              size="compact"
              disabled={loading || Boolean(busyKey)}
              onClick={() => void loadAll()}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Aggiorna</span>
            </UiButton>
            <UiButton
              variant="mint"
              size="compact"
              onClick={() => setShowNewBookForm((v) => !v)}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Nuovo libro</span>
            </UiButton>
          </div>
        </div>

        {showNewBookForm ? (
          <form
            aria-labelledby="new-book-heading"
            onSubmit={(e) => void handleCreateBook(e)}
            className="rounded-[12px] border-[3px] border-[var(--cs-border)] bg-[var(--cs-bg)]/60 p-4 space-y-3"
          >
            <h3 id="new-book-heading" className="text-base font-bold">
              Crea un nuovo libro tematico gratuito
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="new-book-title" className="block text-xs font-bold">
                  Titolo libro *
                </label>
                <input
                  id="new-book-title"
                  name="title"
                  type="text"
                  required
                  maxLength={80}
                  placeholder="es. Dinosauri da colorare"
                  value={newBookTitle}
                  onChange={(e) => setNewBookTitle(e.target.value)}
                  className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-3 py-2 text-base font-bold"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="new-book-desc" className="block text-xs font-bold">
                  Breve descrizione
                </label>
                <input
                  id="new-book-desc"
                  name="description"
                  type="text"
                  maxLength={240}
                  placeholder="4 disegni pronti da stampare in A4"
                  value={newBookDesc}
                  onChange={(e) => setNewBookDesc(e.target.value)}
                  className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-3 py-2 text-base"
                />
              </div>
            </div>

            <fieldset className="border-0 p-0 m-0 space-y-1.5">
              <legend className="text-xs font-bold">Colore copertina</legend>
              <div className="flex flex-wrap gap-2">
                {FREE_BOOK_ACCENT_TONES.map((tone) => (
                  <UiChip
                    key={tone}
                    pressed={newBookTone === tone}
                    onClick={() => setNewBookTone(tone)}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className={`inline-block h-3.5 w-3.5 rounded-full border border-[var(--cs-border)] ${ACCENT_TONE_SWATCH[tone]}`}
                      />
                      <span>{ACCENT_TONE_LABELS[tone]}</span>
                    </span>
                  </UiChip>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-wrap items-center gap-2">
              <UiButton
                type="submit"
                variant="mint"
                size="compact"
                disabled={busyKey === 'create-book'}
              >
                {busyKey === 'create-book' ? 'Creazione…' : 'Crea libro (bozza)'}
              </UiButton>
              <UiButton
                variant="secondary"
                size="compact"
                onClick={() => setShowNewBookForm(false)}
              >
                Annulla
              </UiButton>
            </div>
          </form>
        ) : null}

        {loading ? (
          <p className="text-sm text-[var(--cs-ink-muted)] font-bold">
            Caricamento libri…
          </p>
        ) : books.length === 0 ? (
          <p className="text-sm text-[var(--cs-ink-muted)]">
            Nessun libro presente. Clicca «Nuovo libro» per iniziare.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {books.map((book, idx) => {
              const isSelected = activeBook?.id === book.id;
              return (
                <div
                  key={book.id}
                  className={`flex flex-col justify-between gap-2 rounded-[12px] border-[3px] border-[var(--cs-border)] p-3 ${
                    isSelected
                      ? `${ACCENT_TONE_SWATCH[book.accentTone]} ring-2 ring-[var(--cs-border)] ring-offset-2`
                      : 'bg-white shadow-[3px_3px_0_var(--cs-border)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedBookId(book.id)}
                    className="w-full text-left flex items-start gap-3 cursor-pointer"
                  >
                    <span className="h-16 w-12 shrink-0 overflow-hidden rounded-[6px] border-2 border-[var(--cs-border)] bg-white">
                      {book.coverPreviewDataUrl ? (
                        <img
                          src={book.coverPreviewDataUrl}
                          alt=""
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <span className="grid h-full w-full place-items-center text-[var(--cs-ink-muted)]">
                          <BookOpen className="h-4 w-4" aria-hidden="true" />
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <UiBadge tone={book.published ? 'mint' : 'white'}>
                          {book.published ? 'Pubblicato' : 'Bozza'}
                        </UiBadge>
                        <UiBadge tone="white" className="font-mono-num">
                          {book.pages.length}/{book.targetPages} pag.
                        </UiBadge>
                      </span>
                      <span className="block font-bold text-sm leading-snug truncate">
                        {book.title}
                      </span>
                    </span>
                  </button>

                  {books.length > 1 ? (
                    <div className="flex items-center justify-end gap-1 pt-1 border-t border-[var(--cs-border)]/15">
                      <button
                        type="button"
                        disabled={idx === 0 || Boolean(busyKey)}
                        aria-label={`Sposta ${book.title} prima`}
                        onClick={() => void handleMoveBook(idx, -1)}
                        className="rounded-[6px] border border-[var(--cs-border)] bg-white px-2 py-0.5 text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === books.length - 1 || Boolean(busyKey)}
                        aria-label={`Sposta ${book.title} dopo`}
                        onClick={() => void handleMoveBook(idx, 1)}
                        className="rounded-[6px] border border-[var(--cs-border)] bg-white px-2 py-0.5 text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </UiCard>

      {activeBook ? (
        <>
          {/* Selected Book Editor */}
          <UiCard className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b-2 border-[var(--cs-border)]/15 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <UiBadge tone={activeBook.published ? 'mint' : 'yellow'}>
                    {activeBook.published
                      ? 'Visibile a tutti sulla Landing'
                      : 'Bozza (solo Admin)'}
                  </UiBadge>
                  <UiBadge tone="white" className="font-mono-num">
                    {activeBook.pages.length} su {activeBook.targetPages} pagine
                  </UiBadge>
                </div>
                <h3 className="mt-1 text-xl font-bold">{activeBook.title}</h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <UiButton
                  variant={activeBook.published ? 'secondary' : 'mint'}
                  size="compact"
                  disabled={Boolean(busyKey)}
                  onClick={() => void handleTogglePublished(activeBook)}
                >
                  {activeBook.published ? (
                    <>
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                      <span>Metti in bozza</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      <span>Pubblica sulla Landing</span>
                    </>
                  )}
                </UiButton>

                {confirmDeleteBookId === activeBook.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() => void handleDeleteBook(activeBook)}
                      className="rounded-[8px] border-2 border-[var(--cs-border)] bg-[var(--cs-danger-bg)] px-3 py-2 text-xs font-bold text-[var(--cs-danger-ink)] cursor-pointer"
                    >
                      Conferma elimina
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteBookId(null)}
                      className="rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-2.5 py-2 text-xs font-bold cursor-pointer"
                    >
                      Annulla
                    </button>
                  </div>
                ) : (
                  <UiButton
                    variant="secondary"
                    size="compact"
                    disabled={Boolean(busyKey)}
                    onClick={() => setConfirmDeleteBookId(activeBook.id)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>Elimina libro</span>
                  </UiButton>
                )}
              </div>
            </div>

            <form
              aria-labelledby="edit-book-details-heading"
              onSubmit={(e) => void handleSaveBookDetails(e)}
              className="space-y-3"
            >
              <h4 id="edit-book-details-heading" className="text-sm font-bold">
                Impostazioni copertina e testi del libro
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="edit-book-title" className="block text-xs font-bold">
                    Titolo *
                  </label>
                  <input
                    id="edit-book-title"
                    type="text"
                    required
                    maxLength={80}
                    value={editBookTitle}
                    onChange={(e) => setEditBookTitle(e.target.value)}
                    className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-3 py-2 text-base font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="edit-book-desc" className="block text-xs font-bold">
                    Descrizione pubblica
                  </label>
                  <input
                    id="edit-book-desc"
                    type="text"
                    maxLength={240}
                    value={editBookDesc}
                    onChange={(e) => setEditBookDesc(e.target.value)}
                    className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-3 py-2 text-base"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-end justify-between gap-3">
                <fieldset className="border-0 p-0 m-0 space-y-1">
                  <legend className="text-xs font-bold">Colore copertina</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {FREE_BOOK_ACCENT_TONES.map((tone) => (
                      <UiChip
                        key={tone}
                        pressed={editBookTone === tone}
                        onClick={() => setEditBookTone(tone)}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className={`inline-block h-3 w-3 rounded-full border border-[var(--cs-border)] ${ACCENT_TONE_SWATCH[tone]}`}
                          />
                          <span>{ACCENT_TONE_LABELS[tone]}</span>
                        </span>
                      </UiChip>
                    ))}
                  </div>
                </fieldset>

                <UiButton
                  type="submit"
                  variant="yellow"
                  size="compact"
                  disabled={busyKey === 'save-book-meta'}
                >
                  {busyKey === 'save-book-meta' ? 'Salvo…' : 'Salva dettagli'}
                </UiButton>
              </div>
            </form>

            {/* Current Pages Grid */}
            <div className="space-y-3 pt-2 border-t-2 border-[var(--cs-border)]/15">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold">
                  Pagine attuali ({activeBook.pages.length}/{MAX_FREE_BOOK_PAGES} max)
                </h4>
              </div>

              {activeBook.pages.length === 0 ? (
                <UiCard tone="yellow" className="!p-4 text-sm font-bold">
                  Questo libro è ancora vuoto. Usa il riquadro qui sotto per aggiungere 4 disegni da colorare.
                </UiCard>
              ) : (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {activeBook.pages.map((page, idx) => {
                    const isCover = activeBook.coverPageId === page.id;
                    const isRenaming = renamingPageId === page.id;
                    return (
                      <div
                        key={page.id}
                        className="flex flex-col justify-between gap-2 rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-bg)]/50 p-2.5"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-1">
                            <span className="rounded-[6px] border border-[var(--cs-border)] bg-white px-1.5 py-0.5 text-[11px] font-bold font-mono-num">
                              #{idx + 1}
                            </span>
                            {isCover ? (
                              <UiBadge tone="mint" className="!text-[10px] !py-0 !px-1.5">
                                Copertina
                              </UiBadge>
                            ) : (
                              <button
                                type="button"
                                disabled={Boolean(busyKey)}
                                onClick={() => void handleSetCover(page.id)}
                                className="inline-flex items-center gap-0.5 rounded-[6px] border border-[var(--cs-border)] bg-white px-1.5 py-0.5 text-[10px] font-bold hover:bg-[var(--cs-yellow)] cursor-pointer"
                              >
                                <Star className="h-3 w-3" aria-hidden="true" />
                                <span>Usa copertina</span>
                              </button>
                            )}
                          </div>

                          <div className="aspect-[1/1.414] overflow-hidden rounded-[6px] border-2 border-[var(--cs-border)] bg-white">
                            <img
                              src={page.previewDataUrl}
                              alt={page.title}
                              className="h-full w-full object-contain p-1"
                            />
                          </div>

                          {isRenaming ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={renamingPageTitle}
                                onChange={(e) =>
                                  setRenamingPageTitle(e.target.value)
                                }
                                aria-label="Nuovo titolo pagina"
                                className="min-w-0 flex-1 rounded-[6px] border border-[var(--cs-border)] bg-white px-1.5 py-1 text-xs font-bold"
                              />
                              <button
                                type="button"
                                onClick={() => void handleRenamePage(page.id)}
                                className="rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-mint)] px-2 py-1 text-xs font-bold cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingPageId(page.id);
                                setRenamingPageTitle(page.title);
                              }}
                              title="Clicca per rinominare"
                              className="w-full text-left text-xs font-bold leading-snug hover:underline cursor-pointer line-clamp-2"
                            >
                              {page.title}
                            </button>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-1 pt-1 border-t border-[var(--cs-border)]/15">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0 || Boolean(busyKey)}
                              aria-label="Sposta pagina prima"
                              onClick={() => void handleMovePage(idx, -1)}
                              className="rounded-[6px] border border-[var(--cs-border)] bg-white p-1 disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                idx === activeBook.pages.length - 1 ||
                                Boolean(busyKey)
                              }
                              aria-label="Sposta pagina dopo"
                              onClick={() => void handleMovePage(idx, 1)}
                              className="rounded-[6px] border border-[var(--cs-border)] bg-white p-1 disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={Boolean(busyKey)}
                            aria-label={`Rimuovi ${page.title}`}
                            onClick={() => void handleDeletePage(page.id)}
                            className="rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-danger-bg)] p-1 text-[var(--cs-danger-ink)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </UiCard>

          {/* Add Page Workbench */}
          <UiCard className="space-y-4">
            <div className="space-y-1">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <ImagePlus className="h-5 w-5" aria-hidden="true" />
                <span>Aggiungi pagina a «{activeBook.title}»</span>
              </h3>
              <p className="text-xs text-[var(--cs-ink-muted)]">
                Scegli un disegno già pronto (esempi app / Prompt Lab), oppure trasforma una foto da dataset/dispositivo con AI e salvala su Firestore.
              </p>
            </div>

            {activeBook.pages.length >= MAX_FREE_BOOK_PAGES ? (
              <UiCard tone="yellow" className="!p-3 text-sm font-bold">
                Questo libro ha già raggiunto il limite di {MAX_FREE_BOOK_PAGES} pagine. Rimuovi una pagina o crea un nuovo libro.
              </UiCard>
            ) : (
              <>
                <div
                  role="tablist"
                  aria-label="Sorgente nuova pagina"
                  className="flex flex-wrap gap-2"
                >
                  {(
                    [
                      {
                        id: 'ready',
                        label: `Disegni già pronti (${sources?.readyDrawings.length ?? 0})`,
                      },
                      {
                        id: 'photo_source',
                        label: `Da Dataset / Foto Esempio (${sources?.transformablePhotos.length ?? 0})`,
                      },
                      {
                        id: 'device',
                        label: 'Carica dal dispositivo',
                      },
                    ] as const
                  ).map((tab) => {
                    const isSelected = sourceTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => {
                          setSourceTab(tab.id);
                          setTransformedPreview(null);
                          setErrorMessage(null);
                        }}
                        className={`rounded-[10px] border-2 border-[var(--cs-border)] px-3 py-2 text-xs sm:text-sm font-bold cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--cs-mint)]'
                            : 'bg-white hover:bg-[var(--cs-yellow)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* TAB 1: Ready Drawings ($0 AI cost) */}
                {sourceTab === 'ready' ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor="ready-filter" className="text-xs font-bold">
                        Raccolta:
                      </label>
                      <select
                        id="ready-filter"
                        value={readyGroupFilter}
                        onChange={(e) => setReadyGroupFilter(e.target.value)}
                        className="rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-2.5 py-1.5 text-xs font-bold"
                      >
                        <option value="ALL">
                          Tutte ({sources?.readyDrawings.length ?? 0})
                        </option>
                        {readyGroups.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6 max-h-[340px] overflow-y-auto pr-1">
                      {filteredReadyDrawings.map((item) => {
                        const selected =
                          selectedReadySource?.sourceId === item.sourceId;
                        return (
                          <button
                            key={item.sourceId}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              setSelectedReadySource(item);
                              setPageTitleInput(item.label);
                            }}
                            className={`flex flex-col gap-1.5 rounded-[10px] border-2 border-[var(--cs-border)] p-2 text-left cursor-pointer ${
                              selected
                                ? 'bg-[var(--cs-mint)] ring-2 ring-[var(--cs-border)]'
                                : 'bg-white hover:bg-[var(--cs-bg)]'
                            }`}
                          >
                            <span className="aspect-[1/1.3] w-full overflow-hidden rounded-[6px] border border-[var(--cs-border)] bg-white">
                              {item.previewDataUrl ? (
                                <img
                                  src={item.previewDataUrl}
                                  alt={item.label}
                                  className="h-full w-full object-contain"
                                />
                              ) : null}
                            </span>
                            <span className="text-[11px] font-bold leading-tight line-clamp-2">
                              {item.label}
                            </span>
                            <span className="text-[10px] text-[var(--cs-ink-muted)] truncate">
                              {item.groupLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {selectedReadySource ? (
                      <form
                        onSubmit={(e) => void handleSaveReadyDrawing(e)}
                        className="rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-sky)]/50 p-3.5 space-y-3"
                      >
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
                          <div className="space-y-1">
                            <label
                              htmlFor="ready-page-title"
                              className="block text-xs font-bold"
                            >
                              Titolo mostrato nel libro *
                            </label>
                            <input
                              id="ready-page-title"
                              type="text"
                              required
                              maxLength={80}
                              value={pageTitleInput}
                              onChange={(e) => setPageTitleInput(e.target.value)}
                              className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-3 py-2 text-base font-bold"
                            />
                          </div>

                          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer pb-2">
                            <input
                              type="checkbox"
                              checked={setAsCover}
                              onChange={(e) => setSetAsCover(e.target.checked)}
                              className="h-5 w-5 accent-[var(--cs-ink)]"
                            />
                            <span>Imposta anche come copertina del libro</span>
                          </label>
                        </div>

                        <UiButton
                          type="submit"
                          variant="mint"
                          size="compact"
                          disabled={busyKey === 'save-page'}
                        >
                          {busyKey === 'save-page'
                            ? 'Salvo nel libro…'
                            : 'Aggiungi disegno al libro'}
                        </UiButton>
                      </form>
                    ) : null}
                  </div>
                ) : null}

                {/* TAB 2: Photo from Dataset / App Examples -> AI Transform */}
                {sourceTab === 'photo_source' ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor="photo-filter" className="text-xs font-bold">
                        Raccolta foto:
                      </label>
                      <select
                        id="photo-filter"
                        value={photoGroupFilter}
                        onChange={(e) => setPhotoGroupFilter(e.target.value)}
                        className="rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-2.5 py-1.5 text-xs font-bold"
                      >
                        <option value="ALL">
                          Tutte ({sources?.transformablePhotos.length ?? 0})
                        </option>
                        {photoGroups.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6 max-h-[300px] overflow-y-auto pr-1">
                      {filteredTransformablePhotos.map((item) => {
                        const selected =
                          selectedPhotoSource?.sourceId === item.sourceId;
                        return (
                          <button
                            key={item.sourceId}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              setSelectedPhotoSource(item);
                              setTransformedPreview(null);
                              setPageTitleInput(
                                item.label.replace(/\.[^.]+$/, '')
                              );
                            }}
                            className={`flex flex-col gap-1.5 rounded-[10px] border-2 border-[var(--cs-border)] p-2 text-left cursor-pointer ${
                              selected
                                ? 'bg-[var(--cs-yellow)] ring-2 ring-[var(--cs-border)]'
                                : 'bg-white hover:bg-[var(--cs-bg)]'
                            }`}
                          >
                            <span className="aspect-square w-full overflow-hidden rounded-[6px] border border-[var(--cs-border)] bg-white">
                              {item.previewDataUrl ? (
                                <img
                                  src={item.previewDataUrl}
                                  alt={item.label}
                                  className="h-full w-full object-cover"
                                />
                              ) : null}
                            </span>
                            <span className="text-[11px] font-bold leading-tight line-clamp-2">
                              {item.label}
                            </span>
                            <span className="text-[10px] text-[var(--cs-ink-muted)] truncate">
                              {item.groupLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {renderAiControls()}

                    <div className="flex flex-wrap items-center gap-3">
                      <UiButton
                        variant="yellow"
                        size="compact"
                        disabled={!selectedPhotoSource || Boolean(busyKey)}
                        onClick={() => void handleTransformWithAi()}
                      >
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {busyKey === 'transform-ai'
                            ? 'Trasformazione AI in corso…'
                            : 'Trasforma foto in disegno'}
                        </span>
                      </UiButton>
                    </div>
                  </div>
                ) : null}

                {/* TAB 3: Upload from device (AI transform OR already B&W drawing) */}
                {sourceTab === 'device' ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <UiFileButton
                        variant="secondary"
                        size="compact"
                        accept={ORDER_CONFIG.acceptedMimeTypes.join(',')}
                        onFileSelect={(file) => void handleDeviceFileSelect(file)}
                      >
                        <Upload className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {devicePhoto
                            ? `Cambia immagine (${devicePhoto.name})`
                            : 'Seleziona immagine dal dispositivo'}
                        </span>
                      </UiFileButton>

                      <fieldset className="border-0 p-0 m-0 flex flex-wrap gap-2">
                        <legend className="sr-only">Tipo immagine caricata</legend>
                        <UiChip
                          pressed={!deviceIsAlreadyDrawing}
                          onClick={() => {
                            setDeviceIsAlreadyDrawing(false);
                            setTransformedPreview(null);
                          }}
                        >
                          È una foto (trasforma con AI)
                        </UiChip>
                        <UiChip
                          pressed={deviceIsAlreadyDrawing}
                          onClick={() => {
                            setDeviceIsAlreadyDrawing(true);
                            setTransformedPreview(null);
                          }}
                        >
                          È già un disegno in B/N pronto
                        </UiChip>
                      </fieldset>
                    </div>

                    {devicePhoto ? (
                      <div className="flex items-center gap-3 rounded-[10px] border-2 border-[var(--cs-border)] bg-white p-2.5">
                        <img
                          src={devicePhoto.previewUrl}
                          alt={devicePhoto.name}
                          className="h-16 w-16 rounded-[6px] border border-[var(--cs-border)] object-cover"
                        />
                        <div className="text-xs">
                          <p className="font-bold">{devicePhoto.name}</p>
                          <p className="text-[var(--cs-ink-muted)] font-mono-num">
                            {devicePhoto.width}×{devicePhoto.height} px
                          </p>
                        </div>
                      </div>
                    ) : null}

                    {!deviceIsAlreadyDrawing ? (
                      <>
                        {renderAiControls()}
                        <UiButton
                          variant="yellow"
                          size="compact"
                          disabled={!devicePhoto || Boolean(busyKey)}
                          onClick={() => void handleTransformWithAi()}
                        >
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {busyKey === 'transform-ai'
                              ? 'Trasformazione AI in corso…'
                              : 'Trasforma foto in disegno'}
                          </span>
                        </UiButton>
                      </>
                    ) : null}
                  </div>
                ) : null}

                {/* Transformed AI Preview or Direct Upload Save Form */}
                {(sourceTab === 'photo_source' && transformedPreview) ||
                (sourceTab === 'device' &&
                  (transformedPreview ||
                    (deviceIsAlreadyDrawing && devicePhoto))) ? (
                  <form
                    onSubmit={(e) => void handleSaveTransformedOrDevicePage(e)}
                    className="rounded-[12px] border-[3px] border-[var(--cs-border)] bg-[var(--cs-mint)]/35 p-4 space-y-3"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                      <div className="w-36 shrink-0 aspect-[1/1.414] overflow-hidden rounded-[8px] border-2 border-[var(--cs-border)] bg-white">
                        <img
                          src={
                            transformedPreview
                              ? transformedPreview.previewDataUrl
                              : devicePhoto?.previewUrl
                          }
                          alt="Anteprima disegno pronto da salvare"
                          className="h-full w-full object-contain p-1"
                        />
                      </div>

                      <div className="flex-1 space-y-3">
                        {transformedPreview ? (
                          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                            <UiBadge tone="white">
                              {transformedPreview.model} ·{' '}
                              {transformedPreview.promptVersion}
                            </UiBadge>
                            <UiBadge tone="yellow" className="font-mono-num">
                              Costo: $
                              {transformedPreview.estimatedCostUsd.toFixed(4)}
                            </UiBadge>
                          </div>
                        ) : null}

                        <div className="space-y-1">
                          <label
                            htmlFor="save-generated-title"
                            className="block text-xs font-bold"
                          >
                            Titolo pagina nel libro *
                          </label>
                          <input
                            id="save-generated-title"
                            type="text"
                            required
                            maxLength={80}
                            value={pageTitleInput}
                            onChange={(e) => setPageTitleInput(e.target.value)}
                            className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-3 py-2 text-base font-bold"
                          />
                        </div>

                        <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={setAsCover}
                            onChange={(e) => setSetAsCover(e.target.checked)}
                            className="h-5 w-5 accent-[var(--cs-ink)]"
                          />
                          <span>Imposta anche come copertina del libro</span>
                        </label>

                        <UiButton
                          type="submit"
                          variant="mint"
                          size="compact"
                          disabled={busyKey === 'save-page'}
                        >
                          {busyKey === 'save-page'
                            ? 'Salvo su Firestore…'
                            : 'Salva nel libro gratuito'}
                        </UiButton>
                      </div>
                    </div>
                  </form>
                ) : null}
              </>
            )}
          </UiCard>
        </>
      ) : null}
    </div>
  );
}
