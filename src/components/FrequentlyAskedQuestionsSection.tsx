import { CreditCard, MapPin, Minus, Phone, Plus, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { DELIVERY_ZONES, HERO_MEDIA, RESTAURANT_INFO, formatNaira } from '../data/embassyData';
import { useScrollReveal } from '../hooks/useScrollReveal';

type FaqTopic = 'all' | 'delivery' | 'payments' | 'vip';

interface FaqItem {
  id: string;
  topic: Exclude<FaqTopic, 'all'>;
  topicLabel: string;
  question: string;
  answer: string;
  highlights?: string[];
  actionLabel?: string;
  actionTargetId?: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-delivery-radius',
    topic: 'delivery',
    topicLabel: 'Osogbo Delivery Radius',
    question: 'Which areas in Osogbo do you deliver to, and how long does dispatch take?',
    answer:
      'We dispatch hot meals via Orda Delivery directly from our kitchen at No. 1 Jaleyemi Junction across three core Osogbo zones, 7:00 AM – 10:00 PM daily. Fees and times are in the delivery table above.',
    highlights: [
      `Free Osogbo delivery on orders from ${formatNaira(RESTAURANT_INFO.freeDeliveryThreshold)}`,
    ],
    actionLabel: 'Preview route on the Jaleyemi map',
    actionTargetId: 'location',
  },
  {
    id: 'faq-payment-methods',
    topic: 'payments',
    topicLabel: 'Accepted Payments',
    question: 'What payment methods are accepted, including Pay on Delivery?',
    answer:
      'You can settle your order online or at your doorstep using any convenient Nigerian payment option—with zero hidden charges:',
    highlights: [
      'Pay on Delivery: Cash or instant mobile POS transfer to our rider upon arrival',
      'Instant Bank Transfer & Bank USSD (GTBank, Zenith, Access, UBA, FirstBank)',
      'Nigerian Debit Cards (Verve, Mastercard, Visa)',
      `Direct WhatsApp Order Fallback (${RESTAURANT_INFO.phoneDisplay}) if you prefer chatting with the kitchen`,
    ],
    actionLabel: 'Browse the Digital Menu',
    actionTargetId: 'menu',
  },
  {
    id: 'faq-pay-on-delivery-rules',
    topic: 'payments',
    topicLabel: 'Pay on Delivery Trust',
    question: 'Are there limits or extra fees when choosing Pay on Delivery in Osogbo?',
    answer:
      'No extra surcharge is added for Pay on Delivery within our Osogbo zones. For smooth handoff, our dispatch rider confirms your EMB-ORD code on arrival before you pay by cash or rider POS—or you can switch to instant Bank Transfer anytime.',
    highlights: [
      'Every order receives a live EMB-ORD tracking code to follow Preparing → Ready → Out for Delivery',
      'Large office or party catering orders above ₦40,000 require a confirmation deposit with our kitchen desk',
    ],
  },
  {
    id: 'faq-vip-lounge',
    topic: 'vip',
    topicLabel: 'VIP Lounge Experience',
    question: 'What is included in the Embassy VIP Lounge dining experience?',
    answer:
      'Located inside our renovated Jaleyemi hall opposite Jaleyemi Hospital, the VIP Lounge is a serene, air-conditioned, noise-free space built for client lunches, medical staff breaks, and intimate family dining.',
    highlights: [
      'Priority table service and quiet ambient acoustics separate from peak counter traffic',
      `Reservation includes a ${formatNaira(RESTAURANT_INFO.vipDepositAmount)} dining credit that is 100% applied toward your final food and drinks bill`,
      '15-minute grace window held for your booking reference (EMB-RES) plus direct access to chilled Mini-Mart beverages',
    ],
    actionLabel: 'Reserve a VIP Lounge table',
    actionTargetId: 'reservations',
  },
  {
    id: 'faq-preorder-table',
    topic: 'vip',
    topicLabel: 'Table Pre-Orders',
    question: 'Can I pre-order my Amala or Rice dish when reserving a table?',
    answer:
      'Yes. Book your Main Hall booth or VIP Lounge table first to receive your EMB-RES booking reference, then enter that reference when placing a pickup or dine-in order in your Bag so our kitchen times your meal to land hot as you arrive.',
    actionLabel: 'Go to Table Reservations',
    actionTargetId: 'reservations',
  },
  {
    id: 'faq-catering-office',
    topic: 'delivery',
    topicLabel: 'Office & Event Trays',
    question: 'Do you handle bulk office lunches or party coolers around Osogbo?',
    answer:
      'Yes. Use our Catering & Event Tray Builder for boxed office/hospital lunch packs (minimum 10 packs) as well as full 25-guest Amala & Abula and Party Jollof coolers delivered hot across Osogbo.',
    actionLabel: 'Open Catering Quote Builder',
    actionTargetId: 'catering',
  },
];

const TOPIC_TABS: { id: FaqTopic; label: string }[] = [
  { id: 'all', label: 'All Questions' },
  { id: 'delivery', label: 'Orda Delivery' },
  { id: 'payments', label: 'Payments & COD' },
  { id: 'vip', label: 'VIP Lounge' },
];

const TOPIC_ACCENT_COLOR: Record<Exclude<FaqTopic, 'all'>, string> = {
  delivery: 'text-[#B8450D]',
  payments: 'text-[#2F5D46]',
  vip: 'text-[#A61C24]',
};

export default function FrequentlyAskedQuestionsSection() {
  const [selectedTopic, setSelectedTopic] = useState<FaqTopic>('all');
  const [openId, setOpenId] = useState<string>(FAQ_ITEMS[0].id);
  const { ref: sectionRef, visible: sectionVisible } = useScrollReveal<HTMLElement>();

  const visibleFaqs =
    selectedTopic === 'all'
      ? FAQ_ITEMS
      : FAQ_ITEMS.filter((item) => item.topic === selectedTopic);

  const handleTopicChange = (topic: FaqTopic) => {
    setSelectedTopic(topic);
    const matching =
      topic === 'all' ? FAQ_ITEMS : FAQ_ITEMS.filter((item) => item.topic === topic);
    if (matching.length > 0 && !matching.some((m) => m.id === openId)) {
      setOpenId(matching[0].id);
    }
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      id="faq"
      ref={sectionRef}
      aria-label="Frequently Asked Questions"
      className="py-12 sm:py-20 border-b border-[rgba(29,25,23,0.12)] bg-[#FFFDF9]"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 min-w-0">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start min-w-0">
          {/* Left Sticky Editorial Intro & Topic Filter */}
          <div
            data-visible={sectionVisible}
            className="reveal-block lg:col-span-5 lg:sticky lg:top-24 space-y-5 min-w-0"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A61C24] mb-1.5">
                Frequently Asked Questions
              </p>
              <h2
                className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-[#1D1917]"
                style={{ textWrap: 'balance' }}
              >
                Clear answers before you order or visit.
              </h2>
              <p className="mt-3 text-sm sm:text-[15px] text-[#59504A] leading-[1.55]">
                Everything you need to know about Orda Delivery times, Pay on Delivery, and
                reserving our quiet VIP Lounge at Jaleyemi Junction.
              </p>
            </div>

            {/* Topic Switcher (horizontal scroll-snap on narrow phones) */}
            <div
              className="no-scrollbar flex items-center gap-2 overflow-x-auto snap-x snap-proximity py-0.5 min-w-0"
              role="tablist"
              aria-label="Filter FAQ topics"
            >
              {TOPIC_TABS.map((tab) => {
                const active = selectedTopic === tab.id;
                const activeStyle =
                  tab.id === 'delivery'
                    ? 'bg-[#B8450D] border-[#B8450D] text-white'
                    : tab.id === 'payments'
                      ? 'bg-[#2F5D46] border-[#2F5D46] text-white'
                      : tab.id === 'vip'
                        ? 'bg-[#A61C24] border-[#A61C24] text-white'
                        : 'bg-[#1D1917] border-[#1D1917] text-[#FAF5EC]';
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleTopicChange(tab.id)}
                    className={`snap-start menu-btn px-3.5 py-2 min-h-[44px] rounded-[8px] text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? activeStyle
                        : 'bg-[#FAF5EC] border-[rgba(29,25,23,0.16)] text-[#1D1917] hover:bg-[#F3EAD9]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Quick Assurance Summary Card */}
            <div className="py-4 border-y border-[rgba(29,25,23,0.12)] space-y-3 min-w-0">
              <div className="grid grid-cols-1 gap-2.5 text-xs text-[#1D1917]">
                <p className="flex items-start gap-2.5 min-w-0">
                  <img
                    src={HERO_MEDIA.ordaLogo}
                    alt="Orda Delivery"
                    width={16}
                    height={16}
                    className="w-4 h-4 object-contain mt-0.5 shrink-0"
                  />
                  <span>
                    <strong className="text-[#B8450D]">Orda Delivery</strong> (~
                    {RESTAURANT_INFO.estimatedDeliveryMinutes} mins · Free ≥{' '}
                    <span className="font-semibold text-[#2F5D46]">
                      {formatNaira(RESTAURANT_INFO.freeDeliveryThreshold)}
                    </span>
                    )
                  </span>
                </p>
                <p className="flex items-start gap-2.5 min-w-0">
                  <CreditCard className="w-4 h-4 text-[#2F5D46] mt-0.5 shrink-0" aria-hidden="true" />
                  <span>Card · Transfer · USSD · Pay on Delivery (Cash/POS)</span>
                </p>
                <p className="flex items-start gap-2.5 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-[#A61C24] mt-0.5 shrink-0" aria-hidden="true" />
                  <span>
                    VIP Lounge: {formatNaira(RESTAURANT_INFO.vipDepositAmount)} credit 100% applied
                    to your bill
                  </span>
                </p>
              </div>

              <div className="pt-3 border-t border-[rgba(29,25,23,0.1)] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#59504A]">Need direct kitchen help?</span>
                <a
                  href={`tel:${RESTAURANT_INFO.phoneDisplay.replace(/\s+/g, '')}`}
                  className="editorial-link inline-flex items-center gap-1.5 font-semibold text-[#A61C24] tabular-nums min-h-[44px]"
                >
                  <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                  {RESTAURANT_INFO.phoneDisplay}
                </a>
              </div>
            </div>
          </div>

          {/* Right Expandable FAQ Accordion + Osogbo Delivery Table */}
          <div className="lg:col-span-7 min-w-0">
            <div data-visible={sectionVisible} className="reveal-block mb-10 min-w-0">
              <div className="flex items-center justify-between gap-3 mb-3">
                <h3 className="font-display text-xl font-semibold tracking-tight text-[#1D1917] inline-flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#B8450D] shrink-0" aria-hidden="true" />
                  <span>Osogbo Orda Delivery zones</span>
                </h3>
              </div>
              <ul className="border-t border-[rgba(29,25,23,0.22)]">
                {DELIVERY_ZONES.map((zone) => (
                  <li
                    key={zone.id}
                    className="py-3.5 border-b border-[rgba(29,25,23,0.12)] flex items-start justify-between gap-4 min-w-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1D1917] break-words">{zone.name}</p>
                      <p className="text-xs text-[#59504A] mt-0.5 break-words">{zone.landmarks}</p>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p className="font-mono text-sm font-semibold text-[#A61C24]">
                        {formatNaira(zone.fee)}
                      </p>
                      <p className="text-xs text-[#2F5D46] font-medium mt-0.5">{zone.etaMinutes}</p>
                    </div>
                  </li>
                ))}
                <li className="py-3.5 border-b border-[rgba(29,25,23,0.12)] bg-[#EEF4F0]/60 px-3 -mx-3 rounded-[6px] flex items-center justify-between gap-4 text-sm tabular-nums">
                  <span className="font-medium text-[#2F5D46]">Free Orda Delivery on orders from</span>
                  <span className="font-mono font-semibold text-[#2F5D46]">
                    {formatNaira(RESTAURANT_INFO.freeDeliveryThreshold)}
                  </span>
                </li>
              </ul>
            </div>

            {visibleFaqs.map((item, idx) => {
              const isOpen = openId === item.id;
              const panelId = `${item.id}-panel`;
              const buttonId = `${item.id}-button`;

              return (
                <div
                  key={item.id}
                  data-visible={sectionVisible}
                  style={{ transitionDelay: `${Math.min(idx, 5) * 60}ms` }}
                  className="reveal-block border-b border-[rgba(29,25,23,0.12)] first:border-t first:border-t-[rgba(29,25,23,0.22)] min-w-0"
                >
                  <h3>
                    <button
                      id={buttonId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenId(isOpen ? '' : item.id)}
                      className="w-full py-4 min-h-[44px] text-left flex items-start justify-between gap-3 cursor-pointer transition-colors duration-150 ease-out hover:text-[#A61C24]"
                    >
                      <div className="space-y-1 min-w-0">
                        <span
                          className={`text-[11px] font-semibold uppercase tracking-wider block ${
                            TOPIC_ACCENT_COLOR[item.topic]
                          }`}
                        >
                          {item.topicLabel}
                        </span>
                        <span className="font-display text-base sm:text-lg font-medium text-[#1D1917] leading-snug block break-words">
                          {item.question}
                        </span>
                      </div>
                      <span
                        className={`w-11 h-6 inline-flex items-center justify-end shrink-0 ${
                          isOpen ? 'text-[#A61C24]' : 'text-[#1D1917]'
                        }`}
                        aria-hidden="true"
                      >
                        {isOpen ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                      </span>
                    </button>
                  </h3>

                  {isOpen && (
                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={buttonId}
                      className="panel-fade-in pb-5 space-y-3 text-sm text-[#59504A] leading-[1.65]"
                    >
                      <p>{item.answer}</p>

                      {item.highlights && item.highlights.length > 0 && (
                        <ul className="space-y-1.5 pl-4 list-disc marker:text-[#59504A] text-[#1D1917] text-xs sm:text-sm">
                          {item.highlights.map((point) => (
                            <li key={point} className="break-words">
                              {point}
                            </li>
                          ))}
                        </ul>
                      )}

                      {item.actionLabel && item.actionTargetId && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => scrollToSection(item.actionTargetId!)}
                            className="editorial-link text-xs font-semibold text-[#1D1917] hover:text-[#A61C24] py-1 min-h-[44px] inline-flex items-center cursor-pointer"
                          >
                            {item.actionLabel}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
