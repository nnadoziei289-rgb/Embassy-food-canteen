import { Clock, MapPin, Navigation, Phone, Store } from 'lucide-react';
import { HERO_MEDIA, RESTAURANT_INFO } from '../data/embassyData';
import { useScrollReveal } from '../hooks/useScrollReveal';
import AdireDivider from './AdireDivider';
import EmbassyLogo from './EmbassyLogo';
import JaleyemiMapSection from './JaleyemiMapSection';
import PWAInstallButton from './PWAInstallButton';

interface LocationAndFooterProps {
  onOpenStaffPortal: () => void;
  onOpenOrderTracker: () => void;
}

export default function LocationAndFooter({
  onOpenStaffPortal,
  onOpenOrderTracker,
}: LocationAndFooterProps) {
  const { ref: footerRef, visible: footerVisible } = useScrollReveal<HTMLElement>();

  return (
    <footer
      id="location"
      ref={footerRef}
      className="bg-[#1D1917] text-[#FAF5EC] pt-14 sm:pt-20 pb-20 md:pb-10"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10 sm:space-y-12 min-w-0">
        {/* Sparing Adire Geometric Header Divider */}
        <AdireDivider tone="dark" />

        {/* Interactive Google Map & Live Osogbo Directions */}
        <div data-visible={footerVisible} className="reveal-block space-y-4 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F4A24B]">
                Find Us in Osogbo
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white mt-1">
                No. 1 Jaleyemi Junction Interactive Map
              </h2>
            </div>
            <p className="text-xs text-[#D6CFC9]">
              Select any Osogbo landmark or enter your street to preview live route distance
            </p>
          </div>
          <JaleyemiMapSection />
        </div>

        <div
          data-visible={footerVisible}
          style={{ transitionDelay: '60ms' }}
          className="reveal-block grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 pb-10 border-b border-white/15 min-w-0"
        >
          {/* Brand & Address Column */}
          <div className="lg:col-span-5 space-y-4 min-w-0">
            <div className="flex items-center gap-3 min-w-0">
              <EmbassyLogo className="h-11 w-auto shrink-0" />
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white truncate">
                {RESTAURANT_INFO.name}
              </h2>
            </div>
            <p className="text-sm text-[#D6CFC9] leading-[1.55] max-w-md">
              Authentic Yoruba delicacies, fresh daily swallows, quiet VIP dining lounge, and an
              on-site mini-supermarket at Jaleyemi Junction, Osogbo.
            </p>

            <div className="pt-2 space-y-2.5 text-sm text-[#F5EFE9]">
              <p className="flex items-start gap-2.5 min-w-0">
                <MapPin className="w-4 h-4 text-[#F07178] mt-1 shrink-0" aria-hidden="true" />
                <span className="break-words">{RESTAURANT_INFO.address}</span>
              </p>
              <p className="flex items-center gap-2.5 min-w-0">
                <Clock className="w-4 h-4 text-[#F4A24B] shrink-0" aria-hidden="true" />
                <span className="tabular-nums">{RESTAURANT_INFO.hours}</span>
              </p>
              <div className="flex items-start gap-2.5 min-w-0">
                <Phone className="w-4 h-4 text-[#6FD09C] mt-1 shrink-0" aria-hidden="true" />
                <div className="tabular-nums space-y-0.5 min-w-0">
                  <p className="font-medium text-white">{RESTAURANT_INFO.phoneDisplay}</p>
                  <p className="text-xs text-[#D6CFC9] break-words">{RESTAURANT_INFO.secondaryPhones}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Osogbo Landmarks & Directions Card */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 min-w-0">
            <div className="border-t border-[#6FD09C]/45 pt-5 space-y-3 min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#6FD09C]">
                <Navigation className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Directions in Osogbo</span>
              </div>
              <h3 className="font-display text-lg font-medium text-white">
                Opposite Jaleyemi Hospital
              </h3>
              <p className="text-xs sm:text-sm text-[#D6CFC9] leading-[1.55]">
                At No. 1 Jaleyemi Junction along Jaleyemi Street, minutes from Station Road, Old
                Garage, and Odi-Olowo. Look for our green two-storey dining hall with terracotta
                columns, white overhead Embassy Food Canteen signboard, and front guest parking.
              </p>
              <a
                href="https://maps.google.com/?q=Embassy+Food+Canteen+Jaleyemi+Osogbo+Nigeria"
                target="_blank"
                rel="noopener noreferrer"
                className="editorial-link inline-flex items-center min-h-[44px] text-xs font-medium text-[#6FD09C] hover:text-white transition-colors duration-180"
              >
                Open in Google Maps
              </a>
            </div>

            <div className="border-t border-[#F4A24B]/55 pt-5 space-y-3 min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F4A24B]">
                <Store className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Mini-Mart &amp; Orda Dispatch</span>
              </div>
              <h3 className="font-display text-lg font-medium text-white flex items-center gap-2 min-w-0">
                <img
                  src={HERO_MEDIA.ordaLogo}
                  alt="Orda Delivery"
                  width={20}
                  height={20}
                  decoding="async"
                  className="w-5 h-5 object-contain shrink-0"
                />
                <span>Dine-In, Takeaway &amp; Orda Delivery</span>
              </h3>
              <p className="text-xs sm:text-sm text-[#D6CFC9] leading-[1.55]">
                Order directly on this site, via Orda Delivery, or on WhatsApp for ~40 minute
                dispatch across Oke-Fia, Alekuwodo, Station Road, and Dada Estate in Osogbo.
              </p>
              <p className="text-xs text-[#F4A24B]">
                Cards · Bank Transfer · USSD · WhatsApp · Cash / POS
              </p>
            </div>
          </div>
        </div>

        <AdireDivider tone="dark" />

        <div className="pt-1 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#B5ACA5] min-w-0">
          <p>© {new Date().getFullYear()} Embassy Food Canteen, Osogbo, Osun State, Nigeria.</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <a href="#menu" className="editorial-link py-2 hover:text-white transition-colors duration-180">
              Digital Menu
            </a>
            <a href="#reservations" className="editorial-link py-2 hover:text-white transition-colors duration-180">
              Reservations
            </a>
            <a href="#catering" className="editorial-link py-2 hover:text-white transition-colors duration-180">
              Catering Trays
            </a>
            <a href="#faq" className="editorial-link py-2 hover:text-white transition-colors duration-180">
              FAQ
            </a>
            <button
              type="button"
              onClick={onOpenOrderTracker}
              className="editorial-link py-2 hover:text-white transition-colors duration-180 cursor-pointer"
            >
              Order Status
            </button>
            <button
              type="button"
              onClick={onOpenStaffPortal}
              className="editorial-link py-2 text-[#F4A24B] hover:text-white transition-colors duration-180 cursor-pointer"
            >
              Staff &amp; Kitchen Portal
            </button>
            <PWAInstallButton variant="dark" />
          </div>
        </div>
      </div>
    </footer>
  );
}
