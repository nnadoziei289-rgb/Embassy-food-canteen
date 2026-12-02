import { Menu, ShoppingBag, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatNaira } from '../data/embassyData';
import EmbassyLogo from './EmbassyLogo';

interface NavbarProps {
  cartCount: number;
  cartSubtotal: number;
  onOpenCart: () => void;
}

const NAV_LINKS = [
  { label: 'Menu', href: '#menu' },
  { label: 'Dining & VIP', href: '#dining' },
  { label: 'Reservations', href: '#reservations' },
  { label: 'Catering', href: '#catering' },
  { label: 'Location', href: '#location' },
];

export default function Navbar({ cartCount, cartSubtotal, onOpenCart }: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isCompact, setIsCompact] = useState(false);
  const [badgeBumping, setBadgeBumping] = useState(false);
  const lastScrollY = useRef(0);
  const prevCartCount = useRef(cartCount);

  // Trigger a ~300ms bump on the cart badge whenever items are added
  useEffect(() => {
    if (cartCount > prevCartCount.current) {
      setBadgeBumping(true);
      const timer = window.setTimeout(() => setBadgeBumping(false), 320);
      prevCartCount.current = cartCount;
      return () => window.clearTimeout(timer);
    }
    prevCartCount.current = cartCount;
  }, [cartCount]);

  // Sticky header compacts on scroll down and returns to full size on scroll up
  useEffect(() => {
    let rafId: number | null = null;

    const updateNav = () => {
      rafId = null;
      const currentY = window.scrollY;

      if (mobileMenuOpen || currentY <= 48) {
        setIsCompact(false);
      } else if (currentY > lastScrollY.current + 6) {
        setIsCompact(true);
      } else if (currentY < lastScrollY.current - 6) {
        setIsCompact(false);
      }

      lastScrollY.current = currentY;
    };

    const handleScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(updateNav);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [mobileMenuOpen]);

  return (
    <header className="sticky top-0 z-40 bg-[#FAF5EC] border-b border-[rgba(29,25,23,0.12)]">
      <div
        className={`max-w-6xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 md:gap-8 min-w-0 transition-[padding] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isCompact ? 'py-1' : 'py-2'
        }`}
      >
        {/* Zone 1: Brand Lockup with Embassy Food Canteen Logo */}
        <a
          href="#top"
          className="inline-flex items-center gap-2 sm:gap-2.5 font-display text-base sm:text-xl font-semibold tracking-tight text-[#1D1917] hover:text-[#A61C24] transition-colors whitespace-nowrap truncate min-w-0"
        >
          <EmbassyLogo className="h-9 sm:h-10 w-auto shrink-0" />
          <span className="truncate">Embassy Food Canteen</span>
        </a>

        {/* Zone 2: Concise Single-Line Navigation Links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 lg:gap-7 text-sm font-medium text-[#59504A] min-w-0"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="editorial-link py-1 hover:text-[#A61C24] transition-colors duration-180 whitespace-nowrap shrink-0"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: 1 Primary Action + Mobile Menu Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            aria-label={
              cartCount > 0
                ? `Open cart with ${cartCount} items totaling ${formatNaira(cartSubtotal)}`
                : 'Open cart'
            }
            className={`menu-btn inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 min-h-[44px] rounded-[10px] border text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              cartCount > 0
                ? 'border-[#A61C24] bg-[#A61C24] text-white hover:bg-[#84141B]'
                : 'border-[#1D1917] text-[#1D1917] hover:bg-[#A61C24] hover:border-[#A61C24] hover:text-white'
            } ${badgeBumping ? 'cart-badge-bump' : ''}`}
          >
            <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Cart</span>
            {cartCount > 0 && (
              <span
                className={`tabular-nums text-[11px] sm:text-xs bg-[#FAF5EC] text-[#A61C24] font-semibold px-1.5 py-0.5 rounded-[6px] ${
                  badgeBumping ? 'cart-badge-bump' : ''
                }`}
              >
                {cartCount}
                <span className="hidden sm:inline"> · {formatNaira(cartSubtotal)}</span>
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-[10px] border border-[rgba(29,25,23,0.16)] bg-[#FFFDF9] text-[#1D1917] hover:bg-[#F3EAD9] transition-colors duration-180 cursor-pointer shrink-0"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="panel-fade-in md:hidden border-t border-[rgba(29,25,23,0.12)] bg-[#FAF5EC] px-4 py-2"
        >
          <div className="flex flex-col divide-y divide-[rgba(29,25,23,0.1)]">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="py-3 min-h-[44px] flex items-center text-base font-medium text-[#1D1917] hover:text-[#A61C24] transition-colors duration-180"
              >
                {link.label}
              </a>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
