import { isValidElement, type ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { Button } from '../Button/Button';
import { IconButton } from '../IconButton/IconButton';

export interface StoreHeaderLabels {
  cart: string;
  menu: string;
  /** « Panier, 3 articles » */
  cartWithCount: (count: number) => string;
}

const DEFAULT_LABELS: StoreHeaderLabels = {
  cart: 'Panier',
  menu: 'Menu',
  cartWithCount: (n) => `Panier, ${n} ${n > 1 ? 'articles' : 'article'}`,
};

/** A logo picture sized by the header (any aspect ratio, never cropped). */
export interface StoreLogo {
  src: string;
  /** Use an empty string when the name beside it says the same thing. */
  alt: string;
}

function isStoreLogo(logo: unknown): logo is StoreLogo {
  return typeof logo === 'object' && logo !== null && !isValidElement(logo) && 'src' in logo;
}

export interface StoreHeaderProps extends CommonProps {
  /** Store name, set in the display face. */
  name: string;
  /** Logo before the name: `{ src, alt }` (sized by the header) or any node. The name stays as text. */
  logo?: StoreLogo | ReactNode;
  /** Link of the name and logo (home). */
  homeHref?: string;
  /** Search slot, usually a `SearchField`. Wide row on phones, in the bar from md. */
  search?: ReactNode;
  /** Account slot (sign-in button, later). Omit it when there is no account yet. */
  account?: ReactNode;
  /**
   * Ready-made account action: icon-only button below md (keeps the store name readable), button with
   * this label from md. Use it instead of `account`.
   */
  accountLabel?: string;
  onAccountClick?: () => void;
  /** Items in the cart. */
  cartCount: number;
  onCartClick?: () => void;
  /** Phones only: shows a menu button before the name. */
  onMenuClick?: () => void;
  labels?: Partial<StoreHeaderLabels>;
}

/** Sticky storefront header. Compact on phones (menu button, icon-only cart, search on its own row). */
export function StoreHeader({
  name,
  logo,
  homeHref,
  search,
  account,
  accountLabel,
  onAccountClick,
  cartCount,
  onCartClick,
  onMenuClick,
  labels,
  className,
  id,
  'data-testid': testId,
}: StoreHeaderProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const brand = (
    <>
      {isStoreLogo(logo) ? (
        <span className="kl-sh__logo kl-sh__logo--img">
          <img src={logo.src} alt={logo.alt} />
        </span>
      ) : (
        logo && <span className="kl-sh__logo">{logo}</span>
      )}
      <span className="kl-sh__name">{name}</span>
    </>
  );
  return (
    <header className={cx('kl-sh', className)} id={id} data-testid={testId}>
      <div className="kl-sh__bar">
        {onMenuClick && (
          <span className="kl-sh__menu">
            <IconButton icon="menu" label={l.menu} variant="ghost" onClick={onMenuClick} />
          </span>
        )}
        {homeHref ? (
          <a className="kl-sh__brand" href={homeHref}>
            {brand}
          </a>
        ) : (
          <div className="kl-sh__brand">{brand}</div>
        )}
        {search && <div className="kl-sh__search">{search}</div>}
        <div className="kl-sh__tools">
          {account}
          {accountLabel && (
            <>
              <span className="kl-sh__acc-compact">
                <IconButton
                  icon="user"
                  label={accountLabel}
                  variant="ghost"
                  onClick={onAccountClick}
                />
              </span>
              <span className="kl-sh__acc-full">
                <Button variant="secondary" icon="user" onClick={onAccountClick}>
                  {accountLabel}
                </Button>
              </span>
            </>
          )}
          <Button
            variant="primary"
            icon="cart"
            className={cx('kl-sh__cart', cartCount <= 0 && 'kl-sh__cart--empty')}
            onClick={onCartClick}
            aria-label={l.cartWithCount(cartCount)}
          >
            <span className="kl-sh__cart-label">{l.cart}</span>
            {cartCount > 0 && (
              <Badge tone="blush" className="kl-sh__count">
                {cartCount > 99 ? '99+' : cartCount}
              </Badge>
            )}
          </Button>
        </div>
      </div>
    </header>
  );
}
