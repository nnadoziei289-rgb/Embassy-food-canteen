import { ArrowRight, Utensils } from 'lucide-react';
import { useState } from 'react';
import { formatNaira, HERO_MEDIA, RESTAURANT_INFO } from '../data/embassyData';
import PWAInstallButton from './PWAInstallButton';

interface HeroSectionProps {
  onQuickReserve: () => void;
  onBrowseMenu: () => void;
}

export default function HeroSection({ onQuickReserve, onBrowseMenu }: HeroSectionProps) {
  const [bannerImgError, setBannerImgError] = useState(false);

  return (
    <section
      id="top"
      className="pt-8 pb-12 sm:pt-14 sm:pb-20 border-b border-[rgba(29,25,23,0.12)] bg-[#FAF5EC]"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 min-w-0">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start min-w-0">
          <div className="panel-fade-in lg:col-span-7 min-w-0">
            <p className="text-xs sm:text-sm font-medium text-[#2F5D46] mb-5">
              No. 1 Jaleyemi Junction <span aria-hidden="true">·</span> Opposite Jaleyemi Hospital{' '}
              <span aria-hidden="true">·</span> Osogbo
            </p>

            <h1
              className="font-display font-semibold tracking-tight text-[#1D1917] leading-[1.04]"
              style={{ fontSize: 'clamp(2.25rem, 5.2vw, 4.25rem)', textWrap: 'balance' }}
            >
              Osogbo’s home for{' '}
              <span className="italic text-[#A61C24]">authentic Amala</span> &amp; Yoruba
              hospitality.
            </h1>

            <p className="mt-5 text-base text-[#59504A] leading-[1.7] max-w-xl">
              From soft Amala with Ewedu &amp; Gbegiri to freshly pounded yam, smoky party Jollof,
              and tender Bokoto—Embassy Food Canteen pairs 15-minute kitchen prep and Orda Delivery
              with a serene VIP dining lounge at Jaleyemi Junction.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <button
                type="button"
                onClick={onBrowseMenu}
                className="menu-btn inline-flex items-center justify-center gap-2 px-5 min-h-[48px] rounded-[10px] bg-[#A61C24] text-white text-sm font-medium hover:bg-[#84141B] whitespace-nowrap cursor-pointer"
              >
                <span>Explore Digital Menu</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onQuickReserve}
                className="editorial-link inline-flex items-center min-h-[44px] text-sm font-semibold text-[#2F5D46] hover:text-[#193B2C] cursor-pointer"
              >
                Reserve VIP / Table
              </button>

              <PWAInstallButton variant="light" />
            </div>
          </div>

          <figure className="lg:col-span-5 min-w-0 max-w-md mx-auto w-full lg:max-w-none">
            <div className="relative w-full aspect-[3/4] overflow-hidden rounded-[12px] border-2 border-[#2F5D46]/35 bg-[#F3EAD9]">
              {!bannerImgError ? (
                <img
                  src={HERO_MEDIA.storefrontBanner}
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  width={765}
                  height={1020}
                  alt="Embassy Food Canteen restaurant exterior at No. 1 Jaleyemi Junction, Osogbo — green two-storey dining hall with terracotta columns and overhead Embassy Food Canteen signage"
                  decoding="async"
                  fetchPriority="high"
                  onError={() => setBannerImgError(true)}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-[#193B2C] text-[#FAF5EC]">
                  <Utensils className="w-10 h-10 mb-3 text-[#F4B254]" />
                  <p className="font-display text-2xl font-semibold">Embassy Food Canteen</p>
                  <p className="text-sm opacity-85 mt-1">
                    No. 1 Jaleyemi Junction, Osogbo · ...deliciously enriching
                  </p>
                </div>
              )}
            </div>
            <figcaption className="mt-3 flex items-baseline justify-between gap-4 text-sm">
              <span className="font-display font-semibold text-[#1D1917]">
                No. 1 Jaleyemi Junction · Osogbo
              </span>
              <span className="font-mono font-semibold text-[#B8450D] tabular-nums shrink-0">
                ...deliciously enriching
              </span>
            </figcaption>
          </figure>
        </div>

        <p className="mt-12 pt-5 border-t border-[rgba(29,25,23,0.14)] flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-[#59504A] tabular-nums">
          <span className="font-semibold text-[#1D1917]">7:00 AM – 10:00 PM daily</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[#B8450D]">
            <img
              src={HERO_MEDIA.ordaLogo}
              alt="Orda Delivery"
              width={16}
              height={16}
              className="w-4 h-4 object-contain shrink-0"
            />
            <span>Orda Delivery ~{RESTAURANT_INFO.estimatedDeliveryMinutes} min</span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-[#2F5D46]">
            Free from {formatNaira(RESTAURANT_INFO.freeDeliveryThreshold)}
          </span>
          <span aria-hidden="true">·</span>
          <span>{RESTAURANT_INFO.rating} / 5.0</span>
          <span aria-hidden="true">·</span>
          <a
            href={`tel:${RESTAURANT_INFO.phoneDisplay.replace(/\s/g, '')}`}
            className="editorial-link font-semibold text-[#A61C24]"
          >
            {RESTAURANT_INFO.phoneDisplay}
          </a>
        </p>
      </div>
    </section>
  );
}
