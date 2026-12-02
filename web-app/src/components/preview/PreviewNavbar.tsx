import { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  FlaskConical,
  LogOut,
  Menu,
  ShieldCheck,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import type { AdminServiceTab } from '../../config/adminRoutes';
import { LEGAL_ROUTES, type LegalRouteSlug } from '../../config/legalRoutes';
import type { AccessSessionResponse } from '../../modules/beta-access';
import { PREVIEW_COPY } from './previewCopy';

export interface PreviewNavbarProps {
  isAdmin: boolean;
  userEmail: string | null;
  accessSession: AccessSessionResponse | null;
  onSwitchToCurrent: () => void;
  onNavigateAdmin: (tab?: AdminServiceTab) => void;
  onNavigateLegal: (slug: LegalRouteSlug) => void;
  onSignOut: () => void;
}

export function PreviewNavbar({
  isAdmin,
  userEmail,
  accessSession,
  onSwitchToCurrent,
  onNavigateAdmin,
  onNavigateLegal,
  onSignOut,
}: PreviewNavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuGroupRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const menuPanelId = useId();
  const supportsPopover =
    typeof HTMLElement !== 'undefined' &&
    Object.hasOwn(HTMLElement.prototype, 'popover');

  useEffect(() => {
    if (supportsPopover || !menuOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (
        menuGroupRef.current &&
        event.target instanceof Node &&
        !menuGroupRef.current.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [menuOpen, supportsPopover]);

  const closeAndRun = (action: () => void) => {
    const popoverEl = popoverRef.current as
      | (HTMLDivElement & { hidePopover?: () => void })
      | null;
    if (popoverEl && supportsPopover && popoverEl.matches(':popover-open')) {
      popoverEl.hidePopover?.();
    }
    setMenuOpen(false);
    action();
  };

  const activeInvite =
    accessSession?.accessSource === 'invite' ? accessSession.invite : null;

  return (
    <header className="cs-p-nav-sticky">
      <div className="cs-p-nav-inner">
        <div className="cs-p-wrap">
          <nav
            className="flex items-center justify-between gap-3 py-2"
            aria-label="Navigazione principale"
          >
            <a
              href="/preview"
              className="cs-p-logo"
              onClick={(event) => {
                event.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <span>{PREVIEW_COPY.brandName}</span>
            </a>

            <div
              className="relative flex items-center gap-2 sm:gap-3"
              ref={menuGroupRef}
            >
              <div className="hidden md:flex items-center gap-1">
                <a
                  href="#crea"
                  className="rounded-[9px] px-3 py-1.5 text-sm font-bold text-[var(--cs-p-ink)] hover:bg-[var(--cs-p-surface)] transition-colors"
                >
                  {PREVIEW_COPY.nav.createLabel}
                </a>
                <a
                  href="#libri-gratuiti"
                  className="rounded-[9px] px-3 py-1.5 text-sm font-bold text-[var(--cs-p-muted)] hover:bg-[var(--cs-p-surface)] hover:text-[var(--cs-p-ink)] transition-colors"
                >
                  {PREVIEW_COPY.nav.freeBooksLabel}
                </a>
              </div>

              {isAdmin ? (
                <span className="inline-flex items-center gap-1 rounded-[9px] border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-mint)] px-2.5 py-1 text-xs font-bold">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Admin</span>
                </span>
              ) : activeInvite ? (
                <span className="inline-flex items-center gap-1.5 rounded-[9px] border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-mint)] px-2.5 py-1 text-xs font-bold font-mono-num">
                  <Ticket className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">{activeInvite.label} ·</span>
                  <span>
                    {activeInvite.remainingGenerations}/
                    {activeInvite.maxGenerations}
                  </span>
                </span>
              ) : null}

              <button
                type="button"
                popoverTarget={menuPanelId}
                aria-label={
                  menuOpen
                    ? PREVIEW_COPY.nav.menuCloseLabel
                    : PREVIEW_COPY.nav.menuOpenLabel
                }
                aria-expanded={menuOpen}
                aria-controls={menuPanelId}
                onClick={() => {
                  if (!supportsPopover) {
                    setMenuOpen((prev) => !prev);
                  }
                }}
                className={`cs-p-nav-trigger inline-flex items-center justify-center gap-1.5 h-[42px] min-w-[42px] px-2.5 sm:px-3.5 rounded-[11px] border-2 border-[var(--cs-p-border)] text-[var(--cs-p-ink)] shadow-[2.5px_2.5px_0_var(--cs-p-border)] cursor-pointer transition-[translate,box-shadow,background-color] active:[translate:2px_2px] active:shadow-none ${
                  menuOpen
                    ? 'bg-[var(--cs-p-mint)]'
                    : 'bg-[var(--cs-p-surface)] hover:bg-[var(--cs-p-yellow)]'
                }`}
              >
                {menuOpen ? (
                  <X className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Menu className="h-5 w-5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline text-sm font-bold">
                  {menuOpen ? 'Chiudi' : 'Menu'}
                </span>
              </button>

              <div
                ref={popoverRef}
                id={menuPanelId}
                popover="auto"
                hidden={!supportsPopover && !menuOpen}
                aria-label="Menu rapido e area Admin"
                onToggle={(event) => {
                  setMenuOpen(event.newState === 'open');
                }}
                className="cs-p-nav-popover space-y-3"
              >
                <div className="space-y-1.5">
                  <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-[var(--cs-p-muted)]">
                    App
                  </p>
                  <button
                    type="button"
                    onClick={() => closeAndRun(onSwitchToCurrent)}
                    className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-lavender)]/45 px-2.5 py-2 text-left text-sm font-bold hover:bg-[var(--cs-p-yellow)] cursor-pointer"
                  >
                    <ArrowLeftRight
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{PREVIEW_COPY.nav.switchItemLabel}</span>
                  </button>
                  <a
                    href="#crea"
                    onClick={() => closeAndRun(() => {})}
                    className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-2 text-left text-sm font-bold text-[var(--cs-p-ink)] hover:border-[var(--cs-p-border)] hover:bg-[var(--cs-p-bg)]"
                  >
                    <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Crea pagina da colorare</span>
                  </a>
                  <a
                    href="#libri-gratuiti"
                    onClick={() => closeAndRun(() => {})}
                    className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-2 text-left text-sm font-bold text-[var(--cs-p-ink)] hover:border-[var(--cs-p-border)] hover:bg-[var(--cs-p-bg)]"
                  >
                    <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Libri da colorare gratuiti</span>
                  </a>
                </div>

                <div className="border-t-2 border-[var(--cs-p-border)]/20 pt-3 space-y-1.5">
                  <div className="flex items-center justify-between px-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--cs-p-muted)]">
                      Console Admin
                    </p>
                    {isAdmin ? (
                      <span className="rounded-[6px] border border-[var(--cs-p-border)] bg-[var(--cs-p-mint)] px-1.5 py-0.5 text-[10px] font-bold">
                        Attivo
                      </span>
                    ) : null}
                  </div>

                  {isAdmin ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          closeAndRun(() => onNavigateAdmin('prompt-lab'))
                        }
                        className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-mint)]/55 px-2.5 py-2 text-left text-sm font-bold hover:bg-[var(--cs-p-mint)] cursor-pointer"
                      >
                        <FlaskConical
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Laboratorio Prompt &amp; Batch</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          closeAndRun(() => onNavigateAdmin('free-books'))
                        }
                        className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-2 text-left text-sm font-bold hover:border-[var(--cs-p-border)] hover:bg-[var(--cs-p-bg)] cursor-pointer"
                      >
                        <BookOpen
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Libri Free &amp; Esempi</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          closeAndRun(() => onNavigateAdmin('invites'))
                        }
                        className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-2 text-left text-sm font-bold hover:border-[var(--cs-p-border)] hover:bg-[var(--cs-p-bg)] cursor-pointer"
                      >
                        <Ticket
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Gestione Inviti Beta</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          closeAndRun(() => onNavigateAdmin('telemetry'))
                        }
                        className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-2 text-left text-sm font-bold hover:border-[var(--cs-p-border)] hover:bg-[var(--cs-p-bg)] cursor-pointer"
                      >
                        <BarChart3
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Telemetria &amp; Costi</span>
                      </button>
                      {userEmail ? (
                        <p className="px-2.5 pt-1 text-[11px] font-mono-num text-[var(--cs-p-muted)] truncate">
                          {userEmail}
                        </p>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => closeAndRun(onSignOut)}
                        className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-1.5 text-left text-xs font-bold text-[#8f1d2c] hover:border-[var(--cs-p-border)] hover:bg-[#ffe4e8] cursor-pointer"
                      >
                        <LogOut
                          className="h-3.5 w-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Disconnetti Admin</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        closeAndRun(() => onNavigateAdmin('prompt-lab'))
                      }
                      className="w-full flex items-center gap-2.5 rounded-[8px] border-2 border-[var(--cs-p-border)] bg-[var(--cs-p-yellow)] px-2.5 py-2 text-left text-sm font-bold hover:bg-[var(--cs-p-mint)] cursor-pointer"
                    >
                      <ShieldCheck
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Area Admin (Riservata)</span>
                    </button>
                  )}
                </div>

                <div className="border-t-2 border-[var(--cs-p-border)]/20 pt-2.5 flex flex-wrap gap-x-3 gap-y-1 px-2 text-xs font-bold text-[var(--cs-p-muted)]">
                  {(
                    Object.entries(LEGAL_ROUTES) as Array<
                      [LegalRouteSlug, (typeof LEGAL_ROUTES)[LegalRouteSlug]]
                    >
                  ).map(([slug, legalRoute]) => (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => closeAndRun(() => onNavigateLegal(slug))}
                      className="underline decoration-2 underline-offset-2 hover:text-[var(--cs-p-ink)] cursor-pointer"
                    >
                      {legalRoute.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </nav>
        </div>
      </div>
    </header>
  );
}
