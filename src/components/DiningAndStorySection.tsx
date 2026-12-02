import { Armchair, Building2, ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { HERO_MEDIA, RESTAURANT_INFO } from '../data/embassyData';
import { useScrollReveal } from '../hooks/useScrollReveal';

interface DiningAndStorySectionProps {
  onReserveVip: () => void;
}

export default function DiningAndStorySection({ onReserveVip }: DiningAndStorySectionProps) {
  const [vipImgError, setVipImgError] = useState(false);
  const { ref: sectionRef, visible: sectionVisible } = useScrollReveal<HTMLElement>();

  return (
    <section
      id="dining"
      ref={sectionRef}
      className="py-12 sm:py-20 border-b border-[rgba(250,245,236,0.12)] bg-[#193B2C] text-[#FAF5EC]"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 min-w-0">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch min-w-0">
          {/* Restaurant Interior VIP Lounge Showcase */}
          <div
            data-visible={sectionVisible}
            className="reveal-block lg:col-span-6 flex min-w-0"
          >
            <div className="group relative w-full min-h-[260px] sm:min-h-[360px] lg:h-full rounded-[12px] overflow-hidden border border-[#F4B254]/35 bg-[#122B20]">
              {!vipImgError ? (
                <img
                  src={HERO_MEDIA.vipInterior}
                  srcSet={`${HERO_MEDIA.vipInterior} 1376w`}
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  width={1376}
                  height={768}
                  alt="Modern dining hall and quiet VIP lounge inside Embassy Food Canteen, Osogbo"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setVipImgError(true)}
                  className="w-full h-full object-cover object-[50%_55%] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
                  <Building2 className="w-10 h-10 text-[#F4B254] mb-3" />
                  <p className="font-display text-lg text-white">Main Hall &amp; VIP Lounge</p>
                  <p className="text-sm text-[#D8E6DD] mt-1">No. 1 Jaleyemi Junction, Osogbo</p>
                </div>
              )}

              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[rgba(18,43,32,0.08)] pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/75 via-black/25 to-transparent pointer-events-none"
              />

              <div className="absolute bottom-3 left-3 right-3 sm:bottom-4 sm:left-4 sm:right-auto bg-[#FAF5EC] rounded-[10px] px-3.5 py-2.5 border border-[rgba(29,25,23,0.16)] max-w-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A61C24]">
                  Renovated Hospitality
                </p>
                <p className="font-display text-sm font-semibold text-[#1D1917] mt-0.5">
                  Quiet VIP Lounge &amp; Dining Hall
                </p>
                <p className="text-xs text-[#59504A] mt-0.5">
                  Cozy, noise-free seating for families &amp; executives
                </p>
              </div>
            </div>
          </div>

          {/* Story & Amenities */}
          <div
            data-visible={sectionVisible}
            style={{ transitionDelay: '60ms' }}
            className="reveal-block lg:col-span-6 flex flex-col justify-between py-1 min-w-0"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F4B254] mb-2">
                Our Osogbo Heritage
              </p>
              <h2
                className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-white leading-tight"
                style={{ textWrap: 'balance' }}
              >
                From a beloved local spot to Osogbo’s serene dining destination.
              </h2>

              <p className="mt-4 text-sm sm:text-base text-[#D8E6DD] leading-[1.6]">
                Located directly opposite Jaleyemi Hospital at No. 1 Jaleyemi Junction, Embassy
                Food Canteen transformed from a classic neighborhood canteen into a modern,
                recently renovated dining space. Known across Osogbo for community Amala hangouts,
                quiet VIP seating, and an on-site mini-supermarket, every visit delivers honest
                Yoruba hospitality.
              </p>

              <div className="mt-6 divide-y divide-white/15 border-t border-b border-white/15">
                <div className="py-4 flex items-start gap-3.5 min-w-0">
                  <Armchair className="w-4 h-4 text-[#F4B254] mt-1 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-white">
                      Cozy, Noise-Free VIP Lounge
                    </h3>
                    <p className="text-xs sm:text-sm text-[#D8E6DD] mt-0.5 leading-[1.5]">
                      Calm, air-conditioned private seating ideal for business lunches, Osogbo
                      community meetups, and unhurried family meals.
                    </p>
                  </div>
                </div>

                <div className="py-4 flex items-start gap-3.5 min-w-0">
                  <ShoppingBag className="w-4 h-4 text-[#F4B254] mt-1 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-white">
                      On-Site Mini-Supermarket
                    </h3>
                    <p className="text-xs sm:text-sm text-[#D8E6DD] mt-0.5 leading-[1.5]">
                      Grab chilled beverages, bottled water, snacks, and everyday essentials right
                      inside our Jaleyemi premises.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 min-w-0">
              <div className="text-xs sm:text-sm text-[#D8E6DD]">
                Rated <span className="font-semibold text-[#F4B254] tabular-nums">{RESTAURANT_INFO.rating} / 5.0</span>{' '}
                · {RESTAURANT_INFO.reviewCount}
              </div>

              <button
                type="button"
                onClick={onReserveVip}
                className="menu-btn px-5 py-2.5 min-h-[44px] rounded-[10px] bg-[#FAF5EC] text-[#193B2C] text-sm font-semibold hover:bg-[#F4B254] hover:text-[#1D1917] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Book VIP Lounge
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
