import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Eye,
  EyeOff,
  FolderOpen,
  ImagePlus,
  LayoutGrid,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  FREE_BOOK_ACCENT_TONES,
  LANDING_EXAMPLE_CATEGORIES,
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
  type FreeBookAccentTone,
  type FreeBookAdminDto,
  type LandingExampleAdminDto,
  type LandingExampleCategory,
  type ProviderId,
} from '../modules/free-books';
import {
  validateSinglePhotoFile,
  type ValidatedPhoto,
} from '../modules/media-validation';
import { UiBadge, UiButton, UiCard, UiChip, UiFileButton } from './ui';

type WorkspaceTab = 'catalog' | 'books' | 'examples';
type AssignDestination = 'book' | 'example';
type ExampleAssignMode = 'create' | 'update';
type ExampleDrawingSlotRole = 'faithful' | 'creative';
type GeneratorSourceKind = 'dataset_or_example' | 'device';

type SelectedDrawingCandidate =
  | {
      kind: 'catalog_source';
      item: AdminFreeBookSourceItem;
    }
  | {
      kind: 'transformed';
      label: string;
      preview: AdminTransformPhotoPreviewResponse;
    }
  | {
      kind: 'uploaded_drawing';
      file: File;
      previewUrl: string;
      label: string;
    };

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

  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('catalog');
  const [books, setBooks] = useState<FreeBookAdminDto[]>([]);
  const [examples, setExamples] = useState<LandingExampleAdminDto[]>([]);
  const [sources, setSources] = useState<AdminFreeBookSourcesResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Catalog filter + AI generator / upload drawer
  const [catalogGroupFilter, setCatalogGroupFilter] = useState('ALL');
  const [showGenerator, setShowGenerator] = useState(false);
  const [generatorSourceKind, setGeneratorSourceKind] =
    useState<GeneratorSourceKind>('dataset_or_example');
  const [photoGroupFilter, setPhotoGroupFilter] = useState('ALL');
  const [selectedPhotoSource, setSelectedPhotoSource] =
    useState<AdminFreeBookSourceItem | null>(null);
  const [deviceFile, setDeviceFile] = useState<ValidatedPhoto | null>(null);
  const [deviceIsReadyDrawing, setDeviceIsReadyDrawing] = useState(false);

  const [aiMode, setAiMode] = useState<ColoringStyleMode>('creativa');
  const [aiThemeId, setAiThemeId] = useState<ThemeId>('dinosauri');
  const [aiAgeGroup, setAiAgeGroup] = useState<ColoringAgeGroup>('3-4');
  const [aiPromptVersion, setAiPromptVersion] = useState('');
  const [aiProviderId, setAiProviderId] = useState<ProviderId | ''>('');

  // Unified catalog selection & destination assignment state
  const [selectedCandidate, setSelectedCandidate] =
    useState<SelectedDrawingCandidate | null>(null);
  const [assignDestination, setAssignDestination] =
    useState<AssignDestination>('book');

  // Assign -> Free Book fields
  const [targetBookId, setTargetBookId] = useState('');
  const [createBookInline, setCreateBookInline] = useState(false);
  const [inlineBookTitle, setInlineBookTitle] = useState('');
  const [inlineBookTone, setInlineBookTone] =
    useState<FreeBookAccentTone>('mint');
  const [assignPageTitle, setAssignPageTitle] = useState('');
  const [assignSetAsCover, setAssignSetAsCover] = useState(false);

  // Assign -> Landing Example fields
  const [exampleAssignMode, setExampleAssignMode] =
    useState<ExampleAssignMode>('create');
  const [targetExampleId, setTargetExampleId] = useState('');
  const [newExampleTitle, setNewExampleTitle] = useState('');
  const [newExampleCategory, setNewExampleCategory] =
    useState<LandingExampleCategory>('Animali');
  const [newExamplePublished, setNewExamplePublished] = useState(true);
  const [assignDrawingRole, setAssignDrawingRole] =
    useState<ExampleDrawingSlotRole>('creative');
  const [assignCreativeTheme, setAssignCreativeTheme] =
    useState<ThemeId>('dinosauri');
  const [companionDrawingSourceId, setCompanionDrawingSourceId] = useState('');
  const [alsoUpdateOriginalPhoto, setAlsoUpdateOriginalPhoto] = useState(false);

  // Original photo override when assigning to Landing Examples
  const [customPhotoSourceId, setCustomPhotoSourceId] = useState<string>('');
  const [customPhotoDataUrl, setCustomPhotoDataUrl] = useState<string>('');
  const [customPhotoPreviewUrl, setCustomPhotoPreviewUrl] = useState<string>('');
  const [customPhotoFile, setCustomPhotoFile] = useState<ValidatedPhoto | null>(
    null
  );
  const [showPhotoPicker, setShowPhotoPicker] = useState(false);

  // Books Tab state
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [showNewBookForm, setShowNewBookForm] = useState(false);
  const [newBookTitle, setNewBookTitle] = useState('');
  const [newBookDesc, setNewBookDesc] = useState('');
  const [newBookTone, setNewBookTone] = useState<FreeBookAccentTone>('mint');
  const [editBookTitle, setEditBookTitle] = useState('');
  const [editBookDesc, setEditBookDesc] = useState('');
  const [editBookTone, setEditBookTone] = useState<FreeBookAccentTone>('yellow');
  const [confirmDeleteBookId, setConfirmDeleteBookId] = useState<string | null>(
    null
  );
  const [renamingPageId, setRenamingPageId] = useState<string | null>(null);
  const [renamingPageTitle, setRenamingPageTitle] = useState('');

  // Landing Examples Tab editor state
  const [selectedExampleEditId, setSelectedExampleEditId] = useState<
    string | null
  >(null);
  const [editExTitle, setEditExTitle] = useState('');
  const [editExCategory, setEditExCategory] =
    useState<LandingExampleCategory>('Animali');
  const [editExCreativeTheme, setEditExCreativeTheme] =
    useState<ThemeId>('unicorni');
  const [confirmDeleteExampleId, setConfirmDeleteExampleId] = useState<
    string | null
  >(null);

  const deviceFileRef = useRef<ValidatedPhoto | null>(null);
  deviceFileRef.current = deviceFile;
  const customPhotoFileRef = useRef<ValidatedPhoto | null>(null);
  customPhotoFileRef.current = customPhotoFile;
  const uploadDrawingPreviewRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (deviceFileRef.current) {
        URL.revokeObjectURL(deviceFileRef.current.previewUrl);
      }
      if (customPhotoFileRef.current) {
        URL.revokeObjectURL(customPhotoFileRef.current.previewUrl);
      }
      if (uploadDrawingPreviewRef.current) {
        URL.revokeObjectURL(uploadDrawingPreviewRef.current);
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
      const [bookList, exampleList, sourceList] = await Promise.all([
        freeBooksClient.listAdminBooks(token),
        freeBooksClient.listAdminLandingExamples(token),
        freeBooksClient.listAdminSources(token),
      ]);
      setBooks(bookList);
      setExamples(exampleList);
      setSources(sourceList);

      setSelectedBookId((prev) => {
        if (prev && bookList.some((b) => b.id === prev)) return prev;
        return bookList[0]?.id ?? null;
      });
      setTargetBookId((prev) => {
        if (prev && bookList.some((b) => b.id === prev)) return prev;
        return bookList[0]?.id ?? '';
      });
      setTargetExampleId((prev) => {
        if (prev && exampleList.some((ex) => ex.id === prev)) return prev;
        return exampleList[0]?.id ?? '';
      });
      setSelectedExampleEditId((prev) => {
        if (prev && exampleList.some((ex) => ex.id === prev)) return prev;
        return exampleList[0]?.id ?? null;
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Impossibile caricare il pannello libri gratuiti ed esempi.'
      );
    } finally {
      setLoading(false);
    }
  }, [getFreshToken, isAdmin]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activeBook = useMemo(() => {
    return books.find((b) => b.id === selectedBookId) ?? books[0] ?? null;
  }, [books, selectedBookId]);

  useEffect(() => {
    if (!activeBook) return;
    setEditBookTitle(activeBook.title);
    setEditBookDesc(activeBook.description);
    setEditBookTone(activeBook.accentTone);
    setConfirmDeleteBookId(null);
    setRenamingPageId(null);
  }, [activeBook]);

  const activeExampleEdit = useMemo(() => {
    return (
      examples.find((ex) => ex.id === selectedExampleEditId) ??
      examples[0] ??
      null
    );
  }, [examples, selectedExampleEditId]);

  useEffect(() => {
    if (!activeExampleEdit) return;
    setEditExTitle(activeExampleEdit.title);
    setEditExCategory(activeExampleEdit.categoryLabel);
    setEditExCreativeTheme(activeExampleEdit.creativeThemeId ?? 'unicorni');
    setConfirmDeleteExampleId(null);
  }, [activeExampleEdit]);

  const clearCustomPhotoOverride = useCallback(() => {
    if (customPhotoFileRef.current) {
      URL.revokeObjectURL(customPhotoFileRef.current.previewUrl);
    }
    setCustomPhotoSourceId('');
    setCustomPhotoDataUrl('');
    setCustomPhotoPreviewUrl('');
    setCustomPhotoFile(null);
    setShowPhotoPicker(false);
  }, []);

  const selectCandidateForAssignment = useCallback(
    (candidate: SelectedDrawingCandidate) => {
      if (
        uploadDrawingPreviewRef.current &&
        (candidate.kind !== 'uploaded_drawing' ||
          candidate.previewUrl !== uploadDrawingPreviewRef.current)
      ) {
        URL.revokeObjectURL(uploadDrawingPreviewRef.current);
        uploadDrawingPreviewRef.current = null;
      }

      setSelectedCandidate(candidate);
      setErrorMessage(null);
      setStatusMessage(null);
      clearCustomPhotoOverride();
      setCompanionDrawingSourceId('');

      if (candidate.kind === 'catalog_source') {
        const item = candidate.item;
        const cleanTitle = item.label.replace(/\s*\([^)]*\)$/, '').trim();
        setAssignPageTitle(item.label.slice(0, 80));
        setNewExampleTitle(cleanTitle.slice(0, 80));
        setNewExampleCategory(item.suggestedCategory ?? 'Animali');
        if (item.suggestedMode === 'fedele') {
          setAssignDrawingRole('faithful');
        } else {
          setAssignDrawingRole('creative');
          setAssignCreativeTheme(item.suggestedThemeId ?? 'dinosauri');
        }
        if (item.pairedPhotoSourceId) {
          setCustomPhotoSourceId(item.pairedPhotoSourceId);
          setCustomPhotoPreviewUrl(item.pairedPhotoPreviewDataUrl ?? '');
        }
      } else if (candidate.kind === 'transformed') {
        setAssignPageTitle(candidate.label.slice(0, 80));
        setNewExampleTitle(candidate.label.slice(0, 80));
        setAssignDrawingRole(
          candidate.preview.mode === 'fedele' ? 'faithful' : 'creative'
        );
        if (candidate.preview.themeId) {
          setAssignCreativeTheme(candidate.preview.themeId);
        }
        setCustomPhotoDataUrl(candidate.preview.preparedPhotoDataUrl);
        setCustomPhotoPreviewUrl(candidate.preview.photoPreviewDataUrl);
      } else {
        uploadDrawingPreviewRef.current = candidate.previewUrl;
        setAssignPageTitle(candidate.label.slice(0, 80));
        setNewExampleTitle(candidate.label.slice(0, 80));
        setAssignDrawingRole('faithful');
      }
    },
    [clearCustomPhotoOverride]
  );

  const catalogGroups = useMemo(() => {
    if (!sources) return [];
    return Array.from(new Set(sources.readyDrawings.map((i) => i.groupLabel)));
  }, [sources]);

  const photoGroups = useMemo(() => {
    if (!sources) return [];
    return Array.from(
      new Set(sources.transformablePhotos.map((i) => i.groupLabel))
    );
  }, [sources]);

  const filteredCatalogDrawings = useMemo(() => {
    if (!sources) return [];
    if (catalogGroupFilter === 'ALL') return sources.readyDrawings;
    return sources.readyDrawings.filter(
      (i) => i.groupLabel === catalogGroupFilter
    );
  }, [catalogGroupFilter, sources]);

  const filteredTransformablePhotos = useMemo(() => {
    if (!sources) return [];
    if (photoGroupFilter === 'ALL') return sources.transformablePhotos;
    return sources.transformablePhotos.filter(
      (i) => i.groupLabel === photoGroupFilter
    );
  }, [photoGroupFilter, sources]);

  const handleDeviceFileSelect = async (file: File) => {
    setErrorMessage(null);
    const res = await validateSinglePhotoFile(file);
    if (!res.accepted) {
      setErrorMessage(res.rejected?.reason ?? 'Immagine non valida.');
      return;
    }
    const photo = res.accepted;
    if (deviceFileRef.current) {
      URL.revokeObjectURL(deviceFileRef.current.previewUrl);
    }
    setDeviceFile(photo);
    if (deviceIsReadyDrawing) {
      const cleanName = photo.name.replace(/\.[^.]+$/, '');
      selectCandidateForAssignment({
        kind: 'uploaded_drawing',
        file: photo.file,
        previewUrl: photo.previewUrl,
        label: cleanName,
      });
    }
  };

  const handleCustomPhotoUpload = async (file: File) => {
    setErrorMessage(null);
    const res = await validateSinglePhotoFile(file);
    if (!res.accepted) {
      setErrorMessage(res.rejected?.reason ?? 'Foto non valida.');
      return;
    }
    const photo = res.accepted;
    if (customPhotoFileRef.current) {
      URL.revokeObjectURL(customPhotoFileRef.current.previewUrl);
    }
    setCustomPhotoFile(photo);
    setCustomPhotoSourceId('');
    setCustomPhotoDataUrl('');
    setCustomPhotoPreviewUrl(photo.previewUrl);
    setShowPhotoPicker(false);
    setAlsoUpdateOriginalPhoto(true);
  };

  const handleTransformWithAi = async () => {
    setBusyKey('transform-ai');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const token = await getFreshToken();
      let preview: AdminTransformPhotoPreviewResponse;
      let label: string;

      if (generatorSourceKind === 'dataset_or_example') {
        if (!selectedPhotoSource) {
          setErrorMessage('Seleziona prima una foto dal dataset o dagli esempi.');
          return;
        }
        label = selectedPhotoSource.label.replace(/\.[^.]+$/, '');
        preview = await freeBooksClient.transformPhoto(
          {
            sourceId: selectedPhotoSource.sourceId,
            mode: aiMode,
            themeId: aiMode === 'creativa' ? aiThemeId : undefined,
            ageGroup: aiMode === 'creativa' ? aiAgeGroup : undefined,
            providerId: (aiProviderId || undefined) as ProviderId | undefined,
            promptVersion: aiPromptVersion || undefined,
          },
          token
        );
      } else {
        if (!deviceFile) {
          setErrorMessage('Carica prima una foto dal dispositivo.');
          return;
        }
        label = deviceFile.name.replace(/\.[^.]+$/, '');
        preview = await freeBooksClient.transformPhoto(
          {
            file: deviceFile.file,
            mode: aiMode,
            themeId: aiMode === 'creativa' ? aiThemeId : undefined,
            ageGroup: aiMode === 'creativa' ? aiAgeGroup : undefined,
            providerId: (aiProviderId || undefined) as ProviderId | undefined,
            promptVersion: aiPromptVersion || undefined,
          },
          token
        );
      }

      selectCandidateForAssignment({
        kind: 'transformed',
        label,
        preview,
      });
      if (
        generatorSourceKind === 'dataset_or_example' &&
        selectedPhotoSource?.suggestedCategory
      ) {
        setNewExampleCategory(selectedPhotoSource.suggestedCategory);
      }
      setStatusMessage(
        'Disegno generato con successo! Scegli qui sotto se salvarlo in un Libro Gratuito o negli Esempi della Landing.'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore trasformazione foto.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleAssignToBook = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedCandidate) return;

    setBusyKey('assign-book');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const token = await getFreshToken();
      let destBookId = targetBookId;

      if (createBookInline || books.length === 0) {
        const created = await freeBooksClient.createBook(
          {
            title: inlineBookTitle.trim(),
            accentTone: inlineBookTone,
            published: false,
          },
          token
        );
        destBookId = created.id;
        setCreateBookInline(false);
        setInlineBookTitle('');
      }

      if (!destBookId) {
        setErrorMessage('Seleziona o crea un libro gratuito di destinazione.');
        return;
      }

      let updated: FreeBookAdminDto;
      if (selectedCandidate.kind === 'catalog_source') {
        updated = await freeBooksClient.addPageToBook(
          destBookId,
          {
            title: assignPageTitle.trim(),
            sourceId: selectedCandidate.item.sourceId,
            mode: selectedCandidate.item.suggestedMode,
            themeId: selectedCandidate.item.suggestedThemeId,
            ageGroup: selectedCandidate.item.suggestedAgeGroup,
            setAsCover: assignSetAsCover,
          },
          token
        );
      } else if (selectedCandidate.kind === 'transformed') {
        updated = await freeBooksClient.addPageToBook(
          destBookId,
          {
            title: assignPageTitle.trim(),
            drawingDataUrl: selectedCandidate.preview.drawingDataUrl,
            mode: selectedCandidate.preview.mode,
            themeId: selectedCandidate.preview.themeId,
            ageGroup: selectedCandidate.preview.ageGroup,
            setAsCover: assignSetAsCover,
          },
          token
        );
      } else {
        updated = await freeBooksClient.addPageToBook(
          destBookId,
          {
            title: assignPageTitle.trim(),
            drawingFile: selectedCandidate.file,
            mode: 'fedele',
            setAsCover: assignSetAsCover,
          },
          token
        );
      }

      setBooks((prev) => {
        const exists = prev.some((b) => b.id === updated.id);
        return exists
          ? prev.map((b) => (b.id === updated.id ? updated : b))
          : [...prev, updated];
      });
      setSelectedBookId(updated.id);
      setTargetBookId(updated.id);
      setAssignSetAsCover(false);
      setStatusMessage(
        `Pagina «${assignPageTitle.trim()}» salvata nel libro «${updated.title}» (${updated.pages.length}/${updated.targetPages} pagine).`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore salvataggio pagina nel libro.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleAssignToExample = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedCandidate) return;

    setBusyKey('assign-example');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const token = await getFreshToken();

      const photoInput = customPhotoFile
        ? { photoFile: customPhotoFile.file }
        : customPhotoDataUrl
          ? { photoDataUrl: customPhotoDataUrl }
          : customPhotoSourceId
            ? { photoSourceId: customPhotoSourceId }
            : {};

      const primarySlotPayload =
        selectedCandidate.kind === 'catalog_source'
          ? assignDrawingRole === 'faithful'
            ? { faithfulSourceId: selectedCandidate.item.sourceId }
            : { creativeSourceId: selectedCandidate.item.sourceId }
          : selectedCandidate.kind === 'transformed'
            ? assignDrawingRole === 'faithful'
              ? { faithfulDataUrl: selectedCandidate.preview.drawingDataUrl }
              : { creativeDataUrl: selectedCandidate.preview.drawingDataUrl }
            : assignDrawingRole === 'faithful'
              ? { faithfulFile: selectedCandidate.file }
              : { creativeFile: selectedCandidate.file };

      let savedExample: LandingExampleAdminDto;
      if (exampleAssignMode === 'create') {
        const hasPhoto = Boolean(
          customPhotoFile || customPhotoDataUrl || customPhotoSourceId
        );
        if (!hasPhoto) {
          setErrorMessage(
            'Scegli o carica anche la foto originale prima di creare l’esempio.'
          );
          return;
        }

        const companionPayload = companionDrawingSourceId
          ? assignDrawingRole === 'faithful'
            ? { creativeSourceId: companionDrawingSourceId }
            : { faithfulSourceId: companionDrawingSourceId }
          : {};

        savedExample = await freeBooksClient.createLandingExample(
          {
            title: newExampleTitle.trim(),
            categoryLabel: newExampleCategory,
            published: newExamplePublished,
            ...(assignDrawingRole === 'creative' || companionDrawingSourceId
              ? { creativeThemeId: assignCreativeTheme }
              : {}),
            ...photoInput,
            ...primarySlotPayload,
            ...companionPayload,
          },
          token
        );
        setExamples((prev) => [...prev, savedExample]);
        setTargetExampleId(savedExample.id);
        setSelectedExampleEditId(savedExample.id);
        setStatusMessage(
          `Nuovo esempio «${savedExample.title}» creato e configurato per la landing page!`
        );
      } else {
        if (!targetExampleId) {
          setErrorMessage('Seleziona un esempio esistente da aggiornare.');
          return;
        }
        savedExample = await freeBooksClient.updateLandingExample(
          targetExampleId,
          {
            ...primarySlotPayload,
            ...(assignDrawingRole === 'creative'
              ? { creativeThemeId: assignCreativeTheme }
              : {}),
            ...(alsoUpdateOriginalPhoto ? photoInput : {}),
          },
          token
        );
        setExamples((prev) =>
          prev.map((ex) => (ex.id === savedExample.id ? savedExample : ex))
        );
        setSelectedExampleEditId(savedExample.id);
        setStatusMessage(
          `Esempio «${savedExample.title}» aggiornato sulla landing page!`
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Errore aggiornamento esempio della landing.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  // --- Books Tab handlers ---
  const handleCreateBook = async (event: FormEvent) => {
    event.preventDefault();
    if (!newBookTitle.trim()) return;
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
      setTargetBookId(created.id);
      setNewBookTitle('');
      setNewBookDesc('');
      setShowNewBookForm(false);
      setStatusMessage(
        `Libro «${created.title}» creato in bozza. Aggiungi i disegni dal Catalogo prima di pubblicarlo.`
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
    if (!activeBook) return;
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
      setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      setStatusMessage('Dettagli libro aggiornati.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore salvataggio dettagli.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleTogglePublishedBook = async (book: FreeBookAdminDto) => {
    setBusyKey(`pub:${book.id}`);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const token = await getFreshToken();
      const updated = await freeBooksClient.updateBook(
        book.id,
        { published: !book.published },
        token
      );
      setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      setStatusMessage(
        updated.published
          ? `«${updated.title}» pubblicato sulla landing!`
          : `«${updated.title}» spostato in bozza.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore cambio visibilità.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleMoveBook = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= books.length) return;
    setBusyKey(`move-book:${books[index].id}`);
    setErrorMessage(null);
    try {
      const token = await getFreshToken();
      const current = books[index];
      const neighbor = books[targetIdx];
      await Promise.all([
        freeBooksClient.updateBook(current.id, { sortOrder: targetIdx }, token),
        freeBooksClient.updateBook(neighbor.id, { sortOrder: index }, token),
      ]);
      await loadAll();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore riordino libri.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteBook = async (book: FreeBookAdminDto) => {
    setBusyKey(`del:${book.id}`);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const token = await getFreshToken();
      await freeBooksClient.deleteBook(book.id, token);
      const nextList = books.filter((b) => b.id !== book.id);
      setBooks(nextList);
      setSelectedBookId(nextList[0]?.id ?? null);
      setConfirmDeleteBookId(null);
      setStatusMessage(`Libro «${book.title}» eliminato.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore eliminazione libro.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleSetCover = async (pageId: string) => {
    if (!activeBook) return;
    setBusyKey(`cover:${pageId}`);
    setErrorMessage(null);
    try {
      const token = await getFreshToken();
      const updated = await freeBooksClient.updateBook(
        activeBook.id,
        { coverPageId: pageId },
        token
      );
      setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      setStatusMessage('Copertina del libro aggiornata.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore aggiornamento copertina.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleMovePage = async (index: number, delta: -1 | 1) => {
    if (!activeBook) return;
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= activeBook.pages.length) return;
    const ids = activeBook.pages.map((p) => p.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(nextIdx, 0, moved);

    setBusyKey(`move-page:${moved}`);
    setErrorMessage(null);
    try {
      const token = await getFreshToken();
      const updated = await freeBooksClient.updateBook(
        activeBook.id,
        { pageOrderIds: ids },
        token
      );
      setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore riordino pagine.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleRenamePage = async (pageId: string) => {
    if (!activeBook || !renamingPageTitle.trim()) return;
    setBusyKey(`rename:${pageId}`);
    setErrorMessage(null);
    try {
      const token = await getFreshToken();
      const updated = await freeBooksClient.updatePage(
        activeBook.id,
        pageId,
        { title: renamingPageTitle.trim() },
        token
      );
      setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      setRenamingPageId(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore modifica titolo pagina.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeletePage = async (pageId: string) => {
    if (!activeBook) return;
    setBusyKey(`del-page:${pageId}`);
    setErrorMessage(null);
    try {
      const token = await getFreshToken();
      const updated = await freeBooksClient.deletePage(
        activeBook.id,
        pageId,
        token
      );
      setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore rimozione pagina.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  // --- Landing Examples Tab handlers ---
  const handleToggleExamplePublished = async (ex: LandingExampleAdminDto) => {
    setBusyKey(`pub-ex:${ex.id}`);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const token = await getFreshToken();
      const updated = await freeBooksClient.updateLandingExample(
        ex.id,
        { published: !ex.published },
        token
      );
      setExamples((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setStatusMessage(
        updated.published
          ? `Esempio «${updated.title}» visibile sulla landing.`
          : `Esempio «${updated.title}» nascosto dal carosello.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore visibilità esempio.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleMoveExample = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= examples.length) return;
    setBusyKey(`move-ex:${examples[index].id}`);
    setErrorMessage(null);
    try {
      const token = await getFreshToken();
      const current = examples[index];
      const neighbor = examples[targetIdx];
      await Promise.all([
        freeBooksClient.updateLandingExample(
          current.id,
          { sortOrder: targetIdx },
          token
        ),
        freeBooksClient.updateLandingExample(
          neighbor.id,
          { sortOrder: index },
          token
        ),
      ]);
      await loadAll();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore riordino esempi.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveExampleMeta = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeExampleEdit) return;
    setBusyKey('save-ex-meta');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const token = await getFreshToken();
      const updated = await freeBooksClient.updateLandingExample(
        activeExampleEdit.id,
        {
          title: editExTitle.trim(),
          categoryLabel: editExCategory,
          ...(activeExampleEdit.hasCreative
            ? { creativeThemeId: editExCreativeTheme }
            : {}),
        },
        token
      );
      setExamples((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setStatusMessage(`Esempio «${updated.title}» salvato.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore salvataggio esempio.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleClearExampleSlot = async (
    ex: LandingExampleAdminDto,
    slot: 'faithful' | 'creative'
  ) => {
    setBusyKey(`clear-slot:${ex.id}:${slot}`);
    setErrorMessage(null);
    try {
      const token = await getFreshToken();
      const updated = await freeBooksClient.updateLandingExample(
        ex.id,
        slot === 'faithful' ? { clearFaithful: true } : { clearCreative: true },
        token
      );
      setExamples((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setStatusMessage(
        `Slot ${slot === 'faithful' ? 'Fedele' : 'Creativa'} rimosso da «${updated.title}».`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore rimozione disegno.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteExample = async (ex: LandingExampleAdminDto) => {
    setBusyKey(`del-ex:${ex.id}`);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const token = await getFreshToken();
      await freeBooksClient.deleteLandingExample(ex.id, token);
      const next = examples.filter((item) => item.id !== ex.id);
      setExamples(next);
      setSelectedExampleEditId(next[0]?.id ?? null);
      setConfirmDeleteExampleId(null);
      setStatusMessage(`Esempio «${ex.title}» eliminato.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Errore eliminazione esempio.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const candidatePreviewDataUrl = useMemo(() => {
    if (!selectedCandidate) return null;
    if (selectedCandidate.kind === 'catalog_source') {
      return selectedCandidate.item.previewDataUrl ?? null;
    }
    if (selectedCandidate.kind === 'transformed') {
      return selectedCandidate.preview.previewDataUrl;
    }
    return selectedCandidate.previewUrl;
  }, [selectedCandidate]);

  const candidateLabel = useMemo(() => {
    if (!selectedCandidate) return '';
    if (selectedCandidate.kind === 'catalog_source') {
      return selectedCandidate.item.label;
    }
    return selectedCandidate.label;
  }, [selectedCandidate]);

  const pairedSourceObj = useMemo(() => {
    if (customPhotoFile) {
      return {
        label: customPhotoFile.name,
        previewUrl: customPhotoFile.previewUrl,
      };
    }
    if (customPhotoPreviewUrl) {
      return {
        label: customPhotoSourceId
          ? sources?.transformablePhotos.find(
              (p) => p.sourceId === customPhotoSourceId
            )?.label ?? 'Foto originale abbinata'
          : 'Foto originale trasformata',
        previewUrl: customPhotoPreviewUrl,
      };
    }
    return null;
  }, [
    customPhotoFile,
    customPhotoPreviewUrl,
    customPhotoSourceId,
    sources?.transformablePhotos,
  ]);

  const renderAiTransformControls = () => (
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
    <div className="space-y-5">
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

      {/* Top Workspace Tabs + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Aree di curazione"
          className="cs-admin-subtabs"
        >
          <button
            type="button"
            role="tab"
            id="subtab-catalog"
            aria-selected={workspaceTab === 'catalog'}
            onClick={(e) => {
              setWorkspaceTab('catalog');
              e.currentTarget.scrollIntoView({
                block: 'nearest',
                inline: 'nearest',
              });
            }}
            className="cs-admin-subtab"
          >
            <FolderOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              1. Catalogo Immagini ({sources?.readyDrawings.length ?? 0})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            id="subtab-books"
            aria-selected={workspaceTab === 'books'}
            onClick={(e) => {
              setWorkspaceTab('books');
              e.currentTarget.scrollIntoView({
                block: 'nearest',
                inline: 'nearest',
              });
            }}
            className="cs-admin-subtab"
          >
            <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>2. Libri Gratuiti ({books.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            id="subtab-examples"
            aria-selected={workspaceTab === 'examples'}
            onClick={(e) => {
              setWorkspaceTab('examples');
              e.currentTarget.scrollIntoView({
                block: 'nearest',
                inline: 'nearest',
              });
            }}
            className="cs-admin-subtab"
          >
            <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>3. Esempi Landing ({examples.length})</span>
          </button>
        </div>

        <UiButton
          variant="secondary"
          size="compact"
          disabled={loading || Boolean(busyKey)}
          onClick={() => void loadAll()}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Aggiorna</span>
        </UiButton>
      </div>

      {/* PANEL 1: CATALOGO IMMAGINI -> SCEGLI LIBRO O ESEMPI */}
      <div
        role="tabpanel"
        aria-labelledby="subtab-catalog"
        hidden={workspaceTab !== 'catalog'}
      >
        <div className="space-y-5">
          <UiCard className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <h2 className="text-lg font-bold">
                  Elenco disegni disponibili (Prompt Lab ed Esempi)
                </h2>
                <p className="text-xs text-[var(--cs-ink-muted)]">
                  Clicca su un disegno già pronto oppure genera da una foto per assegnarlo a un Libro Gratuito o agli Esempi della Landing.
                </p>
              </div>

              <UiButton
                variant={showGenerator ? 'secondary' : 'yellow'}
                size="compact"
                onClick={() => setShowGenerator((v) => !v)}
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>
                  {showGenerator
                    ? 'Chiudi generatore / upload'
                    : '+ Trasforma foto / Carica dal dispositivo'}
                </span>
              </UiButton>
            </div>

            {/* Collapsible AI Transform / Device Upload Drawer */}
            {showGenerator ? (
              <div className="rounded-[12px] border-[3px] border-[var(--cs-border)] bg-[var(--cs-bg)]/60 p-4 space-y-4">
                <fieldset className="border-0 p-0 m-0 space-y-1.5">
                  <legend className="text-xs font-bold uppercase tracking-wide text-[var(--cs-ink-muted)]">
                    Origine nuova immagine
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    <UiChip
                      pressed={generatorSourceKind === 'dataset_or_example'}
                      onClick={() => setGeneratorSourceKind('dataset_or_example')}
                    >
                      Foto da Dataset o Esempi App (
                      {sources?.transformablePhotos.length ?? 0})
                    </UiChip>
                    <UiChip
                      pressed={generatorSourceKind === 'device'}
                      onClick={() => setGeneratorSourceKind('device')}
                    >
                      Carica file dal dispositivo
                    </UiChip>
                  </div>
                </fieldset>

                {generatorSourceKind === 'dataset_or_example' ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor="cat-photo-filter" className="text-xs font-bold">
                        Raccolta foto:
                      </label>
                      <select
                        id="cat-photo-filter"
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

                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6 max-h-[240px] overflow-y-auto pr-1">
                      {filteredTransformablePhotos.map((item) => {
                        const selected =
                          selectedPhotoSource?.sourceId === item.sourceId;
                        return (
                          <button
                            key={item.sourceId}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setSelectedPhotoSource(item)}
                            className={`flex flex-col gap-1 rounded-[10px] border-2 border-[var(--cs-border)] p-1.5 text-left cursor-pointer ${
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
                          </button>
                        );
                      })}
                    </div>

                    {renderAiTransformControls()}

                    <UiButton
                      variant="mint"
                      size="compact"
                      disabled={!selectedPhotoSource || Boolean(busyKey)}
                      onClick={() => void handleTransformWithAi()}
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {busyKey === 'transform-ai'
                          ? 'Trasformazione AI in corso…'
                          : 'Genera disegno da questa foto'}
                      </span>
                    </UiButton>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <UiFileButton
                        variant="secondary"
                        size="compact"
                        accept={ORDER_CONFIG.acceptedMimeTypes.join(',')}
                        onFileSelect={(file) => void handleDeviceFileSelect(file)}
                      >
                        <Upload className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {deviceFile
                            ? `Cambia file (${deviceFile.name})`
                            : 'Seleziona immagine dal dispositivo'}
                        </span>
                      </UiFileButton>

                      <fieldset className="border-0 p-0 m-0 flex flex-wrap gap-2">
                        <legend className="sr-only">Tipo di file caricato</legend>
                        <UiChip
                          pressed={!deviceIsReadyDrawing}
                          onClick={() => setDeviceIsReadyDrawing(false)}
                        >
                          È una foto (trasforma con AI)
                        </UiChip>
                        <UiChip
                          pressed={deviceIsReadyDrawing}
                          onClick={() => {
                            setDeviceIsReadyDrawing(true);
                            if (deviceFile) {
                              selectCandidateForAssignment({
                                kind: 'uploaded_drawing',
                                file: deviceFile.file,
                                previewUrl: deviceFile.previewUrl,
                                label: deviceFile.name.replace(/\.[^.]+$/, ''),
                              });
                            }
                          }}
                        >
                          È già un disegno B/N pronto
                        </UiChip>
                      </fieldset>
                    </div>

                    {deviceFile ? (
                      <div className="flex items-center gap-3 rounded-[10px] border-2 border-[var(--cs-border)] bg-white p-2.5">
                        <img
                          src={deviceFile.previewUrl}
                          alt={deviceFile.name}
                          className="h-14 w-14 rounded-[6px] border border-[var(--cs-border)] object-cover"
                        />
                        <div className="text-xs">
                          <p className="font-bold">{deviceFile.name}</p>
                          <p className="text-[var(--cs-ink-muted)] font-mono-num">
                            {deviceFile.width}×{deviceFile.height} px
                          </p>
                        </div>
                      </div>
                    ) : null}

                    {!deviceIsReadyDrawing ? (
                      <>
                        {renderAiTransformControls()}
                        <UiButton
                          variant="mint"
                          size="compact"
                          disabled={!deviceFile || Boolean(busyKey)}
                          onClick={() => void handleTransformWithAi()}
                        >
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {busyKey === 'transform-ai'
                              ? 'Trasformazione AI in corso…'
                              : 'Genera disegno con AI'}
                          </span>
                        </UiButton>
                      </>
                    ) : null}
                  </div>
                )}
              </div>
            ) : null}

            {/* Filter + Catalog Grid */}
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="catalog-group-filter" className="text-xs font-bold">
                Raccolta:
              </label>
              <select
                id="catalog-group-filter"
                value={catalogGroupFilter}
                onChange={(e) => setCatalogGroupFilter(e.target.value)}
                className="rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-2.5 py-1.5 text-xs font-bold"
              >
                <option value="ALL">
                  Tutte ({sources?.readyDrawings.length ?? 0})
                </option>
                {catalogGroups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            {loading ? (
              <p className="text-sm font-bold text-[var(--cs-ink-muted)]">
                Caricamento catalogo disegni…
              </p>
            ) : filteredCatalogDrawings.length === 0 ? (
              <p className="text-sm text-[var(--cs-ink-muted)]">
                Nessun disegno disponibile in questa raccolta.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6 max-h-[360px] overflow-y-auto pr-1">
                {filteredCatalogDrawings.map((item) => {
                  const isSelected =
                    selectedCandidate?.kind === 'catalog_source' &&
                    selectedCandidate.item.sourceId === item.sourceId;
                  return (
                    <button
                      key={item.sourceId}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() =>
                        selectCandidateForAssignment({
                          kind: 'catalog_source',
                          item,
                        })
                      }
                      className={`relative flex flex-col gap-1.5 rounded-[10px] border-2 border-[var(--cs-border)] p-2 text-left cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--cs-mint)] ring-2 ring-[var(--cs-border)]'
                          : 'bg-white hover:bg-[var(--cs-bg)]'
                      }`}
                    >
                      <span className="relative aspect-[1/1.3] w-full overflow-hidden rounded-[6px] border border-[var(--cs-border)] bg-white">
                        {item.previewDataUrl ? (
                          <img
                            src={item.previewDataUrl}
                            alt={item.label}
                            className="h-full w-full object-contain"
                          />
                        ) : null}
                        {item.pairedPhotoPreviewDataUrl ? (
                          <span
                            title="Ha la foto originale abbinata per gli esempi landing"
                            className="absolute bottom-1 right-1 inline-flex items-center gap-1 rounded-[5px] border border-[var(--cs-border)] bg-[var(--cs-yellow)] px-1 py-0.5 text-[9px] font-bold"
                          >
                            + Foto
                          </span>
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
            )}
          </UiCard>

          {/* Unified Destination Assignment Card */}
          {selectedCandidate && candidatePreviewDataUrl ? (
            <UiCard tone="sky" className="space-y-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start border-b-2 border-[var(--cs-border)]/15 pb-4">
                <div className="w-28 shrink-0 aspect-[1/1.35] overflow-hidden rounded-[10px] border-[3px] border-[var(--cs-border)] bg-white shadow-[3px_3px_0_var(--cs-border)]">
                  <img
                    src={candidatePreviewDataUrl}
                    alt={candidateLabel}
                    className="h-full w-full object-contain p-1"
                  />
                </div>

                <div className="flex-1 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <UiBadge tone="mint">Disegno selezionato</UiBadge>
                    {selectedCandidate.kind === 'transformed' ? (
                      <UiBadge tone="yellow" className="font-mono-num">
                        AI · $
                        {selectedCandidate.preview.estimatedCostUsd.toFixed(4)}
                      </UiBadge>
                    ) : null}
                  </div>
                  <h3 className="text-lg font-bold leading-snug">
                    {candidateLabel}
                  </h3>

                  <fieldset className="border-0 p-0 m-0 space-y-1.5">
                    <legend className="text-xs font-bold uppercase tracking-wide text-[var(--cs-ink-muted)]">
                      Dove vuoi usare questa immagine?
                    </legend>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <UiChip
                        pressed={assignDestination === 'book'}
                        subtitle="Aggiungi una pagina a un album A4 gratuito"
                        onClick={() => setAssignDestination('book')}
                      >
                        1. Metti in un Libro Gratuito
                      </UiChip>
                      <UiChip
                        pressed={assignDestination === 'example'}
                        subtitle="Mostra foto originale → disegno sulla Hero"
                        onClick={() => setAssignDestination('example')}
                      >
                        2. Metti negli Esempi Landing
                      </UiChip>
                    </div>
                  </fieldset>
                </div>
              </div>

              {/* BRANCH A: SAVE INTO FREE BOOK */}
              {assignDestination === 'book' ? (
                <form
                  onSubmit={(e) => void handleAssignToBook(e)}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="assign-target-book"
                          className="text-xs font-bold"
                        >
                          Libro gratuito di destinazione *
                        </label>
                        <button
                          type="button"
                          onClick={() => setCreateBookInline((v) => !v)}
                          className="text-xs font-bold underline cursor-pointer"
                        >
                          {createBookInline
                            ? 'Scegli libro esistente'
                            : '+ Crea nuovo libro'}
                        </button>
                      </div>

                      {createBookInline || books.length === 0 ? (
                        <div className="space-y-2 rounded-[10px] border-2 border-[var(--cs-border)] bg-white p-2.5">
                          <input
                            type="text"
                            required
                            maxLength={80}
                            placeholder="Titolo nuovo libro (es. Dinosauri)"
                            value={inlineBookTitle}
                            onChange={(e) => setInlineBookTitle(e.target.value)}
                            className="w-full rounded-[6px] border border-[var(--cs-border)] px-2.5 py-1.5 text-sm font-bold"
                          />
                          <div className="flex flex-wrap gap-1.5">
                            {FREE_BOOK_ACCENT_TONES.map((tone) => (
                              <button
                                key={tone}
                                type="button"
                                aria-pressed={inlineBookTone === tone}
                                onClick={() => setInlineBookTone(tone)}
                                className={`inline-flex items-center gap-1 rounded-[6px] border border-[var(--cs-border)] px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                                  inlineBookTone === tone
                                    ? 'bg-[var(--cs-mint)]'
                                    : 'bg-white'
                                }`}
                              >
                                <span
                                  className={`h-2.5 w-2.5 rounded-full border border-[var(--cs-border)] ${ACCENT_TONE_SWATCH[tone]}`}
                                />
                                <span>{ACCENT_TONE_LABELS[tone]}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <select
                          id="assign-target-book"
                          value={targetBookId}
                          onChange={(e) => setTargetBookId(e.target.value)}
                          className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-3 py-2 text-sm font-bold"
                        >
                          {books.map((b) => (
                            <option
                              key={b.id}
                              value={b.id}
                              disabled={b.pages.length >= MAX_FREE_BOOK_PAGES}
                            >
                              {b.title} ({b.pages.length}/{b.targetPages} pag.)
                              {!b.published ? ' · Bozza' : ''}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="assign-page-title"
                        className="block text-xs font-bold"
                      >
                        Titolo mostrato nel libro *
                      </label>
                      <input
                        id="assign-page-title"
                        type="text"
                        required
                        maxLength={80}
                        value={assignPageTitle}
                        onChange={(e) => setAssignPageTitle(e.target.value)}
                        className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-3 py-2 text-base font-bold"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={assignSetAsCover}
                      onChange={(e) => setAssignSetAsCover(e.target.checked)}
                      className="h-5 w-5 accent-[var(--cs-ink)]"
                    />
                    <span>Imposta anche come copertina del libro</span>
                  </label>

                  <UiButton
                    type="submit"
                    variant="mint"
                    size="compact"
                    disabled={busyKey === 'assign-book'}
                  >
                    {busyKey === 'assign-book'
                      ? 'Salvataggio…'
                      : 'Salva nel Libro Gratuito'}
                  </UiButton>
                </form>
              ) : (
                /* BRANCH B: SAVE INTO LANDING PAGE EXAMPLES */
                <form
                  onSubmit={(e) => void handleAssignToExample(e)}
                  className="space-y-4"
                >
                  <fieldset className="border-0 p-0 m-0 space-y-1.5">
                    <legend className="text-xs font-bold">
                      Operazione sugli Esempi Landing
                    </legend>
                    <div className="flex flex-wrap gap-2">
                      <UiChip
                        pressed={exampleAssignMode === 'create'}
                        onClick={() => setExampleAssignMode('create')}
                      >
                        Crea un nuovo esempio
                      </UiChip>
                      <UiChip
                        pressed={exampleAssignMode === 'update'}
                        disabled={examples.length === 0}
                        onClick={() => setExampleAssignMode('update')}
                      >
                        Aggiorna un esempio esistente
                      </UiChip>
                    </div>
                  </fieldset>

                  {/* Original Photo Box (Required on Create, optional on Update) */}
                  <div className="rounded-[10px] border-2 border-[var(--cs-border)] bg-white p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold">
                          Foto originale associata{' '}
                          {exampleAssignMode === 'create'
                            ? '(obbligatoria)'
                            : '(opzionale su aggiornamento)'}
                        </p>
                        <p className="text-[11px] text-[var(--cs-ink-muted)]">
                          Sulla landing gli esempi mostrano sempre prima la foto originale e sotto il disegno da colorare.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowPhotoPicker((v) => !v)}
                          className="rounded-[8px] border-2 border-[var(--cs-border)] bg-[var(--cs-yellow)] px-2.5 py-1.5 text-xs font-bold cursor-pointer"
                        >
                          {showPhotoPicker
                            ? 'Chiudi elenco foto'
                            : 'Scegli foto da Dataset / Esempi'}
                        </button>
                        <UiFileButton
                          variant="secondary"
                          size="compact"
                          accept={ORDER_CONFIG.acceptedMimeTypes.join(',')}
                          onFileSelect={(f) => void handleCustomPhotoUpload(f)}
                        >
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Carica foto</span>
                        </UiFileButton>
                      </div>
                    </div>

                    {pairedSourceObj ? (
                      <div className="flex items-center gap-3 rounded-[8px] border border-[var(--cs-border)] bg-[var(--cs-bg)]/50 p-2">
                        <img
                          src={pairedSourceObj.previewUrl}
                          alt={pairedSourceObj.label}
                          className="h-14 w-16 rounded-[6px] border border-[var(--cs-border)] object-cover"
                        />
                        <div className="text-xs">
                          <p className="font-bold">{pairedSourceObj.label}</p>
                          <p className="text-[var(--cs-ink-muted)]">
                            Pronta come Foto originale dell’esempio
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs font-bold text-[var(--cs-danger-ink)]">
                        Nessuna foto abbinata in automatico a questo disegno: scegline una qui sopra o caricala dal dispositivo.
                      </p>
                    )}

                    {showPhotoPicker ? (
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 max-h-[190px] overflow-y-auto pt-1">
                        {sources?.transformablePhotos.map((p) => {
                          const selected = customPhotoSourceId === p.sourceId;
                          return (
                            <button
                              key={p.sourceId}
                              type="button"
                              onClick={() => {
                                if (customPhotoFileRef.current) {
                                  URL.revokeObjectURL(
                                    customPhotoFileRef.current.previewUrl
                                  );
                                }
                                setCustomPhotoFile(null);
                                setCustomPhotoDataUrl('');
                                setCustomPhotoSourceId(p.sourceId);
                                setCustomPhotoPreviewUrl(p.previewDataUrl ?? '');
                                setShowPhotoPicker(false);
                                setAlsoUpdateOriginalPhoto(true);
                              }}
                              className={`flex flex-col gap-1 rounded-[8px] border-2 border-[var(--cs-border)] p-1 text-left cursor-pointer ${
                                selected ? 'bg-[var(--cs-mint)]' : 'bg-white'
                              }`}
                            >
                              {p.previewDataUrl ? (
                                <img
                                  src={p.previewDataUrl}
                                  alt={p.label}
                                  className="aspect-square w-full rounded-[4px] object-cover"
                                />
                              ) : null}
                              <span className="text-[10px] font-bold truncate">
                                {p.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>

                  {exampleAssignMode === 'create' ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <label
                            htmlFor="new-ex-title"
                            className="block text-xs font-bold"
                          >
                            Titolo esempio sulla landing *
                          </label>
                          <input
                            id="new-ex-title"
                            type="text"
                            required
                            maxLength={80}
                            value={newExampleTitle}
                            onChange={(e) => setNewExampleTitle(e.target.value)}
                            className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-3 py-2 text-base font-bold"
                          />
                        </div>

                        <fieldset className="border-0 p-0 m-0 space-y-1">
                          <legend className="text-xs font-bold">
                            Categoria (collega i filtri landing)
                          </legend>
                          <div className="flex flex-wrap gap-1.5">
                            {LANDING_EXAMPLE_CATEGORIES.map((cat) => (
                              <UiChip
                                key={cat}
                                pressed={newExampleCategory === cat}
                                onClick={() => setNewExampleCategory(cat)}
                              >
                                {cat}
                              </UiChip>
                            ))}
                          </div>
                        </fieldset>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <fieldset className="border-0 p-0 m-0 space-y-1">
                          <legend className="text-xs font-bold">
                            Slot di questo disegno
                          </legend>
                          <div className="flex flex-wrap gap-2">
                            <UiChip
                              pressed={assignDrawingRole === 'faithful'}
                              onClick={() => setAssignDrawingRole('faithful')}
                            >
                              Fedele alla foto
                            </UiChip>
                            <UiChip
                              pressed={assignDrawingRole === 'creative'}
                              onClick={() => setAssignDrawingRole('creative')}
                            >
                              Creativa
                            </UiChip>
                          </div>
                        </fieldset>

                        {assignDrawingRole === 'creative' ||
                        companionDrawingSourceId ? (
                          <div className="space-y-1">
                            <label
                              htmlFor="new-ex-theme"
                              className="block text-xs font-bold"
                            >
                              Etichetta tema creativa
                            </label>
                            <select
                              id="new-ex-theme"
                              value={assignCreativeTheme}
                              onChange={(e) =>
                                setAssignCreativeTheme(e.target.value as ThemeId)
                              }
                              className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-2.5 py-2 text-sm font-bold"
                            >
                              {BOOK_THEMES.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : null}
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="companion-drawing"
                          className="block text-xs font-bold"
                        >
                          Secondo disegno opzionale (
                          {assignDrawingRole === 'faithful'
                            ? 'Creativa'
                            : 'Fedele'}
                          )
                        </label>
                        <select
                          id="companion-drawing"
                          value={companionDrawingSourceId}
                          onChange={(e) =>
                            setCompanionDrawingSourceId(e.target.value)
                          }
                          className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-2.5 py-2 text-xs font-bold"
                        >
                          <option value="">
                            Nessun secondo disegno (mostra 1 disegno grande centrato)
                          </option>
                          {sources?.readyDrawings.map((d) => (
                            <option key={d.sourceId} value={d.sourceId}>
                              {d.label} ({d.groupLabel})
                            </option>
                          ))}
                        </select>
                      </div>

                      <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newExamplePublished}
                          onChange={(e) =>
                            setNewExamplePublished(e.target.checked)
                          }
                          className="h-5 w-5 accent-[var(--cs-ink)]"
                        />
                        <span>Pubblica subito nel carosello sulla Landing</span>
                      </label>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <label
                            htmlFor="target-existing-ex"
                            className="block text-xs font-bold"
                          >
                            Esempio da aggiornare *
                          </label>
                          <select
                            id="target-existing-ex"
                            value={targetExampleId}
                            onChange={(e) => setTargetExampleId(e.target.value)}
                            className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-3 py-2 text-sm font-bold"
                          >
                            {examples.map((ex) => (
                              <option key={ex.id} value={ex.id}>
                                {ex.title} ({ex.categoryLabel})
                                {!ex.published ? ' · Nascosto' : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        <fieldset className="border-0 p-0 m-0 space-y-1">
                          <legend className="text-xs font-bold">
                            Posizione da aggiornare
                          </legend>
                          <div className="flex flex-wrap gap-2">
                            <UiChip
                              pressed={assignDrawingRole === 'faithful'}
                              onClick={() => setAssignDrawingRole('faithful')}
                            >
                              Disegno Fedele
                            </UiChip>
                            <UiChip
                              pressed={assignDrawingRole === 'creative'}
                              onClick={() => setAssignDrawingRole('creative')}
                            >
                              Disegno Creativa
                            </UiChip>
                          </div>
                        </fieldset>
                      </div>

                      {assignDrawingRole === 'creative' ? (
                        <div className="space-y-1 max-w-xs">
                          <label
                            htmlFor="update-ex-theme"
                            className="block text-xs font-bold"
                          >
                            Etichetta tema creativa
                          </label>
                          <select
                            id="update-ex-theme"
                            value={assignCreativeTheme}
                            onChange={(e) =>
                              setAssignCreativeTheme(e.target.value as ThemeId)
                            }
                            className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-2.5 py-2 text-sm font-bold"
                          >
                            {BOOK_THEMES.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : null}

                      {pairedSourceObj ? (
                        <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={alsoUpdateOriginalPhoto}
                            onChange={(e) =>
                              setAlsoUpdateOriginalPhoto(e.target.checked)
                            }
                            className="h-5 w-5 accent-[var(--cs-ink)]"
                          />
                          <span>
                            Sostituisci anche la foto originale dell’esempio
                          </span>
                        </label>
                      ) : null}
                    </div>
                  )}

                  <UiButton
                    type="submit"
                    variant="mint"
                    size="compact"
                    disabled={busyKey === 'assign-example'}
                  >
                    {busyKey === 'assign-example'
                      ? 'Salvataggio esempio…'
                      : exampleAssignMode === 'create'
                        ? 'Salva nuovo Esempio Landing'
                        : 'Aggiorna Esempio Landing'}
                  </UiButton>
                </form>
              )}
            </UiCard>
          ) : null}
        </div>
      </div>

      {/* PANEL 2: LIBRI GRATUITI */}
      <div
        role="tabpanel"
        aria-labelledby="subtab-books"
        hidden={workspaceTab !== 'books'}
      >
        <div className="space-y-5">
          <UiCard className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <BookOpen className="h-5 w-5" aria-hidden="true" />
                  <span>Libri Tematici Free ({books.length})</span>
                </h2>
                <p className="text-xs text-[var(--cs-ink-muted)]">
                  Ogni libro ha copertina e fino a {MAX_FREE_BOOK_PAGES} disegni A4 scaricabili in PDF unico. L’ultimo elemento in fondo allo slider pubblico resta «Altri libri gratis in arrivo».
                </p>
              </div>

              <UiButton
                variant="mint"
                size="compact"
                onClick={() => setShowNewBookForm((v) => !v)}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Nuovo libro</span>
              </UiButton>
            </div>

            {showNewBookForm ? (
              <form
                onSubmit={(e) => void handleCreateBook(e)}
                className="rounded-[12px] border-[3px] border-[var(--cs-border)] bg-[var(--cs-bg)]/60 p-4 space-y-3"
              >
                <h3 className="text-base font-bold">
                  Crea un nuovo libro tematico gratuito
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label htmlFor="new-book-title" className="block text-xs font-bold">
                      Titolo libro *
                    </label>
                    <input
                      id="new-book-title"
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
              <p className="text-sm font-bold text-[var(--cs-ink-muted)]">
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
                    variant="yellow"
                    size="compact"
                    onClick={() => {
                      setAssignDestination('book');
                      setTargetBookId(activeBook.id);
                      setCreateBookInline(false);
                      setWorkspaceTab('catalog');
                    }}
                  >
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    <span>+ Scegli disegni dal Catalogo</span>
                  </UiButton>

                  <UiButton
                    variant={activeBook.published ? 'secondary' : 'mint'}
                    size="compact"
                    disabled={Boolean(busyKey)}
                    onClick={() => void handleTogglePublishedBook(activeBook)}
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
                onSubmit={(e) => void handleSaveBookDetails(e)}
                className="space-y-3"
              >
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

              <div className="space-y-3 pt-2 border-t-2 border-[var(--cs-border)]/15">
                <h4 className="text-sm font-bold">
                  Pagine attuali ({activeBook.pages.length}/{MAX_FREE_BOOK_PAGES} max)
                </h4>

                {activeBook.pages.length === 0 ? (
                  <UiCard tone="yellow" className="!p-4 text-sm font-bold">
                    Questo libro è ancora vuoto. Clicca «+ Scegli disegni dal Catalogo» per aggiungere pagine.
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
                                  <span>Copertina</span>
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
          ) : null}
        </div>
      </div>

      {/* PANEL 3: ESEMPI LANDING PAGE */}
      <div
        role="tabpanel"
        aria-labelledby="subtab-examples"
        hidden={workspaceTab !== 'examples'}
      >
        <div className="space-y-5">
          <UiCard className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <LayoutGrid className="h-5 w-5" aria-hidden="true" />
                  <span>
                    Esempi reali sulla Landing ({examples.length}/
                    {MAX_LANDING_EXAMPLES})
                  </span>
                </h2>
                <p className="text-xs text-[var(--cs-ink-muted)]">
                  Ogni esempio mostra la Foto originale in alto e 1 o 2 disegni da colorare sotto (Fedele e/o Creativa). Puoi riordinarli, modificarli o aggiungerne di nuovi dal Catalogo.
                </p>
              </div>

              <UiButton
                variant="mint"
                size="compact"
                onClick={() => {
                  setAssignDestination('example');
                  setExampleAssignMode('create');
                  setWorkspaceTab('catalog');
                }}
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                <span>+ Nuovo esempio dal Catalogo</span>
              </UiButton>
            </div>

            {examples.length === 0 ? (
              <p className="text-sm text-[var(--cs-ink-muted)]">
                Nessun esempio configurato. Aggiungine uno dal Catalogo Immagini.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {examples.map((ex, idx) => {
                  const isEditing = activeExampleEdit?.id === ex.id;
                  return (
                    <div
                      key={ex.id}
                      className={`flex flex-col justify-between gap-3 rounded-[12px] border-[3px] border-[var(--cs-border)] p-3 ${
                        isEditing
                          ? 'bg-[var(--cs-yellow)]/35 ring-2 ring-[var(--cs-border)] ring-offset-2'
                          : 'bg-white shadow-[3px_3px_0_var(--cs-border)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-bg)] px-1.5 py-0.5 text-[11px] font-bold font-mono-num">
                              #{idx + 1}
                            </span>
                            <UiBadge tone={ex.published ? 'mint' : 'white'}>
                              {ex.published ? 'Pubblicato' : 'Nascosto'}
                            </UiBadge>
                            <UiBadge tone="yellow">{ex.categoryLabel}</UiBadge>
                          </div>
                          <h3 className="font-bold text-base truncate">
                            {ex.title}
                          </h3>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0 || Boolean(busyKey)}
                            aria-label={`Sposta ${ex.title} prima`}
                            onClick={() => void handleMoveExample(idx, -1)}
                            className="rounded-[6px] border border-[var(--cs-border)] bg-white p-1 disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={
                              idx === examples.length - 1 || Boolean(busyKey)
                            }
                            aria-label={`Sposta ${ex.title} dopo`}
                            onClick={() => void handleMoveExample(idx, 1)}
                            className="rounded-[6px] border border-[var(--cs-border)] bg-white p-1 disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {/* 3-slot visual summary: Original Photo + Faithful + Creative */}
                      <div className="grid grid-cols-3 gap-2">
                        <div className="space-y-1">
                          <span className="block text-[10px] font-bold uppercase text-[var(--cs-ink-muted)]">
                            Foto orig.
                          </span>
                          <div className="aspect-square rounded-[6px] border border-[var(--cs-border)] bg-white overflow-hidden">
                            {ex.photoPreviewDataUrl ? (
                              <img
                                src={ex.photoPreviewDataUrl}
                                alt={`Foto: ${ex.title}`}
                                className="h-full w-full object-cover"
                              />
                            ) : null}
                          </div>
                        </div>

                        <div className="space-y-1">
                          <span className="block text-[10px] font-bold uppercase text-[var(--cs-ink-muted)]">
                            Fedele
                          </span>
                          <div className="aspect-[1/1.25] rounded-[6px] border border-[var(--cs-border)] bg-white overflow-hidden">
                            {ex.hasFaithful && ex.faithfulPreviewDataUrl ? (
                              <img
                                src={ex.faithfulPreviewDataUrl}
                                alt={`Fedele: ${ex.title}`}
                                className="h-full w-full object-contain p-0.5"
                              />
                            ) : (
                              <span className="grid h-full w-full place-items-center text-[10px] text-[var(--cs-ink-muted)] text-center px-1">
                                —
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="space-y-1">
                          <span className="block text-[10px] font-bold uppercase text-[var(--cs-ink-muted)] truncate">
                            {ex.creativeThemeId
                              ? `Creativa · ${ex.creativeThemeId}`
                              : 'Creativa'}
                          </span>
                          <div className="aspect-[1/1.25] rounded-[6px] border border-[var(--cs-border)] bg-white overflow-hidden">
                            {ex.hasCreative && ex.creativePreviewDataUrl ? (
                              <img
                                src={ex.creativePreviewDataUrl}
                                alt={`Creativa: ${ex.title}`}
                                className="h-full w-full object-contain p-0.5"
                              />
                            ) : (
                              <span className="grid h-full w-full place-items-center text-[10px] text-[var(--cs-ink-muted)] text-center px-1">
                                —
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--cs-border)]/15">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedExampleEditId(ex.id)}
                            className={`rounded-[6px] border border-[var(--cs-border)] px-2.5 py-1 text-xs font-bold cursor-pointer ${
                              isEditing
                                ? 'bg-[var(--cs-mint)]'
                                : 'bg-white hover:bg-[var(--cs-yellow)]'
                            }`}
                          >
                            Modifica
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyKey)}
                            onClick={() => void handleToggleExamplePublished(ex)}
                            className="rounded-[6px] border border-[var(--cs-border)] bg-white px-2.5 py-1 text-xs font-bold hover:bg-[var(--cs-sky)] cursor-pointer"
                          >
                            {ex.published ? 'Nascondi' : 'Pubblica'}
                          </button>
                        </div>

                        {confirmDeleteExampleId === ex.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDeleteExample(ex)}
                              className="rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-danger-bg)] px-2 py-1 text-[11px] font-bold text-[var(--cs-danger-ink)] cursor-pointer"
                            >
                              Conferma
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteExampleId(null)}
                              className="rounded-[6px] border border-[var(--cs-border)] bg-white px-2 py-1 text-[11px] font-bold cursor-pointer"
                            >
                              Annulla
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteExampleId(ex.id)}
                            aria-label={`Elimina esempio ${ex.title}`}
                            className="rounded-[6px] border border-[var(--cs-border)] bg-[var(--cs-danger-bg)] p-1 text-[var(--cs-danger-ink)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </UiCard>

          {activeExampleEdit ? (
            <UiCard className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--cs-border)]/15 pb-3">
                <h3 className="text-lg font-bold">
                  Modifica esempio: «{activeExampleEdit.title}»
                </h3>

                <div className="flex flex-wrap gap-2">
                  <UiButton
                    variant="yellow"
                    size="compact"
                    onClick={() => {
                      setAssignDestination('example');
                      setExampleAssignMode('update');
                      setTargetExampleId(activeExampleEdit.id);
                      setAssignDrawingRole('faithful');
                      setWorkspaceTab('catalog');
                    }}
                  >
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    <span>Cambia Fedele / Creativa dal Catalogo</span>
                  </UiButton>
                </div>
              </div>

              <form
                onSubmit={(e) => void handleSaveExampleMeta(e)}
                className="space-y-3"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      htmlFor="edit-ex-title"
                      className="block text-xs font-bold"
                    >
                      Titolo *
                    </label>
                    <input
                      id="edit-ex-title"
                      type="text"
                      required
                      maxLength={80}
                      value={editExTitle}
                      onChange={(e) => setEditExTitle(e.target.value)}
                      className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-3 py-2 text-base font-bold"
                    />
                  </div>

                  {activeExampleEdit.hasCreative ? (
                    <div className="space-y-1">
                      <label
                        htmlFor="edit-ex-theme"
                        className="block text-xs font-bold"
                      >
                        Tema etichetta Creativa
                      </label>
                      <select
                        id="edit-ex-theme"
                        value={editExCreativeTheme}
                        onChange={(e) =>
                          setEditExCreativeTheme(e.target.value as ThemeId)
                        }
                        className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-3 py-2 text-sm font-bold"
                      >
                        {BOOK_THEMES.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                </div>

                <fieldset className="border-0 p-0 m-0 space-y-1">
                  <legend className="text-xs font-bold">Categoria</legend>
                  <div className="flex flex-wrap gap-2">
                    {LANDING_EXAMPLE_CATEGORIES.map((cat) => (
                      <UiChip
                        key={cat}
                        pressed={editExCategory === cat}
                        onClick={() => setEditExCategory(cat)}
                      >
                        {cat}
                      </UiChip>
                    ))}
                  </div>
                </fieldset>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {activeExampleEdit.hasFaithful &&
                    activeExampleEdit.hasCreative ? (
                      <>
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() =>
                            void handleClearExampleSlot(
                              activeExampleEdit,
                              'faithful'
                            )
                          }
                          className="rounded-[8px] border border-[var(--cs-border)] bg-white px-2.5 py-1.5 text-xs font-bold hover:bg-[var(--cs-danger-bg)] cursor-pointer"
                        >
                          Rimuovi slot Fedele
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() =>
                            void handleClearExampleSlot(
                              activeExampleEdit,
                              'creative'
                            )
                          }
                          className="rounded-[8px] border border-[var(--cs-border)] bg-white px-2.5 py-1.5 text-xs font-bold hover:bg-[var(--cs-danger-bg)] cursor-pointer"
                        >
                          Rimuovi slot Creativa
                        </button>
                      </>
                    ) : null}
                  </div>

                  <UiButton
                    type="submit"
                    variant="mint"
                    size="compact"
                    disabled={busyKey === 'save-ex-meta'}
                  >
                    {busyKey === 'save-ex-meta' ? 'Salvo…' : 'Salva modifiche esempio'}
                  </UiButton>
                </div>
              </form>
            </UiCard>
          ) : null}
        </div>
      </div>
    </div>
  );
}
