import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Shuffle } from 'lucide-react';
import type { PromoBannerSlide } from '../data/catalog';
import { PROMO_BANNERS } from '../data/catalog';

interface HeroBannerCarouselProps {
  onSlideAction: (slide: PromoBannerSlide) => void;
}

function pickRandomIndex(length: number, excludeIndex?: number): number {
  if (length <= 1) return 0;
  let candidate = Math.floor(Math.random() * length);
  if (excludeIndex !== undefined && candidate === excludeIndex) {
    candidate = (candidate + 1 + Math.floor(Math.random() * (length - 1))) % length;
  }
  return candidate;
}

export function HeroBannerCarousel({ onSlideAction }: HeroBannerCarouselProps) {
  const [activeIndex, setActiveIndex] = useState<number>(() =>
    pickRandomIndex(PROMO_BANNERS.length)
  );
  const [paused, setPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const goRandom = useCallback(() => {
    setActiveIndex((curr) => pickRandomIndex(PROMO_BANNERS.length, curr));
  }, []);

  const goPrev = () => {
    setActiveIndex((curr) => (curr - 1 + PROMO_BANNERS.length) % PROMO_BANNERS.length);
  };

  const goNext = () => {
    setActiveIndex((curr) => (curr + 1) % PROMO_BANNERS.length);
  };

  useEffect(() => {
    if (paused || PROMO_BANNERS.length <= 1) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const timer = window.setInterval(() => {
      setActiveIndex((curr) => pickRandomIndex(PROMO_BANNERS.length, curr));
    }, 5500);

    return () => window.clearInterval(timer);
  }, [paused]);

  const activeSlide = PROMO_BANNERS[activeIndex] || PROMO_BANNERS[0];
  const activeImgFailed = Boolean(failedImages[activeSlide.id]);

  return (
    <div
      className="w-full h-full rounded-2xl overflow-hidden border border-[#D9E2F3] bg-[#0B2252] flex flex-col justify-between shadow-sm"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      aria-roledescription="carrossel"
      aria-label="Banners promocionais AngolaMarket"
    >
      {/* Top Media Stage: clean center composition with unobstructed, high-contrast banner arrows */}
      <div className="relative w-full h-[195px] sm:h-[235px] lg:h-[245px] bg-[#EFF4FF] overflow-hidden shrink-0">
        {!activeImgFailed ? (
          <img
            key={activeSlide.id}
            src={activeSlide.imageUrl}
            alt={activeSlide.title}
            referrerPolicy="no-referrer"
            onError={() =>
              setFailedImages((prev) => ({
                ...prev,
                [activeSlide.id]: true,
              }))
            }
            className="w-full h-full object-cover object-center"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#0B4FD9] via-[#0B2252] to-[#083BA8]" />
        )}

        <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#0B2252] to-transparent pointer-events-none" />

        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-20">
          <span className="px-2.5 py-1 rounded-md bg-white/95 border border-[#D9E2F3] text-[11px] font-mono font-bold text-[#0B2252] tabular-nums shadow-sm">
            {activeIndex + 1} / {PROMO_BANNERS.length}
          </span>
          <button
            type="button"
            onClick={goRandom}
            aria-label="Trocar banner aleatoriamente"
            title="Trocar banner aleatoriamente"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/95 border border-[#D9E2F3] text-[11px] font-bold text-[#0B2252] hover:bg-[#0B4FD9] hover:text-white hover:border-[#0B4FD9] shadow-sm transition-colors cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Trocar banner</span>
          </button>
        </div>

        <button
          type="button"
          onClick={goPrev}
          aria-label="Banner anterior"
          className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 flex items-center justify-center rounded-full bg-white text-[#0B2252] border border-[#D9E2F3] shadow-lg hover:bg-[#0B4FD9] hover:text-white hover:border-[#0B4FD9] transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={goNext}
          aria-label="Próximo banner"
          className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 flex items-center justify-center rounded-full bg-white text-[#0B2252] border border-[#D9E2F3] shadow-lg hover:bg-[#0B4FD9] hover:text-white hover:border-[#0B4FD9] transition-colors cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Bottom Solid High-Contrast Panel: guarantees 100% legible, unclipped typography */}
      <div className="flex-1 bg-[#0B2252] p-5 sm:p-6 flex flex-col justify-between gap-4">
        <div className="space-y-2">
          <div className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#93C5FD]">
            {activeSlide.kicker}
          </div>
          <h2 className="font-display text-lg sm:text-xl lg:text-2xl font-bold text-white leading-snug [text-wrap:balance]">
            {activeSlide.title}
          </h2>
          <p className="text-xs sm:text-sm text-[#E2E8F0] leading-relaxed">
            {activeSlide.subtitle}
          </p>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-white/15">
          <button
            type="button"
            onClick={() => onSlideAction(activeSlide)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white text-[#0B4FD9] text-xs font-bold hover:bg-[#EFF4FF] transition-colors cursor-pointer min-h-[40px]"
          >
            <span>{activeSlide.ctaLabel}</span>
          </button>

          <div className="flex items-center gap-1.5">
            {PROMO_BANNERS.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Ver banner ${idx + 1}: ${slide.title}`}
                className={`h-2 rounded-sm transition-all cursor-pointer ${
                  idx === activeIndex ? 'w-7 bg-white' : 'w-2.5 bg-white/35 hover:bg-white/70'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
