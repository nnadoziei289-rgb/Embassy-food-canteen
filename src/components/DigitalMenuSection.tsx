import {
  ArrowRight,
  Check,
  Clock,
  Flame,
  Leaf,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  UtensilsCrossed,
  WheatOff,
} from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { formatNaira, MENU_ITEMS, RESTAURANT_INFO } from '../data/embassyData';
import { useScrollReveal } from '../hooks/useScrollReveal';
import type {
  CartItem,
  DietaryTag,
  MenuCategory,
  MenuItem,
  SelectedOption,
} from '../types/canteen';
import AdireDivider from './AdireDivider';
import DishCustomizerModal from './DishCustomizerModal';

interface DigitalMenuSectionProps {
  menuItems?: MenuItem[];
  cart: CartItem[];
  onAddToCart: (
    item: MenuItem,
    quantity: number,
    options: SelectedOption[],
    note?: string
  ) => void;
  onOpenCart: () => void;
}

interface CategoryTheme {
  accentClass: string;
  cardClass: string;
  spotlightClass: string;
  frameClass: string;
  buttonClass: string;
}

const DEFAULT_THEME: CategoryTheme = {
  accentClass: 'text-[#A61C24]',
  cardClass: 'bg-[#FDF5F4] border-[rgba(166,28,36,0.22)] border-t-2 border-t-[#A61C24]',
  spotlightClass: 'bg-[#FCECEB] border-[rgba(166,28,36,0.34)] border-t-2 border-t-[#A61C24]',
  frameClass: 'border-[#A61C24]/25 bg-[#F6DFDD]',
  buttonClass: 'bg-[#A61C24] text-white hover:bg-[#84141B]',
};

const CATEGORIES: {
  id: MenuCategory;
  label: string;
  sectionIndex?: string;
  subtitle?: string;
  accentClass?: string;
  hoverBorderClass?: string;
  theme?: CategoryTheme;
}[] = [
  { id: 'all', label: 'All Categories' },
  {
    id: 'swallows',
    label: 'Swallow & Soups',
    sectionIndex: '01.',
    subtitle: 'Amala, Pounded Yam, Eba, Semo, and rich Ewedu, Gbegiri, Egusi, Okro & Efo Riro soups.',
    accentClass: 'text-[#A61C24]',
    hoverBorderClass: 'hover:border-[#A61C24]/60',
    theme: {
      accentClass: 'text-[#A61C24]',
      cardClass: 'bg-[#FDF5F4] border-[rgba(166,28,36,0.22)] border-t-2 border-t-[#A61C24]',
      spotlightClass: 'bg-[#FCECEB] border-[rgba(166,28,36,0.34)] border-t-2 border-t-[#A61C24]',
      frameClass: 'border-[#A61C24]/25 bg-[#F6DFDD]',
      buttonClass: 'bg-[#A61C24] text-white hover:bg-[#84141B]',
    },
  },
  {
    id: 'rice',
    label: 'Rice, Beans & Mains',
    sectionIndex: '02.',
    subtitle: 'Classic party Jollof Rice, Fried Rice, White Rice, cooked Beans, Yam Porridge, and Spaghetti.',
    accentClass: 'text-[#B8450D]',
    hoverBorderClass: 'hover:border-[#D95D16]/65',
    theme: {
      accentClass: 'text-[#B8450D]',
      cardClass: 'bg-[#FFF5EC] border-[rgba(217,93,22,0.25)] border-t-2 border-t-[#D95D16]',
      spotlightClass: 'bg-[#FDEBD9] border-[rgba(217,93,22,0.38)] border-t-2 border-t-[#D95D16]',
      frameClass: 'border-[#D95D16]/30 bg-[#FBE5D2]',
      buttonClass: 'bg-[#B8450D] text-white hover:bg-[#963709]',
    },
  },
  {
    id: 'proteins',
    label: 'Proteins & Fish',
    sectionIndex: '03.',
    subtitle: 'Tender Bokoto, spicy Goat Meat, Turkey, Chicken, Titus Fish, Dry Fish, Ponmo, and Beef.',
    accentClass: 'text-[#2F5D46]',
    hoverBorderClass: 'hover:border-[#2F5D46]/65',
    theme: {
      accentClass: 'text-[#2F5D46]',
      cardClass: 'bg-[#EFF6F1] border-[rgba(47,93,70,0.24)] border-t-2 border-t-[#2F5D46]',
      spotlightClass: 'bg-[#E3EFE7] border-[rgba(47,93,70,0.38)] border-t-2 border-t-[#2F5D46]',
      frameClass: 'border-[#2F5D46]/30 bg-[#DCEBE1]',
      buttonClass: 'bg-[#2F5D46] text-white hover:bg-[#193B2C]',
    },
  },
  {
    id: 'drinks',
    label: 'Packaging & Takeaway',
    sectionIndex: '04.',
    subtitle: 'Durable takeaway packaging for hot Orda Delivery and counter pickup.',
    accentClass: 'text-[#9A5708]',
    hoverBorderClass: 'hover:border-[#C27413]/65',
    theme: {
      accentClass: 'text-[#9A5708]',
      cardClass: 'bg-[#FCF5E8] border-[rgba(194,116,19,0.26)] border-t-2 border-t-[#C27413]',
      spotlightClass: 'bg-[#F9ECD5] border-[rgba(194,116,19,0.40)] border-t-2 border-t-[#C27413]',
      frameClass: 'border-[#C27413]/30 bg-[#F4E4C8]',
      buttonClass: 'bg-[#9A5708] text-white hover:bg-[#7A4405]',
    },
  },
];

const THEME_BY_CATEGORY: Record<MenuItem['category'], CategoryTheme> = {
  swallows: CATEGORIES[1].theme!,
  rice: CATEGORIES[2].theme!,
  proteins: CATEGORIES[3].theme!,
  drinks: CATEGORIES[4].theme!,
};

const DIETARY_FILTERS: {
  id: DietaryTag;
  label: string;
  Icon: typeof Leaf;
}[] = [
  { id: 'vegetarian', label: 'Vegetarian', Icon: Leaf },
  { id: 'gluten-free', label: 'Gluten-Free', Icon: WheatOff },
  { id: 'spicy', label: 'Spicy', Icon: Flame },
];

const DIETARY_TEXT_STYLES: Record<
  DietaryTag,
  { label: string; classes: string }
> = {
  vegetarian: {
    label: 'Vegetarian',
    classes: 'text-[#2F5D46]',
  },
  'gluten-free': {
    label: 'Gluten-Free',
    classes: 'text-[#8B5A12]',
  },
  spicy: {
    label: 'Spicy',
    classes: 'text-[#A61C24]',
  },
};

function DishMotifIllustration({ motif, title }: { motif: MenuItem['motif']; title: string }) {
  const palette =
    motif === 'drink' || motif === 'mart'
      ? { bg: 'bg-[#EEF4F0]', accent: '#2F5D46' }
      : motif === 'rice'
        ? { bg: 'bg-[#FFF3E8]', accent: '#D95D16' }
        : { bg: 'bg-[#F3EAD9]', accent: '#A61C24' };

  return (
    <div
      className={`w-full h-full ${palette.bg} flex flex-col items-center justify-center p-3 text-center`}
    >
      <svg
        width="36"
        height="36"
        viewBox="0 0 56 56"
        fill="none"
        aria-hidden="true"
        className="mb-1.5 opacity-85 shrink-0"
      >
        <circle
          cx="28"
          cy="28"
          r="24"
          stroke={palette.accent}
          strokeWidth="1.35"
          strokeDasharray="3 3"
        />
        <circle cx="28" cy="28" r="15" stroke="#1D1917" strokeOpacity="0.25" strokeWidth="1.25" />
        <path
          d="M21 28C21 24.134 24.134 21 28 21C31.866 21 35 24.134 35 28"
          stroke={palette.accent}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <line
          x1="19"
          y1="33"
          x2="37"
          y2="33"
          stroke="#1D1917"
          strokeOpacity="0.4"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      <p className="font-display text-xs font-medium text-[#1D1917] leading-snug line-clamp-2">
        {title}
      </p>
    </div>
  );
}

function getDefaultOptions(item: MenuItem): SelectedOption[] {
  const defaults: SelectedOption[] = [];
  item.optionGroups?.forEach((group) => {
    if (group.required && group.choices.length > 0) {
      const first = group.choices[0];
      defaults.push({
        groupId: group.id,
        groupTitle: group.title,
        choiceId: first.id,
        choiceLabel: first.label,
        priceDelta: first.priceDelta,
      });
    }
  });
  return defaults;
}

function getImageNaturalDimensions(imagePath?: string): { width: number; height: number } {
  if (imagePath && imagePath.includes('/orda/embassy-food-canteen')) {
    return { width: 1200, height: 675 };
  }
  if (imagePath && imagePath.includes('/orda/')) {
    return { width: 800, height: 600 };
  }
  if (imagePath && imagePath.includes('amala_abula')) {
    return { width: 1376, height: 768 };
  }
  return { width: 1200, height: 896 };
}

export default function DigitalMenuSection({
  menuItems = MENU_ITEMS,
  cart,
  onAddToCart,
  onOpenCart,
}: DigitalMenuSectionProps) {
  const [activeCategory, setActiveCategory] = useState<MenuCategory>('all');
  const [selectedDiets, setSelectedDiets] = useState<DietaryTag[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [expandedDescriptions, setExpandedDescriptions] = useState<Record<string, boolean>>({});
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [isFiltering, setIsFiltering] = useState(false);
  const [stickyCartBump, setStickyCartBump] = useState(false);

  const { ref: sectionRef, visible: sectionVisible } = useScrollReveal<HTMLElement>();

  // Sliding underline geometry measured via DOM refs (animates strictly transform)
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [underlineStyle, setUnderlineStyle] = useState({ left: 0, width: 0, ready: false });

  const filterTimerRef = useRef<number | null>(null);

  const triggerFilterFade = useCallback(() => {
    if (filterTimerRef.current !== null) {
      window.clearTimeout(filterTimerRef.current);
    }
    setIsFiltering(true);
    filterTimerRef.current = window.setTimeout(() => {
      setIsFiltering(false);
      filterTimerRef.current = null;
    }, 180);
  }, []);

  useEffect(() => {
    return () => {
      if (filterTimerRef.current !== null) {
        window.clearTimeout(filterTimerRef.current);
      }
    };
  }, []);

  const updateUnderline = useCallback(() => {
    const container = tabListRef.current;
    const activeBtn = tabRefs.current[activeCategory];
    if (!container || !activeBtn) return;
    setUnderlineStyle({
      left: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
      ready: true,
    });
  }, [activeCategory]);

  useLayoutEffect(() => {
    updateUnderline();
  }, [updateUnderline, menuItems, selectedDiets]);

  useEffect(() => {
    window.addEventListener('resize', updateUnderline);
    return () => window.removeEventListener('resize', updateUnderline);
  }, [updateUnderline]);

  const handleCategoryChange = (catId: MenuCategory) => {
    if (catId === activeCategory) return;
    triggerFilterFade();
    setActiveCategory(catId);
    tabRefs.current[catId]?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'center',
    });
  };

  const toggleDietFilter = (tag: DietaryTag) => {
    triggerFilterFade();
    setSelectedDiets((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const clearDietFilters = () => {
    triggerFilterFade();
    setSelectedDiets([]);
  };

  const toggleDescription = (itemId: string) => {
    setExpandedDescriptions((prev) => ({
      ...prev,
      [itemId]: !prev[itemId],
    }));
  };

  const matchesDiet = useCallback(
    (item: MenuItem) => {
      if (selectedDiets.length === 0) return true;
      const itemTags = item.dietaryTags || [];
      return selectedDiets.every((diet) => itemTags.includes(diet));
    },
    [selectedDiets]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      const matchesCat = activeCategory === 'all' || item.category === activeCategory;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q);
      return matchesCat && matchesQuery && matchesDiet(item);
    });
  }, [menuItems, activeCategory, searchQuery, matchesDiet]);

  const groupedSections = useMemo(() => {
    const categoryGroups = CATEGORIES.filter((c) => c.id !== 'all');
    if (activeCategory !== 'all' || searchQuery.trim()) {
      const activeMeta = CATEGORIES.find((c) => c.id === activeCategory);
      return [
        {
          id: activeCategory,
          title: searchQuery.trim()
            ? `Search Results (${filteredItems.length})`
            : activeMeta?.label || 'Menu',
          sectionIndex: activeMeta?.sectionIndex || '',
          subtitle: activeMeta?.subtitle || '',
          accentClass: activeMeta?.accentClass || 'text-[#A61C24]',
          hoverBorderClass: activeMeta?.hoverBorderClass || 'hover:border-[#A61C24]/45',
          items: filteredItems,
        },
      ].filter((sec) => sec.items.length > 0);
    }

    return categoryGroups
      .map((cat) => ({
        id: cat.id,
        title: cat.label,
        sectionIndex: cat.sectionIndex || '',
        subtitle: cat.subtitle || '',
        accentClass: cat.accentClass || 'text-[#A61C24]',
        hoverBorderClass: cat.hoverBorderClass || 'hover:border-[#A61C24]/45',
        items: filteredItems.filter((item) => item.category === cat.id),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [activeCategory, searchQuery, filteredItems]);

  const handleDirectAddToCart = (item: MenuItem) => {
    const defaultOptions = getDefaultOptions(item);
    onAddToCart(item, 1, defaultOptions);
    setJustAddedId(item.id);
    setStickyCartBump(true);
    window.setTimeout(() => {
      setStickyCartBump(false);
    }, 300);
    window.setTimeout(() => {
      setJustAddedId((current) => (current === item.id ? null : current));
    }, 900);
  };

  const cartItemCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const cartSubtotal = cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const estimatedServiceFee = Math.round(cartSubtotal * RESTAURANT_INFO.serviceFeeRate);
  const estimatedOrderTotal = cartSubtotal + estimatedServiceFee;

  const getItemQtyInCart = (itemId: string) =>
    cart
      .filter((line) => line.menuItem.id === itemId)
      .reduce((sum, line) => sum + line.quantity, 0);

  const renderDietaryTags = (tags?: DietaryTag[]) => {
    if (!tags || tags.length === 0) return null;
    return (
      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium min-w-0">
        {tags.map((tag, idx) => {
          const style = DIETARY_TEXT_STYLES[tag];
          if (!style) return null;
          return (
            <span key={tag} className="inline-flex items-center gap-2">
              {idx > 0 && (
                <span aria-hidden="true" className="text-[#59504A]/50">
                  ·
                </span>
              )}
              <span className={style.classes}>{style.label}</span>
            </span>
          );
        })}
      </p>
    );
  };

  const renderFoodRowCard = (
    item: MenuItem,
    idx: number,
    variant: 'spotlight' | 'standard' | 'ledger',
    hoverBorderClass = 'hover:border-[#A61C24]/60'
  ) => {
    const hasPhoto = Boolean(item.image) && !failedImages[item.id];
    const hasOptions = Boolean(item.optionGroups && item.optionGroups.length > 0);
    const isAdded = justAddedId === item.id;
    const qtyInCart = getItemQtyInCart(item.id);
    const isSoldOut = item.available === false;
    const isExpanded = Boolean(expandedDescriptions[item.id]);
    const dims = getImageNaturalDimensions(item.image);
    const itemTheme = THEME_BY_CATEGORY[item.category] || DEFAULT_THEME;

    return (
      <article
        key={item.id}
        data-visible={sectionVisible}
        style={{ transitionDelay: `${Math.min(idx, 5) * 60}ms` }}
        className={`reveal-block group min-w-0 rounded-[12px] border p-3 sm:p-4 flex flex-col justify-between gap-3 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          variant === 'spotlight'
            ? `${itemTheme.spotlightClass} lg:col-span-2 sm:p-5`
            : itemTheme.cardClass
        } ${isSoldOut ? 'opacity-75' : hoverBorderClass}`}
      >
        {/* Top Body: Compact Thumbnail beside Text */}
        <div
          className={`flex items-start gap-3 sm:gap-4 min-w-0 ${
            variant === 'ledger' ? 'sm:items-center' : ''
          }`}
        >
          {/* Focused Plate Thumbnail */}
          <div
            className={`relative shrink-0 overflow-hidden rounded-[10px] border ${itemTheme.frameClass} ${
              variant === 'spotlight'
                ? 'w-[104px] h-[104px] sm:w-[210px] sm:h-[160px]'
                : variant === 'ledger'
                  ? 'w-[96px] h-[96px] sm:w-[132px] sm:h-[104px]'
                  : 'w-[100px] h-[100px] sm:w-[136px] sm:h-[108px]'
            }`}
          >
            {hasPhoto ? (
              <>
                <img
                  src={item.image}
                  srcSet={`${item.image} ${dims.width}w`}
                  sizes={
                    variant === 'spotlight'
                      ? '(max-width: 640px) 104px, 210px'
                      : '(max-width: 640px) 100px, 136px'
                  }
                  width={dims.width}
                  height={dims.height}
                  alt={item.name}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                  }
                  className={`w-full h-full object-cover ${item.imagePosition || 'object-center'} transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isSoldOut
                      ? 'grayscale-[35%]'
                      : 'group-hover:scale-[1.03]'
                  }`}
                />
                {/* Flat warm rgba color grade overlay (no gradients, no blur) */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[rgba(138,76,28,0.05)] pointer-events-none"
                />
              </>
            ) : (
              <DishMotifIllustration motif={item.motif} title={item.name} />
            )}
          </div>

          {/* Right Dish Details */}
          <div className="flex-1 min-w-0">
            {/* Meta Line: Category · Prep Time · Signature Tag (Zero-pill clean inline typography) */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-[#59504A] mb-1 min-w-0">
              <span className="font-semibold text-[#1D1917]">{item.categoryLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="w-3 h-3 text-[#59504A] shrink-0" aria-hidden="true" />
                <span>{item.prepMinutes} mins</span>
              </span>
              {isSoldOut ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#A61C24]">Sold Out Today</span>
                </>
              ) : (
                item.signatureTag && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#B8450D]">{item.signatureTag}</span>
                  </>
                )
              )}
            </div>

            <h4
              className={`font-display font-semibold text-[#1D1917] leading-snug break-words ${
                variant === 'spotlight' ? 'text-base sm:text-xl' : 'text-[15px] sm:text-lg'
              }`}
            >
              {item.name}
            </h4>

            <div className="mt-1 min-w-0">
              <p
                className={`text-xs sm:text-sm text-[#59504A] leading-[1.5] break-words ${
                  isExpanded ? '' : 'line-clamp-2'
                }`}
              >
                {item.description}
              </p>
              {item.description.length > 82 && (
                <button
                  type="button"
                  onClick={() => toggleDescription(item.id)}
                  aria-expanded={isExpanded}
                  className="mt-0.5 text-[11px] font-semibold text-[#A61C24] hover:text-[#84141B] py-0.5 cursor-pointer"
                >
                  {isExpanded ? 'Show less' : 'Read more'}
                </button>
              )}
            </div>

            {renderDietaryTags(item.dietaryTags)}
          </div>
        </div>

        {/* Full-Width Uncrowded Action Footer */}
        <div className="pt-2.5 border-t border-[rgba(29,25,23,0.1)] flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <span className="font-mono text-[15px] sm:text-base font-semibold text-[#1D1917] tabular-nums block">
              {formatNaira(item.price)}
            </span>
            {qtyInCart > 0 && (
              <span className="text-[11px] font-semibold text-[#2F5D46] tabular-nums block">
                {qtyInCart} in cart
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasOptions && !isSoldOut && (
              <button
                type="button"
                onClick={() => setCustomizingItem(item)}
                aria-label={`Customize ${item.name}`}
                title="Customize options & proteins"
                className="menu-btn inline-flex items-center justify-center w-11 h-11 rounded-[10px] border border-[rgba(29,25,23,0.18)] bg-[#FFFDF9] text-[#1D1917] hover:bg-[#1D1917] hover:text-[#FAF5EC] cursor-pointer shrink-0"
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              disabled={isSoldOut}
              onClick={() => handleDirectAddToCart(item)}
              aria-label={
                isSoldOut
                  ? `${item.name} is sold out`
                  : isAdded
                    ? `${item.name} added to cart`
                    : `Add ${item.name} to cart`
              }
              className={`menu-btn inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 min-h-[44px] min-w-[44px] rounded-[10px] text-xs font-semibold whitespace-nowrap shrink-0 ${
                isSoldOut
                  ? 'bg-[#F3EAD9] text-[#59504A] cursor-not-allowed'
                  : isAdded
                    ? 'bg-[#1D1917] text-[#FAF5EC] cursor-pointer'
                    : `${itemTheme.buttonClass} cursor-pointer`
              }`}
            >
              {isSoldOut ? (
                <span>Sold Out</span>
              ) : isAdded ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Added</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="sm:hidden">Add</span>
                  <span className="hidden sm:inline">Add to Cart</span>
                </>
              )}
            </button>
          </div>
        </div>
      </article>
    );
  };

  const renderDrinkGridCard = (item: MenuItem, idx: number) => {
    const hasPhoto = Boolean(item.image) && !failedImages[item.id];
    const hasOptions = Boolean(item.optionGroups && item.optionGroups.length > 0);
    const isAdded = justAddedId === item.id;
    const qtyInCart = getItemQtyInCart(item.id);
    const isSoldOut = item.available === false;
    const isExpanded = Boolean(expandedDescriptions[item.id]);
    const dims = getImageNaturalDimensions(item.image);
    const itemTheme = THEME_BY_CATEGORY[item.category] || DEFAULT_THEME;

    return (
      <article
        key={item.id}
        data-visible={sectionVisible}
        style={{ transitionDelay: `${Math.min(idx, 5) * 60}ms` }}
        className={`reveal-block group min-w-0 rounded-[12px] border p-2.5 sm:p-3.5 flex flex-col justify-between gap-2.5 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${itemTheme.cardClass} ${
          isSoldOut ? 'opacity-75' : 'hover:border-[#C27413]/65'
        }`}
      >
        <div className="min-w-0">
          {/* Product Shot Frame: object-contain on tinted surface so labels stay sharp */}
          <div className={`aspect-[4/3] w-full max-h-[160px] rounded-[10px] border overflow-hidden relative p-2 ${itemTheme.frameClass}`}>
            {hasPhoto ? (
              <img
                src={item.image}
                srcSet={`${item.image} ${dims.width}w`}
                sizes="(max-width: 640px) 45vw, 260px"
                width={dims.width}
                height={dims.height}
                alt={item.name}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() =>
                  setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                }
                className={`w-full h-full object-contain transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isSoldOut ? 'grayscale-[35%]' : 'group-hover:scale-[1.03]'
                }`}
              />
            ) : (
              <DishMotifIllustration motif={item.motif} title={item.name} />
            )}
          </div>

          <div className="mt-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] sm:text-xs text-[#59504A] mb-1">
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{item.prepMinutes} mins</span>
              </span>
              {item.signatureTag && !isSoldOut && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#B8450D]">{item.signatureTag}</span>
                </>
              )}
            </div>

            <h4 className="font-display text-sm sm:text-base font-semibold text-[#1D1917] leading-snug break-words">
              {item.name}
            </h4>

            <p
              className={`mt-1 text-xs text-[#59504A] leading-[1.5] break-words ${
                isExpanded ? '' : 'line-clamp-2'
              }`}
            >
              {item.description}
            </p>
            {item.description.length > 72 && (
              <button
                type="button"
                onClick={() => toggleDescription(item.id)}
                aria-expanded={isExpanded}
                className="mt-0.5 text-[11px] font-semibold text-[#A61C24] hover:text-[#84141B] cursor-pointer"
              >
                {isExpanded ? 'Show less' : 'Read more'}
              </button>
            )}

            {renderDietaryTags(item.dietaryTags)}
          </div>
        </div>

        <div className="pt-2 border-t border-[rgba(29,25,23,0.1)] flex items-center justify-between gap-1.5 min-w-0">
          <div className="min-w-0">
            <span className="font-mono text-sm sm:text-base font-semibold text-[#1D1917] tabular-nums block truncate">
              {formatNaira(item.price)}
            </span>
            {qtyInCart > 0 && (
              <span className="text-[10px] font-semibold text-[#2F5D46] tabular-nums block">
                {qtyInCart} in cart
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {hasOptions && !isSoldOut && (
              <button
                type="button"
                onClick={() => setCustomizingItem(item)}
                aria-label={`Customize ${item.name}`}
                className="menu-btn inline-flex items-center justify-center w-11 h-11 rounded-[10px] border border-[rgba(29,25,23,0.16)] bg-[#FAF5EC] text-[#1D1917] hover:bg-[#F3EAD9] cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              disabled={isSoldOut}
              onClick={() => handleDirectAddToCart(item)}
              aria-label={isSoldOut ? `${item.name} sold out` : `Add ${item.name} to cart`}
              className={`menu-btn inline-flex items-center justify-center gap-1 px-2.5 sm:px-3 min-h-[44px] min-w-[44px] rounded-[10px] text-xs font-semibold whitespace-nowrap shrink-0 ${
                isSoldOut
                  ? 'bg-[#F3EAD9] text-[#59504A] cursor-not-allowed'
                  : isAdded
                    ? 'bg-[#1D1917] text-[#FAF5EC] cursor-pointer'
                    : `${itemTheme.buttonClass} cursor-pointer`
              }`}
            >
              {isSoldOut ? (
                <span>Out</span>
              ) : isAdded ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Added</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Add</span>
                </>
              )}
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <section
      id="menu"
      ref={sectionRef}
      className="py-12 sm:py-16 border-b border-[rgba(29,25,23,0.14)] bg-[#F3E7D2]"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 min-w-0">
        {/* Menu Section Header + Search */}
        <div
          data-visible={sectionVisible}
          className="reveal-block flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 mb-6 min-w-0"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A61C24] mb-1.5">
              Printed Kitchen Menu · Jaleyemi, Osogbo
            </p>
              <h2
                className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-[#1D1917]"
                style={{ textWrap: 'balance' }}
              >
                Swallow, Rice, Proteins &amp; Takeaway.
              </h2>
            </div>

            <div className="relative w-full md:w-72 min-w-0">
              <Search
                className="w-4 h-4 text-[#A61C24] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  triggerFilterFade();
                  setSearchQuery(e.target.value);
                }}
                placeholder="Search Amala, Jollof, Bokoto..."
                aria-label="Search menu items"
                className="w-full pl-10 pr-4 py-2.5 min-h-[44px] rounded-[10px] bg-[#FFFDF9] border border-[rgba(29,25,23,0.18)] text-sm text-[#1D1917] placeholder:text-[#59504A]/70 transition-colors duration-180 focus:outline-none focus:border-[#A61C24]"
              />
            </div>
        </div>
      </div>

      {/* Sticky Horizontally Scrollable Category Tab Strip (deep charcoal menu rail with palm gold underline) */}
      <div className="sticky top-[52px] sm:top-[60px] z-30 bg-[#1D1917] text-[#FAF5EC] border-y border-[#F4B254]/25">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 min-w-0">
          <div
            ref={tabListRef}
            role="tablist"
            aria-label="Menu categories"
            className="no-scrollbar relative flex items-center gap-4 sm:gap-6 overflow-x-auto snap-x snap-proximity min-w-0"
          >
            {CATEGORIES.map((cat) => {
              const isActive = activeCategory === cat.id;
              const matchingForCat = menuItems.filter(
                (i) => (cat.id === 'all' || i.category === cat.id) && matchesDiet(i)
              ).length;

              return (
                <button
                  key={cat.id}
                  ref={(el) => {
                    tabRefs.current[cat.id] = el;
                  }}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={() => handleCategoryChange(cat.id)}
                  className={`snap-start relative py-3 min-h-[44px] text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-180 ${
                    isActive
                      ? 'text-[#F4B254]'
                      : 'text-[#D6CFC9] hover:text-white'
                  }`}
                >
                  <span>{cat.label}</span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ml-1.5 ${
                      isActive ? 'text-[#F4B254]' : 'text-[#9E958E]'
                    }`}
                  >
                    {matchingForCat}
                  </span>
                </button>
              );
            })}

            {/* Sliding Palm Gold Underline animated strictly with transform */}
            {underlineStyle.ready && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 left-0 h-[2.5px] w-px bg-[#F4B254] origin-left transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  transform: `translate3d(${underlineStyle.left}px, 0, 0) scaleX(${underlineStyle.width})`,
                }}
              />
            )}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 min-w-0">
        {/* Scrollable Dietary Filter Row (scroll-snap, hidden scrollbar, no orphaned wrap) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-8 min-w-0">
          <div
            className="no-scrollbar flex items-center gap-2 overflow-x-auto snap-x snap-proximity py-0.5 min-w-0"
            role="group"
            aria-label="Dietary preference filters"
          >
            <button
              type="button"
              onClick={clearDietFilters}
              aria-pressed={selectedDiets.length === 0}
              className={`snap-start menu-btn px-3.5 py-2 min-h-[44px] rounded-[8px] text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
                selectedDiets.length === 0
                  ? 'bg-[#1D1917] border-[#1D1917] text-white'
                  : 'bg-[#FFFDF9] border-[rgba(29,25,23,0.16)] text-[#59504A] hover:text-[#1D1917]'
              }`}
            >
              All Diets
            </button>

            {DIETARY_FILTERS.map(({ id, label, Icon }) => {
              const active = selectedDiets.includes(id);
              const dietCount = menuItems.filter(
                (item) =>
                  (activeCategory === 'all' || item.category === activeCategory) &&
                  (item.dietaryTags || []).includes(id)
              ).length;

              const activeColors =
                id === 'spicy'
                  ? 'bg-[#A61C24] border-[#A61C24] text-white'
                  : id === 'gluten-free'
                    ? 'bg-[#B8450D] border-[#B8450D] text-white'
                    : 'bg-[#2F5D46] border-[#2F5D46] text-white';

              const iconInactiveColor =
                id === 'spicy'
                  ? 'text-[#A61C24]'
                  : id === 'gluten-free'
                    ? 'text-[#B8450D]'
                    : 'text-[#2F5D46]';

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => toggleDietFilter(id)}
                  aria-pressed={active}
                  className={`snap-start menu-btn inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-[8px] text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? activeColors
                      : 'bg-[#FFFDF9] border-[rgba(29,25,23,0.16)] text-[#1D1917] hover:bg-[#F3EAD9]'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : iconInactiveColor}`}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-white/85' : 'text-[#59504A]'
                    }`}
                  >
                    {dietCount}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 text-xs text-[#59504A] tabular-nums shrink-0">
            <span>
              Showing <span className="font-mono font-semibold text-[#1D1917]">{filteredItems.length}</span>{' '}
              {filteredItems.length === 1 ? 'dish' : 'dishes'}
            </span>
            {selectedDiets.length > 0 && (
              <button
                type="button"
                onClick={clearDietFilters}
                className="editorial-link text-[#A61C24] font-semibold hover:text-[#84141B] cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Desktop/Tablet Cart Summary Banner */}
        {cartItemCount > 0 && (
          <div className="panel-fade-in hidden md:flex mb-8 p-4 rounded-[12px] bg-[#193B2C] text-[#FAF5EC] border border-[#2F5D46] items-center justify-between gap-4 min-w-0">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-[10px] bg-[#F4B254] text-[#1D1917] flex items-center justify-center shrink-0">
                <ShoppingBag className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white tabular-nums">
                  Current Order: {cartItemCount} {cartItemCount === 1 ? 'item' : 'items'} · Subtotal{' '}
                  <span className="font-mono text-[#F4B254]">{formatNaira(cartSubtotal)}</span>
                </p>
                <p className="text-xs text-[#D8E6DD] mt-0.5 tabular-nums">
                  Est. total incl. {Math.round(RESTAURANT_INFO.serviceFeeRate * 100)}% packaging:{' '}
                  <span className="font-mono font-semibold text-white">
                    {formatNaira(estimatedOrderTotal)}
                  </span>{' '}
                  before Orda Delivery
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenCart}
              className="menu-btn inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-[10px] bg-[#A61C24] text-white text-sm font-medium hover:bg-[#84141B] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Review Cart &amp; Checkout</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Structured Menu Sections with 200ms Filter Crossfade */}
        <div
          className={`menu-filter-fade min-w-0 ${
            isFiltering ? 'opacity-30 translate-y-1' : 'opacity-100 translate-y-0'
          }`}
        >
          {filteredItems.length === 0 ? (
            <div className="bg-[#FFFDF9] border border-[rgba(29,25,23,0.12)] rounded-[12px] p-8 sm:p-10 text-center">
              <UtensilsCrossed className="w-8 h-8 text-[#59504A] mx-auto mb-3" />
              <p className="font-display text-lg font-medium text-[#1D1917]">
                No dishes matched your current filters
              </p>
              <p className="text-sm text-[#59504A] mt-1">
                Try clearing a dietary filter or switching back to All Categories.
              </p>
              <button
                type="button"
                onClick={() => {
                  triggerFilterFade();
                  setActiveCategory('all');
                  setSelectedDiets([]);
                  setSearchQuery('');
                }}
                className="menu-btn mt-4 px-5 py-2.5 min-h-[44px] rounded-[10px] bg-[#A61C24] text-sm font-medium text-white hover:bg-[#84141B] cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            <div className="space-y-12 sm:space-y-16 min-w-0">
              {groupedSections.map((section) => {
                const isDrinksSection = section.id === 'drinks';
                const isSwallowSection = section.id === 'swallows';
                const isProteinsSection = section.id === 'proteins';

                return (
                  <section key={section.id} aria-labelledby={`menu-cat-${section.id}`} className="space-y-5 min-w-0">
                    {/* Printed Menu Category Header + Sparing Adire SVG Rule */}
                    <div className="space-y-2.5 min-w-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 min-w-0">
                        <div className="min-w-0">
                          <h3
                            id={`menu-cat-${section.id}`}
                            className="font-display text-2xl sm:text-3xl font-semibold text-[#1D1917] tracking-tight"
                          >
                            {section.sectionIndex && (
                              <span
                                className={`font-mono text-base sm:text-lg font-semibold mr-2 tabular-nums ${section.accentClass}`}
                              >
                                {section.sectionIndex}
                              </span>
                            )}
                            {section.title}
                          </h3>
                          {section.subtitle && (
                            <p className="text-xs sm:text-sm text-[#59504A] mt-1 max-w-2xl leading-[1.5]">
                              {section.subtitle}
                            </p>
                          )}
                        </div>
                        <span className="font-mono text-xs font-medium text-[#59504A] tabular-nums shrink-0">
                          {section.items.length} {section.items.length === 1 ? 'dish' : 'dishes'}
                        </span>
                      </div>
                      <AdireDivider tone="light" />
                    </div>

                    {/* Section-Specific Layout Rhythms */}
                    {isDrinksSection ? (
                      section.items.length <= 2 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 min-w-0">
                          {section.items.map((item, idx) =>
                            renderFoodRowCard(item, idx, 'standard', section.hoverBorderClass)
                          )}
                        </div>
                      ) : (
                        /* 04. Drinks & Packaging: 2-Column Mobile / 3-4 Column Shelf Grid */
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 min-w-0">
                          {section.items.map((item, idx) => renderDrinkGridCard(item, idx))}
                        </div>
                      )
                    ) : isProteinsSection ? (
                      /* 03. Proteins: Wide Single-Column Buka Counter Ledger */
                      <div className="flex flex-col gap-3 max-w-4xl min-w-0">
                        {section.items.map((item, idx) =>
                          renderFoodRowCard(item, idx, 'ledger', section.hoverBorderClass)
                        )}
                      </div>
                    ) : isSwallowSection ? (
                      /* 01. Swallow: Spotlight First Dish + 2-Column Row Grid */
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 min-w-0">
                        {section.items.map((item, idx) =>
                          renderFoodRowCard(
                            item,
                            idx,
                            idx === 0 && !searchQuery.trim() ? 'spotlight' : 'standard',
                            section.hoverBorderClass
                          )
                        )}
                      </div>
                    ) : (
                      /* 02. Rice (or Search Mixed Results): Balanced 2-Column Row Grid */
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 min-w-0">
                        {section.items.map((item, idx) =>
                          renderFoodRowCard(item, idx, 'standard', section.hoverBorderClass)
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Sticky Bottom Cart Bar on Mobile */}
      {cartItemCount > 0 && (
        <div className="md:hidden fixed bottom-0 inset-x-0 z-40 px-3 pb-3 pt-1 pointer-events-none">
          <button
            type="button"
            onClick={onOpenCart}
            className={`pointer-events-auto w-full min-h-[48px] px-4 py-2.5 rounded-[12px] bg-[#1D1917] text-[#FAF5EC] border border-[rgba(250,245,236,0.18)] flex items-center justify-between gap-3 cursor-pointer transition-transform duration-180 active:scale-[0.98] ${
              stickyCartBump ? 'cart-badge-bump' : ''
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center justify-center min-w-[26px] h-6 px-1.5 rounded-full bg-[#A61C24] text-white font-mono text-xs font-semibold tabular-nums">
                {cartItemCount}
              </span>
              <span className="text-xs font-medium truncate">
                {cartItemCount === 1 ? '1 item in cart' : `${cartItemCount} items in cart`}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-sm font-semibold tabular-nums text-white">
                {formatNaira(cartSubtotal)}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-[#A61C24] text-white text-xs font-semibold">
                <span>Cart</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </div>
          </button>
        </div>
      )}

      <DishCustomizerModal
        item={customizingItem}
        onClose={() => setCustomizingItem(null)}
        onAddToCart={(item, qty, opts, note) => {
          onAddToCart(item, qty, opts, note);
          setStickyCartBump(true);
          window.setTimeout(() => setStickyCartBump(false), 300);
        }}
      />
    </section>
  );
}
