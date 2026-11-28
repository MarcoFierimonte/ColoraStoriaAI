import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Eye,
  EyeOff,
  ImagePlus,
  LayoutGrid,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  FREE_BOOK_ACCENT_TONES,
  MAX_FREE_BOOK_PAGES,
  MAX_LANDING_EXAMPLES,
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
  type FreeBookAdminDto,
  type LandingExampleAdminDto,
} from '../modules/free-books';
import { validateSinglePhotoFile } from '../modules/media-validation';
import { UiButton, UiCard, UiChip, UiFileButton } from './ui';

type PanelTab = 'images' | 'examples' | 'books';
type Destination = 'example' | 'book';

/** A drawing the admin picked (from the catalog, freshly generated, or uploaded). */
type SelectedDrawing =
  | { kind: 'source'; item: AdminFreeBookSourceItem }
  | { kind: 'generated'; preview: AdminTransformPhotoPreviewResponse }
  | { kind: 'upload'; file: File; previewUrl: string };

/** The original photo paired with a drawing when publishing a landing example. */
type OriginalPhoto =
  | { kind: 'source'; sourceId: string; previewUrl: string }
  | { kind: 'dataUrl'; dataUrl: string; previewUrl: string }
  | { kind: 'file'; file: File; previewUrl: string };

const NEW_BOOK_VALUE = '__new__';
const ACCEPT = ORDER_CONFIG.acceptedMimeTypes.join(',');

function drawingPreviewUrl(d: SelectedDrawing): string {
  if (d.kind === 'source') return d.item.previewDataUrl ?? '';
  if (d.kind === 'generated') return d.preview.previewDataUrl;
  return d.previewUrl;
}

function drawingMode(d: SelectedDrawing): ColoringStyleMode {
  if (d.kind === 'source') return d.item.suggestedMode ?? 'fedele';
  if (d.kind === 'generated') return d.preview.mode;
  return 'fedele';
}

function drawingTheme(d: SelectedDrawing): ThemeId | undefined {
  if (d.kind === 'source') return d.item.suggestedThemeId;
  if (d.kind === 'generated') return d.preview.themeId;
  return undefined;
}

function defaultPhotoFor(d: SelectedDrawing): OriginalPhoto | null {
  if (d.kind === 'source' && d.item.pairedPhotoSourceId) {
    return {
      kind: 'source',
      sourceId: d.item.pairedPhotoSourceId,
      previewUrl: d.item.pairedPhotoPreviewDataUrl ?? '',
    };
  }
  if (d.kind === 'generated') {
    return {
      kind: 'dataUrl',
      dataUrl: d.preview.preparedPhotoDataUrl,
      previewUrl: d.preview.photoPreviewDataUrl,
    };
  }
  return null;
}

function Thumb({
  src,
  alt,
  ratio = 'aspect-[3/4]',
  className = '',
}: {
  src?: string | null;
  alt: string;
  ratio?: string;
  className?: string;
}) {
  return (
    <span
      className={`block overflow-hidden rounded-[8px] border-2 border-[var(--cs-border)] bg-white ${ratio} ${className}`}
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-contain"
        />
      ) : (
        <span className="grid h-full w-full place-items-center text-[10px] font-bold text-[var(--cs-ink-muted)]">
          —
        </span>
      )}
    </span>
  );
}

export function AdminFreeBooksPanel() {
  const { isAdmin, idToken, refreshIdToken } = useAuth();
  const idTokenRef = useRef<string | null>(idToken);
  idTokenRef.current = idToken;
  const getToken = useCallback(
    async () => (await refreshIdToken(false)) ?? idTokenRef.current,
    [refreshIdToken]
  );

  const [tab, setTab] = useState<PanelTab>('images');
  const [books, setBooks] = useState<FreeBookAdminDto[]>([]);
  const [examples, setExamples] = useState<LandingExampleAdminDto[]>([]);
  const [sources, setSources] = useState<AdminFreeBookSourcesResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // "Immagini disponibili" tab
  const [selected, setSelected] = useState<SelectedDrawing | null>(null);
  const [destination, setDestination] = useState<Destination>('example');
  const [photo, setPhoto] = useState<OriginalPhoto | null>(null);
  const [showPhotoPicker, setShowPhotoPicker] = useState(false);
  const [targetBookId, setTargetBookId] = useState('');
  const [inlineBookTitle, setInlineBookTitle] = useState('');
  const [useAsCover, setUseAsCover] = useState(false);

  // "+ Carica o genera nuova" drawer
  const [showCreator, setShowCreator] = useState(false);
  const [genPhoto, setGenPhoto] = useState<OriginalPhoto | null>(null);
  const [genMode, setGenMode] = useState<ColoringStyleMode>('creativa');
  const [genTheme, setGenTheme] = useState<ThemeId>('dinosauri');
  const [genAge, setGenAge] = useState<ColoringAgeGroup>('3-4');

  // "Libri gratuiti" tab
  const [openBookId, setOpenBookId] = useState<string | null>(null);
  const [showNewBook, setShowNewBook] = useState(false);
  const [newBookTitle, setNewBookTitle] = useState('');
  const [newBookDesc, setNewBookDesc] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  // Track blob: URLs so we can revoke them.
  const blobUrlsRef = useRef<Set<string>>(new Set());
  const trackBlob = (url: string) => {
    blobUrlsRef.current.add(url);
    return url;
  };
  useEffect(() => {
    const urls = blobUrlsRef.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
    };
  }, []);

  const loadAll = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      const [bookList, exampleList, sourceList] = await Promise.all([
        freeBooksClient.listAdminBooks(token),
        freeBooksClient.listAdminLandingExamples(token),
        freeBooksClient.listAdminSources(token),
      ]);
      setBooks(bookList);
      setExamples(exampleList);
      setSources(sourceList);
      setTargetBookId((prev) =>
        prev && bookList.some((b) => b.id === prev)
          ? prev
          : bookList[0]?.id ?? NEW_BOOK_VALUE
      );
      setOpenBookId((prev) =>
        prev && bookList.some((b) => b.id === prev)
          ? prev
          : bookList[0]?.id ?? null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Caricamento non riuscito.');
    } finally {
      setLoading(false);
    }
  }, [getToken, isAdmin]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  /** Runs an async admin action with shared busy/status/error handling. */
  const run = async (
    key: string,
    action: (token: string | null) => Promise<string | void>
  ) => {
    setBusy(key);
    setError(null);
    setStatus(null);
    try {
      const message = await action(await getToken());
      if (message) setStatus(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operazione non riuscita.');
    } finally {
      setBusy(null);
    }
  };

  const replaceBook = (updated: FreeBookAdminDto) =>
    setBooks((prev) =>
      prev.some((b) => b.id === updated.id)
        ? prev.map((b) => (b.id === updated.id ? updated : b))
        : [...prev, updated]
    );
  const replaceExample = (updated: LandingExampleAdminDto) =>
    setExamples((prev) =>
      prev.map((e) => (e.id === updated.id ? updated : e))
    );

  const selectDrawing = (drawing: SelectedDrawing) => {
    setSelected(drawing);
    setPhoto(defaultPhotoFor(drawing));
    setShowPhotoPicker(false);
    setUseAsCover(false);
    setStatus(null);
    setError(null);
  };

  const readPhotoFile = async (file: File): Promise<OriginalPhoto | null> => {
    const res = await validateSinglePhotoFile(file);
    if (!res.accepted) {
      setError(res.rejected?.reason ?? 'Immagine non valida.');
      return null;
    }
    return {
      kind: 'file',
      file: res.accepted.file,
      previewUrl: trackBlob(res.accepted.previewUrl),
    };
  };

  // --- Images tab actions ---
  const handleUploadDrawing = async (file: File) => {
    const res = await validateSinglePhotoFile(file);
    if (!res.accepted) {
      setError(res.rejected?.reason ?? 'Immagine non valida.');
      return;
    }
    setShowCreator(false);
    selectDrawing({
      kind: 'upload',
      file: res.accepted.file,
      previewUrl: trackBlob(res.accepted.previewUrl),
    });
  };

  const handleGenerate = () =>
    run('generate', async (token) => {
      if (!genPhoto || genPhoto.kind === 'dataUrl') {
        throw new Error('Scegli prima una foto da trasformare.');
      }
      const preview = await freeBooksClient.transformPhoto(
        {
          ...(genPhoto.kind === 'file'
            ? { file: genPhoto.file }
            : { sourceId: genPhoto.sourceId }),
          mode: genMode,
          themeId: genMode === 'creativa' ? genTheme : undefined,
          ageGroup: genMode === 'creativa' ? genAge : undefined,
        },
        token
      );
      setShowCreator(false);
      selectDrawing({ kind: 'generated', preview });
      return 'Disegno generato! Scegli dove metterlo.';
    });

  const handlePublishExample = () =>
    run('publish-example', async (token) => {
      if (!selected) return;
      if (!photo) throw new Error('Scegli prima la foto originale.');
      const isCreative = drawingMode(selected) === 'creativa';
      const theme = drawingTheme(selected);
      const photoInput =
        photo.kind === 'file'
          ? { photoFile: photo.file }
          : photo.kind === 'dataUrl'
            ? { photoDataUrl: photo.dataUrl }
            : { photoSourceId: photo.sourceId };
      const drawingInput =
        selected.kind === 'source'
          ? isCreative
            ? { creativeSourceId: selected.item.sourceId }
            : { faithfulSourceId: selected.item.sourceId }
          : selected.kind === 'generated'
            ? isCreative
              ? { creativeDataUrl: selected.preview.drawingDataUrl }
              : { faithfulDataUrl: selected.preview.drawingDataUrl }
            : { faithfulFile: selected.file };
      const created = await freeBooksClient.createLandingExample(
        {
          published: true,
          ...(isCreative && theme ? { creativeThemeId: theme } : {}),
          ...photoInput,
          ...drawingInput,
        },
        token
      );
      setExamples((prev) => [...prev, created]);
      setSelected(null);
      return 'Pubblicato negli Esempi della landing!';
    });

  const handleAddToBook = () =>
    run('add-to-book', async (token) => {
      if (!selected) return;
      let bookId = targetBookId;
      if (!bookId || bookId === NEW_BOOK_VALUE) {
        const title = inlineBookTitle.trim();
        if (!title) throw new Error('Scrivi il nome del nuovo libro.');
        const created = await freeBooksClient.createBook(
          {
            title,
            accentTone:
              FREE_BOOK_ACCENT_TONES[books.length % FREE_BOOK_ACCENT_TONES.length],
            published: false,
          },
          token
        );
        replaceBook(created);
        bookId = created.id;
        setInlineBookTitle('');
      }
      const common = {
        mode: drawingMode(selected),
        themeId: drawingTheme(selected),
        setAsCover: useAsCover,
      };
      const updated = await freeBooksClient.addPageToBook(
        bookId,
        selected.kind === 'source'
          ? {
              ...common,
              sourceId: selected.item.sourceId,
              ageGroup: selected.item.suggestedAgeGroup,
            }
          : selected.kind === 'generated'
            ? {
                ...common,
                drawingDataUrl: selected.preview.drawingDataUrl,
                ageGroup: selected.preview.ageGroup,
              }
            : { ...common, mode: 'fedele', drawingFile: selected.file },
        token
      );
      replaceBook(updated);
      setTargetBookId(updated.id);
      setOpenBookId(updated.id);
      setSelected(null);
      return `Aggiunto al libro «${updated.title}» (${updated.pages.length}/${MAX_FREE_BOOK_PAGES} pagine).`;
    });

  // --- Examples tab actions ---
  const moveExample = (index: number, delta: -1 | 1) =>
    run(`move-ex:${index}`, async (token) => {
      const target = index + delta;
      if (target < 0 || target >= examples.length) return;
      await Promise.all([
        freeBooksClient.updateLandingExample(
          examples[index].id,
          { sortOrder: target },
          token
        ),
        freeBooksClient.updateLandingExample(
          examples[target].id,
          { sortOrder: index },
          token
        ),
      ]);
      await loadAll();
    });

  // --- Books tab actions ---
  const openBook = useMemo(
    () => books.find((b) => b.id === openBookId) ?? null,
    [books, openBookId]
  );

  const movePage = (book: FreeBookAdminDto, index: number, delta: -1 | 1) =>
    run(`move-page:${index}`, async (token) => {
      const target = index + delta;
      if (target < 0 || target >= book.pages.length) return;
      const ids = book.pages.map((p) => p.id);
      const [moved] = ids.splice(index, 1);
      ids.splice(target, 0, moved);
      replaceBook(
        await freeBooksClient.updateBook(book.id, { pageOrderIds: ids }, token)
      );
    });

  const drawings = sources?.readyDrawings ?? [];
  const photos = sources?.transformablePhotos ?? [];
  const selectedPreview = selected ? drawingPreviewUrl(selected) : '';
  const isBusy = Boolean(busy);

  /** Small inline grid to pick an original photo (catalog or upload). */
  const renderPhotoPicker = (onPick: (p: OriginalPhoto) => void) => (
    <div className="space-y-2 rounded-[10px] border-2 border-dashed border-[var(--cs-border)]/50 bg-[var(--cs-bg)] p-2.5">
      <UiFileButton
        accept={ACCEPT}
        variant="secondary"
        size="compact"
        onFileSelect={async (file) => {
          const p = await readPhotoFile(file);
          if (p) onPick(p);
        }}
      >
        <Upload className="h-4 w-4" aria-hidden="true" /> Carica dal dispositivo
      </UiFileButton>
      {photos.length > 0 ? (
        <div className="grid max-h-[220px] grid-cols-4 gap-1.5 overflow-y-auto overscroll-contain sm:grid-cols-6">
          {photos.map((p) => (
            <button
              key={p.sourceId}
              type="button"
              title={p.label}
              onClick={() =>
                onPick({
                  kind: 'source',
                  sourceId: p.sourceId,
                  previewUrl: p.previewDataUrl ?? '',
                })
              }
              className="cursor-pointer rounded-[8px] focus-visible:outline-[3px] focus-visible:outline-[var(--cs-pink-strong)]"
            >
              <Thumb src={p.previewDataUrl} alt={p.label} ratio="aspect-square" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );

  if (!isAdmin) {
    return (
      <UiCard className="p-6 text-center text-sm font-bold">
        Accesso riservato agli amministratori.
      </UiCard>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="cs-admin-subtabs" role="tablist" aria-label="Contenuti gratuiti">
          {(
            [
              ['images', 'Immagini disponibili', ImagePlus],
              ['examples', `Esempi Landing (${examples.length})`, LayoutGrid],
              ['books', `Libri Gratuiti (${books.length})`, BookOpen],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className="cs-admin-subtab"
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <UiButton
          variant="secondary"
          size="compact"
          disabled={loading || isBusy}
          onClick={() => void loadAll()}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Aggiorna</span>
        </UiButton>
      </div>

      {status ? (
        <UiCard tone="mint" className="!p-3 text-sm font-bold" role="status">
          {status}
        </UiCard>
      ) : null}
      {error ? (
        <UiCard tone="danger" className="!p-3 text-sm font-bold" role="alert">
          {error}
        </UiCard>
      ) : null}

      {loading ? (
        <UiCard className="p-6 text-center text-sm font-bold">Caricamento…</UiCard>
      ) : tab === 'images' ? (
        <div className="space-y-4">
          {/* Selected drawing → choose destination */}
          {selected ? (
            <UiCard className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display text-lg font-bold">Dove lo metto?</h3>
                <button
                  type="button"
                  className="cs-close-btn"
                  aria-label="Annulla selezione"
                  onClick={() => setSelected(null)}
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <UiChip
                  centered
                  pressed={destination === 'example'}
                  onClick={() => setDestination('example')}
                >
                  Esempi Landing
                </UiChip>
                <UiChip
                  centered
                  pressed={destination === 'book'}
                  onClick={() => setDestination('book')}
                >
                  Libro Gratuito
                </UiChip>
              </div>

              {destination === 'example' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-center gap-3">
                    <div className="w-[120px] space-y-1 text-center">
                      <p className="text-[11px] font-extrabold uppercase text-[var(--cs-ink-muted)]">
                        Foto originale
                      </p>
                      <Thumb
                        src={photo?.previewUrl}
                        alt="Foto originale"
                        ratio="aspect-[4/3]"
                      />
                    </div>
                    <ArrowRight className="h-6 w-6 shrink-0" aria-hidden="true" />
                    <div className="w-[110px] space-y-1 text-center">
                      <p className="text-[11px] font-extrabold uppercase text-[var(--cs-ink-muted)]">
                        Da colorare
                      </p>
                      <Thumb src={selectedPreview} alt="Disegno da colorare" />
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-center gap-2">
                    <UiButton
                      variant="secondary"
                      size="compact"
                      onClick={() => setShowPhotoPicker((v) => !v)}
                    >
                      {photo ? 'Cambia foto originale' : 'Scegli foto originale'}
                    </UiButton>
                    <UiButton
                      variant="mint"
                      size="compact"
                      disabled={
                        !photo || isBusy || examples.length >= MAX_LANDING_EXAMPLES
                      }
                      onClick={() => void handlePublishExample()}
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      {busy === 'publish-example'
                        ? 'Pubblico…'
                        : 'Pubblica negli Esempi'}
                    </UiButton>
                  </div>
                  {showPhotoPicker
                    ? renderPhotoPicker((p) => {
                        setPhoto(p);
                        setShowPhotoPicker(false);
                      })
                    : null}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-end">
                  <div className="w-[110px] shrink-0">
                    <Thumb src={selectedPreview} alt="Disegno da colorare" />
                  </div>
                  <div className="w-full space-y-2">
                    <label className="block space-y-1">
                      <span className="text-xs font-bold uppercase text-[var(--cs-ink-muted)]">
                        Libro
                      </span>
                      <select
                        className="cs-input w-full"
                        value={targetBookId}
                        onChange={(e) => setTargetBookId(e.target.value)}
                      >
                        {books.map((b) => (
                          <option
                            key={b.id}
                            value={b.id}
                            disabled={b.pages.length >= MAX_FREE_BOOK_PAGES}
                          >
                            {b.title} ({b.pages.length}/{MAX_FREE_BOOK_PAGES})
                          </option>
                        ))}
                        <option value={NEW_BOOK_VALUE}>+ Nuovo libro…</option>
                      </select>
                    </label>
                    {targetBookId === NEW_BOOK_VALUE ? (
                      <input
                        className="cs-input w-full"
                        placeholder="Nome del nuovo libro (es. Dinosauri)"
                        maxLength={80}
                        value={inlineBookTitle}
                        onChange={(e) => setInlineBookTitle(e.target.value)}
                      />
                    ) : null}
                    <label className="flex items-center gap-2 text-sm font-bold">
                      <input
                        type="checkbox"
                        checked={useAsCover}
                        onChange={(e) => setUseAsCover(e.target.checked)}
                      />
                      Usa come copertina
                    </label>
                    <UiButton
                      variant="mint"
                      size="compact"
                      disabled={isBusy}
                      onClick={() => void handleAddToBook()}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      {busy === 'add-to-book' ? 'Aggiungo…' : 'Aggiungi al Libro'}
                    </UiButton>
                  </div>
                </div>
              )}
            </UiCard>
          ) : null}

          {/* Upload or generate a new drawing */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-[var(--cs-ink-muted)]">
              Tocca un disegno per metterlo negli Esempi o in un Libro.
            </p>
            <UiButton
              variant={showCreator ? 'secondary' : 'yellow'}
              size="compact"
              onClick={() => setShowCreator((v) => !v)}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Carica o genera nuova
            </UiButton>
          </div>

          {showCreator ? (
            <UiCard className="space-y-4">
              <div className="space-y-1.5">
                <h3 className="font-bold">Ho già il disegno da colorare</h3>
                <UiFileButton
                  accept={ACCEPT}
                  variant="secondary"
                  size="compact"
                  onFileSelect={(f) => void handleUploadDrawing(f)}
                >
                  <Upload className="h-4 w-4" aria-hidden="true" /> Carica disegno
                </UiFileButton>
              </div>

              <div className="space-y-2 border-t-2 border-[var(--cs-border)]/15 pt-3">
                <h3 className="font-bold">Genera da una foto</h3>
                {genPhoto ? (
                  <div className="flex items-center gap-3">
                    <Thumb
                      src={genPhoto.previewUrl}
                      alt="Foto da trasformare"
                      ratio="aspect-[4/3]"
                      className="w-[110px]"
                    />
                    <UiButton
                      variant="secondary"
                      size="compact"
                      onClick={() => setGenPhoto(null)}
                    >
                      Cambia foto
                    </UiButton>
                  </div>
                ) : (
                  renderPhotoPicker(setGenPhoto)
                )}

                <div className="grid grid-cols-2 gap-2">
                  {SITE_TEMPLATE.creator.modeOptions.map((opt) => (
                    <UiChip
                      key={opt.id}
                      centered
                      pressed={genMode === opt.id}
                      onClick={() => setGenMode(opt.id)}
                    >
                      {opt.label}
                    </UiChip>
                  ))}
                </div>
                {genMode === 'creativa' ? (
                  <div className="flex flex-wrap gap-2">
                    <select
                      className="cs-input"
                      aria-label="Tema"
                      value={genTheme}
                      onChange={(e) => setGenTheme(e.target.value as ThemeId)}
                    >
                      {BOOK_THEMES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                    <select
                      className="cs-input"
                      aria-label="Fascia d’età"
                      value={genAge}
                      onChange={(e) =>
                        setGenAge(e.target.value as ColoringAgeGroup)
                      }
                    >
                      {SITE_TEMPLATE.creator.ageOptions.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label} anni
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                <UiButton
                  size="compact"
                  disabled={!genPhoto || isBusy}
                  onClick={() => void handleGenerate()}
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  {busy === 'generate' ? 'Genero… (circa 30 s)' : 'Genera disegno'}
                </UiButton>
              </div>
            </UiCard>
          ) : null}

          {/* Single visual grid of available drawings */}
          {drawings.length === 0 ? (
            <UiCard className="p-6 text-center text-sm">
              Nessun disegno disponibile. Usa «Carica o genera nuova».
            </UiCard>
          ) : (
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 lg:grid-cols-6">
              {drawings.map((item) => {
                const isSelected =
                  selected?.kind === 'source' &&
                  selected.item.sourceId === item.sourceId;
                return (
                  <button
                    key={item.sourceId}
                    type="button"
                    title={item.label}
                    aria-pressed={isSelected}
                    onClick={() => {
                      selectDrawing({ kind: 'source', item });
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`relative cursor-pointer rounded-[10px] p-0.5 focus-visible:outline-[3px] focus-visible:outline-[var(--cs-pink-strong)] ${
                      isSelected ? 'bg-[var(--cs-pink-strong)]' : ''
                    }`}
                  >
                    <Thumb src={item.previewDataUrl} alt={item.label} />
                    {item.pairedPhotoPreviewDataUrl ? (
                      <img
                        src={item.pairedPhotoPreviewDataUrl}
                        alt=""
                        loading="lazy"
                        className="absolute left-1.5 top-1.5 h-8 w-10 rounded-[5px] border-2 border-[var(--cs-border)] object-cover"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : tab === 'examples' ? (
        <div className="space-y-3">
          <p className="text-sm text-[var(--cs-ink-muted)]">
            Ordine del carosello in homepage ({examples.length}/{MAX_LANDING_EXAMPLES}).
            Per aggiungerne uno vai su «Immagini disponibili».
          </p>
          {examples.length === 0 ? (
            <UiCard className="p-6 text-center text-sm">
              Nessun esempio personalizzato: la landing mostra quelli predefiniti.
            </UiCard>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {examples.map((ex, index) => (
                <UiCard
                  key={ex.id}
                  className={`space-y-3 !p-3 ${ex.published ? '' : 'opacity-60'}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num text-sm font-bold">#{index + 1}</span>
                    <span className="text-xs font-bold text-[var(--cs-ink-muted)]">
                      {ex.published ? 'Visibile' : 'Nascosto'}
                    </span>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <Thumb
                      src={ex.photoPreviewDataUrl}
                      alt="Foto originale"
                      ratio="aspect-[4/3]"
                      className="w-[110px]"
                    />
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    <div className="flex gap-1.5">
                      {[ex.faithfulPreviewDataUrl, ex.creativePreviewDataUrl]
                        .filter(Boolean)
                        .map((src) => (
                          <Thumb
                            key={src}
                            src={src}
                            alt="Disegno da colorare"
                            className="w-[90px]"
                          />
                        ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    <UiButton
                      variant="secondary"
                      size="compact"
                      aria-label="Sposta prima"
                      disabled={index === 0 || isBusy}
                      onClick={() => void moveExample(index, -1)}
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    </UiButton>
                    <UiButton
                      variant="secondary"
                      size="compact"
                      aria-label="Sposta dopo"
                      disabled={index === examples.length - 1 || isBusy}
                      onClick={() => void moveExample(index, 1)}
                    >
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </UiButton>
                    <UiButton
                      variant="secondary"
                      size="compact"
                      disabled={isBusy}
                      onClick={() =>
                        void run(`pub-ex:${ex.id}`, async (token) => {
                          replaceExample(
                            await freeBooksClient.updateLandingExample(
                              ex.id,
                              { published: !ex.published },
                              token
                            )
                          );
                        })
                      }
                    >
                      {ex.published ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                      {ex.published ? 'Nascondi' : 'Mostra'}
                    </UiButton>
                    <UiButton
                      variant="secondary"
                      size="compact"
                      disabled={isBusy}
                      onClick={() => {
                        if (confirmDelete !== ex.id) {
                          setConfirmDelete(ex.id);
                          return;
                        }
                        void run(`del-ex:${ex.id}`, async (token) => {
                          await freeBooksClient.deleteLandingExample(ex.id, token);
                          setExamples((prev) => prev.filter((e) => e.id !== ex.id));
                          setConfirmDelete(null);
                          return 'Esempio rimosso.';
                        });
                      }}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      {confirmDelete === ex.id ? 'Conferma' : 'Rimuovi'}
                    </UiButton>
                  </div>
                </UiCard>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {books.map((b) => (
              <UiChip
                key={b.id}
                pressed={openBookId === b.id}
                onClick={() => {
                  setOpenBookId(b.id);
                  setConfirmDelete(null);
                }}
              >
                {b.title} · {b.pages.length} pag.{b.published ? '' : ' (bozza)'}
              </UiChip>
            ))}
            <UiButton
              variant="yellow"
              size="compact"
              onClick={() => setShowNewBook((v) => !v)}
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> Nuovo libro
            </UiButton>
          </div>

          {showNewBook ? (
            <UiCard className="space-y-2">
              <input
                className="cs-input w-full"
                placeholder="Titolo libro (es. Dinosauri)"
                maxLength={80}
                value={newBookTitle}
                onChange={(e) => setNewBookTitle(e.target.value)}
              />
              <input
                className="cs-input w-full"
                placeholder="Descrizione breve (facoltativa)"
                maxLength={200}
                value={newBookDesc}
                onChange={(e) => setNewBookDesc(e.target.value)}
              />
              <UiButton
                variant="mint"
                size="compact"
                disabled={!newBookTitle.trim() || isBusy}
                onClick={() =>
                  void run('create-book', async (token) => {
                    const created = await freeBooksClient.createBook(
                      {
                        title: newBookTitle.trim(),
                        description: newBookDesc.trim(),
                        accentTone:
                          FREE_BOOK_ACCENT_TONES[
                            books.length % FREE_BOOK_ACCENT_TONES.length
                          ],
                        published: false,
                      },
                      token
                    );
                    replaceBook(created);
                    setOpenBookId(created.id);
                    setNewBookTitle('');
                    setNewBookDesc('');
                    setShowNewBook(false);
                    return `Libro «${created.title}» creato in bozza.`;
                  })
                }
              >
                Crea libro
              </UiButton>
            </UiCard>
          ) : null}

          {openBook ? (
            <UiCard className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-bold">{openBook.title}</h3>
                  <p className="text-xs text-[var(--cs-ink-muted)]">
                    {openBook.published ? 'Pubblicato' : 'Bozza'} ·{' '}
                    {openBook.pages.length}/{MAX_FREE_BOOK_PAGES} pagine
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <UiButton
                    variant={openBook.published ? 'secondary' : 'mint'}
                    size="compact"
                    disabled={isBusy || (!openBook.published && openBook.pages.length === 0)}
                    onClick={() =>
                      void run(`pub:${openBook.id}`, async (token) => {
                        const updated = await freeBooksClient.updateBook(
                          openBook.id,
                          { published: !openBook.published },
                          token
                        );
                        replaceBook(updated);
                        return updated.published
                          ? 'Libro pubblicato sulla landing!'
                          : 'Libro rimesso in bozza.';
                      })
                    }
                  >
                    {openBook.published ? 'Metti in bozza' : 'Pubblica'}
                  </UiButton>
                  <UiButton
                    variant="secondary"
                    size="compact"
                    disabled={isBusy}
                    onClick={() => {
                      if (confirmDelete !== openBook.id) {
                        setConfirmDelete(openBook.id);
                        return;
                      }
                      void run(`del:${openBook.id}`, async (token) => {
                        await freeBooksClient.deleteBook(openBook.id, token);
                        const next = books.filter((b) => b.id !== openBook.id);
                        setBooks(next);
                        setOpenBookId(next[0]?.id ?? null);
                        setConfirmDelete(null);
                        return 'Libro eliminato.';
                      });
                    }}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    {confirmDelete === openBook.id ? 'Conferma eliminazione' : 'Elimina'}
                  </UiButton>
                </div>
              </div>

              {openBook.pages.length === 0 ? (
                <p className="text-sm text-[var(--cs-ink-muted)]">
                  Libro vuoto: aggiungi disegni da «Immagini disponibili».
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {openBook.pages.map((page, idx) => {
                    const isCover = openBook.coverPageId === page.id;
                    return (
                      <div key={page.id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="font-mono-num">Pag. {idx + 1}</span>
                          {isCover ? (
                            <span className="inline-flex items-center gap-1">
                              <Star className="h-3 w-3" aria-hidden="true" /> Copertina
                            </span>
                          ) : null}
                        </div>
                        <Thumb
                          src={page.previewDataUrl}
                          alt={`Pagina ${idx + 1}`}
                          ratio="aspect-[1/1.414]"
                        />
                        <div className="flex flex-wrap gap-1">
                          <UiButton
                            variant="secondary"
                            size="compact"
                            aria-label="Sposta prima"
                            disabled={idx === 0 || isBusy}
                            onClick={() => void movePage(openBook, idx, -1)}
                          >
                            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          </UiButton>
                          <UiButton
                            variant="secondary"
                            size="compact"
                            aria-label="Sposta dopo"
                            disabled={idx === openBook.pages.length - 1 || isBusy}
                            onClick={() => void movePage(openBook, idx, 1)}
                          >
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </UiButton>
                          {!isCover ? (
                            <UiButton
                              variant="secondary"
                              size="compact"
                              aria-label="Usa come copertina"
                              disabled={isBusy}
                              onClick={() =>
                                void run(`cover:${page.id}`, async (token) => {
                                  replaceBook(
                                    await freeBooksClient.updateBook(
                                      openBook.id,
                                      { coverPageId: page.id },
                                      token
                                    )
                                  );
                                })
                              }
                            >
                              <Star className="h-3.5 w-3.5" aria-hidden="true" />
                            </UiButton>
                          ) : null}
                          <UiButton
                            variant="secondary"
                            size="compact"
                            aria-label="Rimuovi pagina"
                            disabled={isBusy}
                            onClick={() =>
                              void run(`del-page:${page.id}`, async (token) => {
                                replaceBook(
                                  await freeBooksClient.deletePage(
                                    openBook.id,
                                    page.id,
                                    token
                                  )
                                );
                              })
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </UiButton>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </UiCard>
          ) : books.length === 0 ? (
            <UiCard className="p-6 text-center text-sm">
              Nessun libro ancora. Crea il primo con «Nuovo libro».
            </UiCard>
          ) : null}
        </div>
      )}
    </div>
  );
}
