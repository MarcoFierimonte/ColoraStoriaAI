import { SITE_TEMPLATE } from '../../config/siteTemplate';

export interface NavbarProps {
  isOnAdminPage?: boolean;
  onLogoClick: () => void;
}

export function Navbar({
  isOnAdminPage = false,
  onLogoClick,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b-2 border-[var(--cs-border)]/15 bg-[var(--cs-bg)]/95 backdrop-blur-sm">
      <div
        className={isOnAdminPage ? 'mx-auto max-w-[1220px] px-4' : 'cs-wrap'}
      >
        <nav
          className="flex items-center justify-center py-3"
          aria-label="Principale"
        >
          <a
            href="/"
            className="cs-logo"
            onClick={(event) => {
              event.preventDefault();
              onLogoClick();
            }}
          >
            {SITE_TEMPLATE.brand.name}
          </a>
        </nav>
      </div>
    </header>
  );
}
