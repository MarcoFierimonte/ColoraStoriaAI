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
    <header className="cs-navbar">
      <div className={isOnAdminPage ? 'cs-wrap-admin' : 'cs-wrap'}>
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
