import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { useState } from 'react';
import { PATRON_REVIEWS, RESTAURANT_INFO } from '../data/embassyData';
import { useScrollReveal } from '../hooks/useScrollReveal';

const CARD_TOP_ACCENTS = [
  { topBorder: 'border-t-[#A61C24]', kicker: 'text-[#A61C24]' },
  { topBorder: 'border-t-[#D95D16]', kicker: 'text-[#B8450D]' },
  { topBorder: 'border-t-[#2F5D46]', kicker: 'text-[#2F5D46]' },
];

export default function CustomerTestimonialsSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const { ref: sectionRef, visible: sectionVisible } = useScrollReveal<HTMLElement>();

  const total = PATRON_REVIEWS.length;

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + total) % total);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % total);
  };

  const visibleReviews = [0, 1, 2].map(
    (offset) => PATRON_REVIEWS[(activeIndex + offset) % total]
  );

  return (
    <section
      id="testimonials"
      ref={sectionRef}
      aria-label="Customer Testimonials"
      className="py-12 sm:py-20 border-b border-[rgba(29,25,23,0.12)] bg-[#F4E9D6]"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 min-w-0">
        {/* Section Header + Manual Navigation Controls */}
        <div
          data-visible={sectionVisible}
          className="reveal-block flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 mb-8 min-w-0"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B8450D] mb-1.5">
              Customer Testimonials <span aria-hidden="true">·</span> {RESTAURANT_INFO.rating}★ ({RESTAURANT_INFO.reviewCount})
            </p>
            <h2
              className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-[#1D1917]"
              style={{ textWrap: 'balance' }}
            >
              Voices from diners across Osogbo.
            </h2>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="font-mono text-xs text-[#59504A] mr-1 tabular-nums">
              0{activeIndex + 1} / 0{total}
            </span>

            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous customer reviews"
              className="menu-btn w-11 h-11 inline-flex items-center justify-center rounded-[10px] bg-[#FFFDF9] border border-[rgba(29,25,23,0.18)] text-[#1D1917] hover:bg-[#1D1917] hover:text-[#FAF5EC] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleNext}
              aria-label="Next customer reviews"
              className="menu-btn w-11 h-11 inline-flex items-center justify-center rounded-[10px] bg-[#A61C24] text-white hover:bg-[#84141B] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 3-Column Editorial Review Grid */}
        <div
          key={activeIndex}
          className="panel-fade-in grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 min-w-0"
        >
          {visibleReviews.map((review, slotIdx) => {
            const palette = CARD_TOP_ACCENTS[slotIdx % CARD_TOP_ACCENTS.length];
            return (
              <figure
                key={review.id}
                data-visible={sectionVisible}
                style={{ transitionDelay: `${slotIdx * 60}ms` }}
                className={`reveal-block p-5 sm:p-6 rounded-[12px] bg-[#FFFDF9] border border-[rgba(29,25,23,0.12)] border-t-2 ${palette.topBorder} flex flex-col justify-between gap-5 min-w-0 transition-colors duration-200`}
              >
                <div className="space-y-3 min-w-0">
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <span className={`text-xs font-semibold leading-snug ${palette.kicker}`}>
                      {review.highlight}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#1D1917] tabular-nums shrink-0">
                      <Star
                        className="w-3.5 h-3.5 fill-[#D95D16] text-[#D95D16]"
                        aria-hidden="true"
                      />
                      {review.rating}.0
                    </span>
                  </div>

                  <blockquote className="text-sm text-[#1D1917] leading-[1.55] break-words">
                    “{review.quote}”
                  </blockquote>
                </div>

                <figcaption className="pt-3.5 border-t border-[rgba(29,25,23,0.1)] flex items-center justify-between gap-2 text-xs text-[#59504A] min-w-0">
                  <div className="min-w-0">
                    <span className="font-semibold text-[#1D1917] block truncate">
                      {review.author}
                    </span>
                    <span className="block truncate">
                      {review.role} <span aria-hidden="true">·</span> {review.location}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#2F5D46] font-semibold tabular-nums shrink-0">
                    Osogbo
                  </span>
                </figcaption>
              </figure>
            );
          })}
        </div>

        {/* Direct Index Selector Strip */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 min-w-0">
          <div className="flex items-center gap-1" role="tablist" aria-label="Select testimonial set">
            {PATRON_REVIEWS.map((review, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={review.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={`Show review by ${review.author}`}
                  onClick={() => setActiveIndex(idx)}
                  className="py-3 px-1 cursor-pointer group min-h-[44px] flex items-center"
                >
                  <span
                    className={`block h-2 rounded-full transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      selected
                        ? 'w-7 bg-[#A61C24]'
                        : 'w-3 bg-[rgba(29,25,23,0.22)] group-hover:bg-[#D95D16]'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <p className="text-xs text-[#59504A] tabular-nums">
            Peak hours: 12:30 PM – 2:30 PM <span aria-hidden="true">·</span> Reserve ahead to skip the wait
          </p>
        </div>
      </div>
    </section>
  );
}
