import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  MessageSquareText,
  RefreshCw,
  Star,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../modules/auth';
import {
  deleteAdminFeedbackApi,
  listAdminFeedbackApi,
  type FeedbackAnalyticsSummary,
  type FeedbackRatingDistribution,
  type UserFeedbackRecord,
} from '../modules/feedback';
import { UiBadge, UiButton, UiCard } from './ui';

type SourceFilter = 'all' | 'post_generation' | 'landing_generic';
type RatingFilter = 'all' | '5' | '4' | '3' | '2' | '1' | 'unrated';
type ModeFilter = 'all' | 'fedele' | 'creativa';

const THEME_LABELS: Record<string, string> = {
  pirati: 'Pirati',
  unicorni: 'Unicorni',
  draghi: 'Draghi',
  spazio: 'Spazio',
  dinosauri: 'Dinosauri',
  principessa: 'Principessa',
};

function formatDateTime(ms: number): string {
  if (!ms) return '—';
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

function getRatingBadgeTone(rating: number): 'mint' | 'yellow' | 'pink' {
  if (rating >= 4) return 'mint';
  if (rating === 3) return 'yellow';
  return 'pink';
}

function buildSummaryFromItems(
  items: readonly UserFeedbackRecord[]
): FeedbackAnalyticsSummary {
  const distribution: FeedbackRatingDistribution = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };
  let postGenerationCount = 0;
  let landingGenericCount = 0;
  let ratedCount = 0;
  let ratingSum = 0;
  let withPhotoCommentCount = 0;
  let withGeneralFeedbackCount = 0;

  for (const item of items) {
    if (item.source === 'post_generation') postGenerationCount += 1;
    else if (item.source === 'landing_generic') landingGenericCount += 1;
    if (
      typeof item.photoRating === 'number' &&
      item.photoRating >= 1 &&
      item.photoRating <= 5
    ) {
      ratedCount += 1;
      ratingSum += item.photoRating;
      distribution[item.photoRating as 1 | 2 | 3 | 4 | 5] += 1;
    }
    if (item.photoComment) withPhotoCommentCount += 1;
    if (item.generalFeedback) withGeneralFeedbackCount += 1;
  }

  return {
    totalCount: items.length,
    postGenerationCount,
    landingGenericCount,
    ratedCount,
    averageRating:
      ratedCount > 0 ? Number((ratingSum / ratedCount).toFixed(2)) : null,
    ratingDistribution: distribution,
    withPhotoCommentCount,
    withGeneralFeedbackCount,
  };
}

function escapeCsvCell(value: string): string {
  const normalized = value.replace(/\r?\n/g, ' ');
  if (/[",;]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

function triggerFileDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * Admin console panel displaying anonymous user feedback metrics, distribution, filters, and export.
 */
export function AdminFeedbackPanel() {
  const { authReady, isAdmin, idToken, refreshIdToken } = useAuth();
  const [items, setItems] = useState<UserFeedbackRecord[]>([]);
  const [serverSummary, setServerSummary] =
    useState<FeedbackAnalyticsSummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [ratingFilter, setRatingFilter] = useState<RatingFilter>('all');
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all');
  const [onlyWithText, setOnlyWithText] = useState(false);

  const idTokenRef = useRef<string | null>(idToken);
  useEffect(() => {
    idTokenRef.current = idToken;
  }, [idToken]);

  const loadFeedback = useCallback(async () => {
    if (!authReady || !isAdmin) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const freshToken = (await refreshIdToken(false)) ?? idTokenRef.current;
      const res = await listAdminFeedbackApi(freshToken, 200);
      setItems(res.items);
      setServerSummary(res.summary);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossibile caricare i feedback degli utenti.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [authReady, isAdmin, refreshIdToken]);

  useEffect(() => {
    if (authReady && isAdmin) {
      void loadFeedback();
    } else {
      setItems([]);
      setServerSummary(null);
    }
  }, [authReady, isAdmin, loadFeedback]);

  const summary = useMemo(
    () => serverSummary ?? buildSummaryFromItems(items),
    [serverSummary, items]
  );

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (sourceFilter !== 'all' && item.source !== sourceFilter) {
        return false;
      }
      if (ratingFilter === 'unrated') {
        if (item.photoRating !== null) return false;
      } else if (ratingFilter !== 'all') {
        if (item.photoRating !== Number(ratingFilter)) return false;
      }
      if (modeFilter !== 'all') {
        if (item.generationContext?.mode !== modeFilter) return false;
      }
      if (onlyWithText) {
        if (!item.photoComment && !item.generalFeedback) return false;
      }
      return true;
    });
  }, [items, sourceFilter, ratingFilter, modeFilter, onlyWithText]);

  if (!isAdmin) return null;

  const handleDelete = async (feedbackId: string) => {
    setDeletingId(feedbackId);
    setErrorMsg(null);
    try {
      const freshToken = (await refreshIdToken(false)) ?? idTokenRef.current;
      await deleteAdminFeedbackApi(feedbackId, freshToken);
      setItems((prev) => {
        const next = prev.filter((item) => item.id !== feedbackId);
        setServerSummary(buildSummaryFromItems(next));
        return next;
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossibile eliminare il feedback.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'id',
      'data_ora',
      'origine',
      'voto_foto',
      'modalita',
      'tema',
      'eta',
      'commento_foto',
      'feedback_generico',
    ];
    const rows = filteredItems.map((item) =>
      [
        item.id,
        item.createdAtMs ? new Date(item.createdAtMs).toISOString() : '',
        item.source,
        item.photoRating !== null ? String(item.photoRating) : '',
        item.generationContext?.mode ?? '',
        item.generationContext?.themeId ?? '',
        item.generationContext?.ageGroup ?? '',
        item.photoComment ?? '',
        item.generalFeedback ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    const csvContent = `\uFEFF${[headers.join(','), ...rows].join('\n')}`;
    triggerFileDownload(
      new Blob([csvContent], { type: 'text/csv;charset=utf-8' }),
      'colorastoria-feedback-anonimi.csv'
    );
  };

  const handleExportJson = () => {
    const jsonContent = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        totalExported: filteredItems.length,
        summary,
        items: filteredItems,
      },
      null,
      2
    );
    triggerFileDownload(
      new Blob([jsonContent], { type: 'application/json;charset=utf-8' }),
      'colorastoria-feedback-anonimi.json'
    );
  };

  return (
    <section
      aria-label="Analisi feedback anonimi utenti"
      className="cs-card space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--cs-ink-muted)]">
            Raccolta Anonima · Post-Generazione &amp; Landing
          </p>
          <h3 className="text-lg font-bold text-[var(--cs-ink)]">
            Feedback Utenti ({summary.totalCount})
          </h3>
        </div>
        <UiButton
          variant="secondary"
          size="compact"
          disabled={isLoading}
          onClick={() => void loadFeedback()}
        >
          <RefreshCw
            className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Aggiorna</span>
        </UiButton>
      </div>

      {errorMsg ? (
        <UiCard tone="danger" className="!p-3 text-sm font-bold" role="alert">
          {errorMsg}
        </UiCard>
      ) : null}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-bg)] p-3">
          <p className="text-xs font-bold text-[var(--cs-ink-muted)]">
            Totale feedback
          </p>
          <p className="mt-1 text-xl font-bold font-mono-num text-[var(--cs-ink)]">
            {summary.totalCount}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-[var(--cs-ink-muted)] font-mono-num">
            {summary.postGenerationCount} post-gen · {summary.landingGenericCount}{' '}
            landing
          </p>
        </div>

        <div className="rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-yellow)]/55 p-3">
          <p className="text-xs font-bold text-[var(--cs-ink-muted)]">
            Voto medio foto
          </p>
          <p className="mt-1 text-xl font-bold font-mono-num text-[var(--cs-ink)] flex items-center gap-1.5">
            <Star
              className="h-5 w-5 fill-[var(--cs-ink)] text-[var(--cs-ink)]"
              aria-hidden="true"
            />
            <span>
              {summary.averageRating !== null
                ? `${summary.averageRating.toFixed(2)} / 5`
                : '—'}
            </span>
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-[var(--cs-ink-muted)] font-mono-num">
            su {summary.ratedCount}{' '}
            {summary.ratedCount === 1 ? 'valutazione' : 'valutazioni'}
          </p>
        </div>

        <div className="rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-mint)]/45 p-3">
          <p className="text-xs font-bold text-[var(--cs-ink-muted)]">
            Commenti sui disegni
          </p>
          <p className="mt-1 text-xl font-bold font-mono-num text-[var(--cs-ink)]">
            {summary.withPhotoCommentCount}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-[var(--cs-ink-muted)]">
            note specifiche sulla foto
          </p>
        </div>

        <div className="rounded-[10px] border-2 border-[var(--cs-border)] bg-[var(--cs-lavender)]/45 p-3">
          <p className="text-xs font-bold text-[var(--cs-ink-muted)]">
            Feedback generici
          </p>
          <p className="mt-1 text-xl font-bold font-mono-num text-[var(--cs-ink)]">
            {summary.withGeneralFeedbackCount}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-[var(--cs-ink-muted)]">
            suggerimenti generali
          </p>
        </div>
      </div>

      {/* Rating Distribution Bar Chart (5★ down to 1★) */}
      <div className="rounded-[12px] border-2 border-[var(--cs-border)] bg-[var(--cs-bg)]/60 p-4 space-y-2.5">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--cs-ink-muted)]">
          Distribuzione voti foto (1–5 stelle)
        </p>
        <div className="space-y-2">
          {([5, 4, 3, 2, 1] as const).map((star) => {
            const count = summary.ratingDistribution[star] ?? 0;
            const pct =
              summary.ratedCount > 0
                ? Math.round((count / summary.ratedCount) * 100)
                : 0;
            const barColor =
              star >= 4
                ? 'bg-[var(--cs-mint)]'
                : star === 3
                  ? 'bg-[var(--cs-yellow)]'
                  : 'bg-[var(--cs-pink)]';

            return (
              <div
                key={star}
                className="grid grid-cols-[54px_1fr_76px] items-center gap-3 text-xs font-bold"
              >
                <span className="inline-flex items-center gap-1 font-mono-num">
                  <span>{star}</span>
                  <Star
                    className="h-3.5 w-3.5 fill-[var(--cs-ink)] text-[var(--cs-ink)]"
                    aria-hidden="true"
                  />
                </span>
                <div className="h-4 w-full overflow-hidden rounded-[6px] border-2 border-[var(--cs-border)] bg-white">
                  <div
                    className={`h-full ${barColor} transition-[width] duration-200`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-right font-mono-num text-[var(--cs-ink-muted)]">
                  {count} ({pct}%)
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filters & Export Controls */}
      <search className="rounded-[12px] border-2 border-[var(--cs-border)] bg-white p-3.5 space-y-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block space-y-1">
            <span className="text-xs font-bold">Origine</span>
            <select
              value={sourceFilter}
              onChange={(event) =>
                setSourceFilter(event.target.value as SourceFilter)
              }
              className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-2.5 py-2 text-xs font-bold"
            >
              <option value="all">Tutte ({items.length})</option>
              <option value="post_generation">
                Post-generazione ({summary.postGenerationCount})
              </option>
              <option value="landing_generic">
                Landing generico ({summary.landingGenericCount})
              </option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-bold">Voto foto</span>
            <select
              value={ratingFilter}
              onChange={(event) =>
                setRatingFilter(event.target.value as RatingFilter)
              }
              className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-2.5 py-2 text-xs font-bold"
            >
              <option value="all">Tutti i voti</option>
              <option value="5">5 stelle</option>
              <option value="4">4 stelle</option>
              <option value="3">3 stelle</option>
              <option value="2">2 stelle</option>
              <option value="1">1 stella</option>
              <option value="unrated">Senza voto</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-bold">Modalità generazione</span>
            <select
              value={modeFilter}
              onChange={(event) =>
                setModeFilter(event.target.value as ModeFilter)
              }
              className="w-full rounded-[8px] border-2 border-[var(--cs-border)] bg-white px-2.5 py-2 text-xs font-bold"
            >
              <option value="all">Tutte le modalità</option>
              <option value="fedele">Fedele</option>
              <option value="creativa">Creativa</option>
            </select>
          </label>

          <div className="flex items-end pb-1">
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={onlyWithText}
                onChange={(event) => setOnlyWithText(event.target.checked)}
                className="h-5 w-5 accent-[var(--cs-ink)]"
              />
              <span>Solo con testo/commento</span>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--cs-border)]/15 pt-2.5">
          <p className="text-xs font-bold text-[var(--cs-ink-muted)] font-mono-num">
            Visualizzati: {filteredItems.length} su {items.length}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={filteredItems.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-[8px] border-2 border-[var(--cs-border)] bg-[var(--cs-yellow)] px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Esporta CSV</span>
            </button>
            <button
              type="button"
              disabled={filteredItems.length === 0}
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-[8px] border-2 border-[var(--cs-border)] bg-[var(--cs-sky)] px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Esporta JSON</span>
            </button>
          </div>
        </div>
      </search>

      {/* Feedback List */}
      {filteredItems.length === 0 ? (
        <div className="rounded-[12px] border-2 border-dashed border-[var(--cs-border)]/45 bg-[var(--cs-bg)]/50 p-8 text-center space-y-2">
          <MessageSquareText
            className="mx-auto h-7 w-7 text-[var(--cs-ink-muted)]"
            aria-hidden="true"
          />
          <p className="text-sm font-bold text-[var(--cs-ink)]">
            {items.length === 0
              ? 'Nessun feedback raccolto al momento.'
              : 'Nessun feedback corrisponde ai filtri selezionati.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item, idx) => {
            const isDeleting = deletingId === item.id;
            const ctx = item.generationContext;
            return (
              <article
                key={item.id}
                className={`rounded-[12px] border-2 border-[var(--cs-border)] bg-white p-4 space-y-3 ${
                  idx >= 8 ? 'cs-deferred-card' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold font-mono-num text-[var(--cs-ink-muted)]">
                      {formatDateTime(item.createdAtMs)}
                    </span>

                    <UiBadge
                      tone={
                        item.source === 'post_generation' ? 'mint' : 'lavender'
                      }
                    >
                      {item.source === 'post_generation'
                        ? 'Post-generazione'
                        : 'Landing'}
                    </UiBadge>

                    {item.photoRating !== null ? (
                      <UiBadge
                        tone={getRatingBadgeTone(item.photoRating)}
                        className="inline-flex items-center gap-1 font-mono-num"
                      >
                        <Star
                          className="h-3 w-3 fill-current"
                          aria-hidden="true"
                        />
                        <span>{item.photoRating}/5</span>
                      </UiBadge>
                    ) : null}

                    {ctx ? (
                      <UiBadge tone="white">
                        {ctx.mode === 'fedele'
                          ? 'Fedele'
                          : `Creativa${
                              ctx.themeId
                                ? ` · ${THEME_LABELS[ctx.themeId] ?? ctx.themeId}`
                                : ''
                            }${ctx.ageGroup ? ` · ${ctx.ageGroup}` : ''}`}
                      </UiBadge>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => void handleDelete(item.id)}
                    aria-label="Elimina feedback"
                    className="inline-flex items-center gap-1 rounded-[8px] border-2 border-[var(--cs-border)] bg-[var(--cs-danger-bg)] px-2.5 py-1 text-xs font-bold text-[var(--cs-danger-ink)] cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isDeleting ? 'Elimino…' : 'Elimina'}</span>
                  </button>
                </div>

                {item.photoComment ? (
                  <div className="rounded-[8px] border-2 border-[var(--cs-border)]/20 bg-[var(--cs-bg)]/60 p-3 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--cs-ink-muted)]">
                      Commento sul disegno
                    </p>
                    <p className="text-sm text-[var(--cs-ink)] whitespace-pre-wrap break-words">
                      {item.photoComment}
                    </p>
                  </div>
                ) : null}

                {item.generalFeedback ? (
                  <div className="rounded-[8px] border-2 border-[var(--cs-border)]/20 bg-[var(--cs-sky)]/55 p-3 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--cs-ink-muted)]">
                      Feedback generico
                    </p>
                    <p className="text-sm text-[var(--cs-ink)] whitespace-pre-wrap break-words">
                      {item.generalFeedback}
                    </p>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
