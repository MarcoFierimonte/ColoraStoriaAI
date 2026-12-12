import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Download,
  FileJson,
  RefreshCw,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../modules/auth';
import {
  CREDIT_PACKAGES,
  fakeDoorApiClient,
  type AdminFakeDoorSummaryResponse,
  type FakeDoorPackageId,
} from '../modules/fake-door';
import { ModalDialog, UiBadge, UiButton, UiCard, UiIcon } from './ui';

function formatDateTime(ms: number): string {
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function AdminFakeDoorPanel() {
  const { authReady, isAdmin, idToken, refreshIdToken } = useAuth();
  const intentsHeadingId = useId();

  const [summary, setSummary] = useState<AdminFakeDoorSummaryResponse | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const idTokenRef = useRef<string | null>(idToken);
  useEffect(() => {
    idTokenRef.current = idToken;
  }, [idToken]);

  const getFreshToken = useCallback(async (): Promise<string | null> => {
    const token = (await refreshIdToken(false)) ?? idTokenRef.current;
    return token ?? null;
  }, [refreshIdToken]);

  const loadSummary = useCallback(async () => {
    if (!authReady || !isAdmin) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) {
        setErrorMsg('Token amministratore non disponibile.');
        return;
      }
      const next = await fakeDoorApiClient.fetchAdminSummary(token, 150);
      setSummary(next);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossibile caricare le metriche Fake Door.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [authReady, getFreshToken, isAdmin]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const handleDeleteIntent = async (intentId: string) => {
    if (!window.confirm('Eliminare questo evento di intento Fake Door?')) {
      return;
    }
    setBusyId(intentId);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) return;
      await fakeDoorApiClient.deleteIntent(token, intentId);
      setStatusMsg('Evento intento eliminato.');
      await loadSummary();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Impossibile eliminare l’evento.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleResetMetrics = async () => {
    setIsResetting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const token = await getFreshToken();
      if (!token) {
        setErrorMsg('Token amministratore non disponibile.');
        return;
      }
      const res = await fakeDoorApiClient.resetMetrics(token);
      setResetModalOpen(false);
      setStatusMsg(
        `Metriche azzerate: eliminati ${res.deletedIntents} intenti e ${res.deletedTrials} prove.`
      );
      await loadSummary();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossibile azzerare le metriche Fake Door.'
      );
    } finally {
      setIsResetting(false);
    }
  };

  const handleExportCsv = () => {
    if (!summary) return;
    const headers = [
      'id',
      'packageId',
      'mode',
      'themeId',
      'ageGroup',
      'utmSource',
      'utmMedium',
      'utmCampaign',
      'referrerHost',
      'trialGranted',
      'createdAtIso',
    ];
    const rows = summary.recentIntents.map((intent) =>
      [
        intent.id,
        intent.packageId,
        intent.mode ?? '',
        intent.themeId ?? '',
        intent.ageGroup ?? '',
        intent.utmSource ?? '',
        intent.utmMedium ?? '',
        intent.utmCampaign ?? '',
        intent.referrerHost ?? '',
        intent.trialGranted ? 'true' : 'false',
        new Date(intent.createdAtMs).toISOString(),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    downloadBlob(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      `coloraricordi-fake-door-intents-${new Date().toISOString().slice(0, 10)}.csv`
    );
  };

  const handleExportJson = () => {
    if (!summary) return;
    const json = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        kpis: summary.kpis,
        recentIntents: summary.recentIntents,
      },
      null,
      2
    );
    downloadBlob(
      new Blob([json], { type: 'application/json;charset=utf-8' }),
      `coloraricordi-fake-door-intents-${new Date().toISOString().slice(0, 10)}.json`
    );
  };

  const kpis = summary?.kpis;
  const hasAnyMetrics = Boolean(
    kpis &&
      (kpis.totalUniqueIntents > 0 ||
        kpis.totalTrialsGranted > 0 ||
        kpis.totalTrialsUsed > 0)
  );
  const maxPackageCount = kpis
    ? Math.max(
        1,
        ...Object.values(kpis.packageCounts)
      )
    : 1;
  const maxModeCount = kpis
    ? Math.max(
        1,
        kpis.modeCounts.fedele,
        kpis.modeCounts.creativa,
        kpis.modeCounts.unknown
      )
    : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <UiBadge tone="yellow" size="md">
              <UiIcon icon={TrendingUp} size="xs" />
              <span>Fake Door</span>
            </UiBadge>
          </div>
          <p className="text-sm text-[var(--cs-ink-muted)]">
            Metriche di validazione acquisto e prove omaggio da 1 pagina.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <UiButton
            variant="secondary"
            size="compact"
            loading={isLoading}
            disabled={isResetting}
            onClick={() => void loadSummary()}
          >
            <UiIcon icon={RefreshCw} size="xs" />
            <span>Aggiorna</span>
          </UiButton>
          <UiButton
            variant="secondary"
            size="compact"
            disabled={!hasAnyMetrics || isLoading || isResetting}
            onClick={() => setResetModalOpen(true)}
          >
            <UiIcon icon={Trash2} size="xs" />
            <span>Azzera metriche</span>
          </UiButton>
        </div>
      </div>

      {errorMsg ? (
        <UiCard tone="danger" padding="compact" role="alert" className="text-sm font-bold">
          {errorMsg}
        </UiCard>
      ) : null}

      {statusMsg ? (
        <UiCard tone="mint" padding="compact" role="status" className="text-sm font-bold">
          {statusMsg}
        </UiCard>
      ) : null}

      {kpis ? (
        <>
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <UiCard padding="compact" elevation="sm">
              <p className="text-xs font-bold uppercase text-[var(--cs-ink-muted)]">
                Intenti unici ("Paga")
              </p>
              <p className="mt-1 text-2xl font-black font-mono-num">
                {kpis.totalUniqueIntents}
              </p>
            </UiCard>
            <UiCard padding="compact" elevation="sm" tone="mint">
              <p className="text-xs font-bold uppercase text-[var(--cs-ink-muted)]">
                Prove concesse
              </p>
              <p className="mt-1 text-2xl font-black font-mono-num">
                {kpis.totalTrialsGranted}
              </p>
            </UiCard>
            <UiCard padding="compact" elevation="sm" tone="yellow">
              <p className="text-xs font-bold uppercase text-[var(--cs-ink-muted)]">
                Prove usate
              </p>
              <p className="mt-1 text-2xl font-black font-mono-num">
                {kpis.totalTrialsUsed}
              </p>
            </UiCard>
          </div>

          {/* Breakdown bars */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <UiCard padding="default" className="space-y-3">
              <h3 className="text-sm font-black uppercase tracking-wide">
                Pacchetti scelti
              </h3>
              <div className="space-y-2.5">
                {CREDIT_PACKAGES.map((pkg) => {
                  const count =
                    kpis.packageCounts[pkg.id as FakeDoorPackageId] ?? 0;
                  const widthPct = Math.round((count / maxPackageCount) * 100);
                  return (
                    <div key={pkg.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>
                          {pkg.name} ({pkg.credits} pag. · {pkg.priceLabel})
                        </span>
                        <span className="font-mono-num">{count}</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full border-2 border-[var(--cs-border)] bg-[var(--cs-bg)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--cs-yellow)]"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </UiCard>

            <UiCard padding="default" className="space-y-3">
              <h3 className="text-sm font-black uppercase tracking-wide">
                Modalità scelta
              </h3>
              <div className="space-y-2.5">
                {(
                  [
                    ['Fedele', kpis.modeCounts.fedele, 'bg-[var(--cs-mint)]'],
                    [
                      'Creativa',
                      kpis.modeCounts.creativa,
                      'bg-[var(--cs-pink)]',
                    ],
                    [
                      'Non indicata',
                      kpis.modeCounts.unknown,
                      'bg-[var(--cs-lavender)]',
                    ],
                  ] as const
                ).map(([label, count, colorClass]) => {
                  const widthPct = Math.round((count / maxModeCount) * 100);
                  return (
                    <div key={label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>{label}</span>
                        <span className="font-mono-num">{count}</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full border-2 border-[var(--cs-border)] bg-[var(--cs-bg)] overflow-hidden">
                        <div
                          className={`h-full ${colorClass}`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </UiCard>

            <UiCard padding="default" className="space-y-3">
              <h3 className="text-sm font-black uppercase tracking-wide">
                Origini (UTM / Referrer)
              </h3>
              {kpis.sourceCounts.length === 0 ? (
                <p className="text-xs text-[var(--cs-ink-muted)]">
                  Nessuna sorgente registrata.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs font-bold">
                  {kpis.sourceCounts.map((src) => (
                    <li
                      key={src.label}
                      className="flex items-center justify-between gap-2 border-b border-neutral-200 pb-1 last:border-b-0"
                    >
                      <span className="truncate">{src.label}</span>
                      <UiBadge tone="white" className="font-mono-num">
                        {src.count}
                      </UiBadge>
                    </li>
                  ))}
                </ul>
              )}
            </UiCard>
          </div>

          {/* Recent Intents Table + Export */}
          <UiCard padding="default" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3
                id={intentsHeadingId}
                className="text-base font-black uppercase tracking-wide"
              >
                Ultimi intenti registrati ({summary.recentIntents.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <UiButton
                  variant="secondary"
                  size="sm"
                  disabled={summary.recentIntents.length === 0}
                  onClick={handleExportCsv}
                >
                  <UiIcon icon={Download} size="xs" />
                  <span>Esporta CSV</span>
                </UiButton>
                <UiButton
                  variant="secondary"
                  size="sm"
                  disabled={summary.recentIntents.length === 0}
                  onClick={handleExportJson}
                >
                  <UiIcon icon={FileJson} size="xs" />
                  <span>Esporta JSON</span>
                </UiButton>
              </div>
            </div>

            {summary.recentIntents.length === 0 ? (
              <p className="text-sm text-[var(--cs-ink-muted)]">
                Nessun click su Paga registrato finora.
              </p>
            ) : (
              <div
                className="cs-table-wrap"
                tabIndex={0}
                role="region"
                aria-labelledby={intentsHeadingId}
              >
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b-2 border-[var(--cs-border)] bg-[var(--cs-bg)]">
                      <th className="p-2.5 font-black">Data</th>
                      <th className="p-2.5 font-black">Pacchetto</th>
                      <th className="p-2.5 font-black">Modalità / Tema</th>
                      <th className="p-2.5 font-black">Origine</th>
                      <th className="p-2.5 font-black">Omaggio</th>
                      <th className="p-2.5 font-black text-right">Azioni</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.recentIntents.map((intent) => (
                      <tr
                        key={intent.id}
                        className="border-b border-neutral-200 last:border-b-0"
                      >
                        <th scope="row" className="p-2.5 font-mono-num whitespace-nowrap">
                          {formatDateTime(intent.createdAtMs)}
                        </th>
                        <td className="p-2.5 font-bold">{intent.packageId}</td>
                        <td className="p-2.5">
                          {intent.mode ?? '—'}
                          {intent.themeId ? ` · ${intent.themeId}` : ''}
                          {intent.ageGroup ? ` (${intent.ageGroup})` : ''}
                        </td>
                        <td className="p-2.5">
                          {intent.utmSource || intent.referrerHost || 'Diretto'}
                        </td>
                        <td className="p-2.5">
                          <UiBadge tone={intent.trialGranted ? 'mint' : 'white'}>
                            {intent.trialGranted ? 'Concesso' : 'No'}
                          </UiBadge>
                        </td>
                        <td className="p-2.5 text-right">
                          <UiButton
                            variant="secondary"
                            size="sm"
                            disabled={busyId === intent.id}
                            loading={busyId === intent.id}
                            aria-label="Elimina intento"
                            onClick={() => void handleDeleteIntent(intent.id)}
                          >
                            <UiIcon icon={Trash2} size="xs" />
                          </UiButton>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </UiCard>
        </>
      ) : null}

      <ModalDialog
        open={resetModalOpen}
        title="Azzerare le metriche Fake Door?"
        titleAs="h1"
        closeLabel="Chiudi finestra azzeramento metriche"
        onRequestClose={() => {
          if (!isResetting) setResetModalOpen(false);
        }}
      >
        {resetModalOpen ? (
          <div className="px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-1 space-y-4 text-left">
            <UiCard tone="danger" padding="compact" elevation="flat">
              <p className="text-sm font-bold leading-relaxed">
                Questa azione elimina definitivamente tutti gli intenti
                registrati ({kpis?.totalUniqueIntents ?? 0}) e azzera i contatori
                di prove concesse ({kpis?.totalTrialsGranted ?? 0}) e prove
                usate ({kpis?.totalTrialsUsed ?? 0}).
              </p>
            </UiCard>
            <p className="text-xs font-medium text-[var(--cs-ink-muted)] leading-relaxed">
              Utile per ripartire da zero dopo i test interni prima di lanciare
              i Pin su Pinterest. L’operazione non è reversibile.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <UiButton
                type="button"
                variant="yellow"
                loading={isResetting}
                disabled={isResetting}
                onClick={() => void handleResetMetrics()}
                className="flex-1 justify-center"
              >
                <UiIcon icon={Trash2} size="xs" />
                <span>Sì, azzera tutto</span>
              </UiButton>
              <UiButton
                type="button"
                variant="secondary"
                size="compact"
                disabled={isResetting}
                onClick={() => setResetModalOpen(false)}
              >
                Annulla
              </UiButton>
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </div>
  );
}
