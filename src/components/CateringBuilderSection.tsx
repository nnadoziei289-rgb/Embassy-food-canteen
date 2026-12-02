import {
  Building2,
  CheckCircle2,
  MessageSquare,
  Minus,
  Plus,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { useState } from 'react';
import { CATERING_PACKAGES, formatNaira, RESTAURANT_INFO } from '../data/embassyData';
import { useScrollReveal } from '../hooks/useScrollReveal';
import type { CateringInquiryRecord } from '../types/canteen';

const EVENT_TYPES = [
  'Office / Hospital Team Lunch',
  'Corporate Meeting & Seminar',
  'Birthday / Naming Ceremony',
  'Family Celebration',
  'Religious / Community Gathering',
];

function buildWhatsAppCateringUrl(summaryText: string): string {
  const digits = RESTAURANT_INFO.phoneDisplay.replace(/\D/g, '');
  const normalized = digits.startsWith('0') ? `234${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(summaryText)}`;
}

export default function CateringBuilderSection() {
  const today = new Date().toISOString().split('T')[0];
  const { ref: sectionRef, visible: sectionVisible } = useScrollReveal<HTMLElement>();

  const [quantities, setQuantities] = useState<Record<string, number>>({
    'cat-office-lunch-box': 10,
  });
  const [organizationName, setOrganizationName] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [eventType, setEventType] = useState(EVENT_TYPES[0]);
  const [eventDate, setEventDate] = useState(today);
  const [serviceTime, setServiceTime] = useState('12:30 PM');
  const [guestCount, setGuestCount] = useState(25);
  const [fulfillmentMode, setFulfillmentMode] = useState<'delivery' | 'pickup'>('delivery');
  const [venueAddress, setVenueAddress] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedQuote, setSubmittedQuote] = useState<CateringInquiryRecord | null>(null);

  const adjustQuantity = (pkgId: string, minUnits: number, delta: number) => {
    setQuantities((prev) => {
      const current = prev[pkgId] || 0;
      let next = current + delta;
      if (current === 0 && delta > 0) {
        next = minUnits;
      } else if (delta < 0 && current <= minUnits) {
        next = 0;
      }
      return {
        ...prev,
        [pkgId]: Math.max(0, Math.min(250, next)),
      };
    });
  };

  const selectedPackages = CATERING_PACKAGES.filter((pkg) => (quantities[pkg.id] || 0) > 0).map(
    (pkg) => ({
      pkg,
      quantity: quantities[pkg.id] || 0,
      lineTotal: pkg.pricePerUnit * (quantities[pkg.id] || 0),
    })
  );

  const estimatedTotal = selectedPackages.reduce((sum, line) => sum + line.lineTotal, 0);

  const buildWhatsAppDraft = (inquiryCode?: string) => {
    const linesText = selectedPackages
      .map(
        (l) =>
          `• ${l.quantity}× ${l.pkg.name} (${l.pkg.unitLabel}) — ${formatNaira(l.lineTotal)}`
      )
      .join('\n');

    return [
      `Hello Embassy Food Canteen (Osogbo), I would like to request catering${
        inquiryCode ? ` (Ref: ${inquiryCode})` : ''
      }:`,
      '',
      linesText || '• Custom Catering Inquiry',
      '',
      `Estimated Total: ${formatNaira(estimatedTotal)}`,
      `Occasion: ${eventType}`,
      `Date & Time: ${eventDate} at ${serviceTime} (${guestCount} guests)`,
      `Fulfillment: ${
        fulfillmentMode === 'delivery'
          ? `Delivery to ${venueAddress || 'Osogbo'}`
          : 'Jaleyemi Kitchen Pickup'
      }`,
      `Host / Org: ${organizationName || contactName || 'Guest'} (${contactPhone || 'N/A'})`,
      notes ? `Notes: ${notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (selectedPackages.length === 0) {
      setErrorMsg('Add at least one lunch pack, party cooler, or protein tray to build your quote.');
      return;
    }
    if (!contactName.trim() || !contactPhone.trim()) {
      setErrorMsg('Please enter a contact name and Nigerian phone number.');
      return;
    }
    if (fulfillmentMode === 'delivery' && !venueAddress.trim()) {
      setErrorMsg('Please enter your office, hospital wing, or event venue in Osogbo.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/catering', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationName,
          contactName,
          contactPhone,
          contactEmail,
          eventType,
          eventDate,
          serviceTime,
          guestCount,
          fulfillmentMode,
          venueAddress,
          notes,
          items: selectedPackages.map((line) => ({
            packageId: line.pkg.id,
            quantity: line.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not submit catering quote.');
      }
      setSubmittedQuote(data.inquiry);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send catering inquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="catering"
      ref={sectionRef}
      className="py-12 sm:py-20 bg-[#F4E9D6] border-b border-[rgba(29,25,23,0.12)]"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 min-w-0">
        <div
          data-visible={sectionVisible}
          className="reveal-block flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[rgba(29,25,23,0.14)] min-w-0"
        >
          <div className="space-y-1.5 max-w-2xl min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#B8450D]">
              <UtensilsCrossed className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Office Lunch &amp; Event Trays</span>
            </div>
            <h2
              className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-[#1D1917]"
              style={{ textWrap: 'balance' }}
            >
              Osogbo Group Catering &amp; Party Coolers
            </h2>
            <p className="text-sm sm:text-base text-[#59504A] leading-[1.55]">
              Ideal for Jaleyemi Hospital teams, corporate offices, naming ceremonies, and weekend
              gatherings. Build your bulk order estimate below and confirm directly with our kitchen.
            </p>
          </div>
          <div className="text-xs font-semibold text-[#2F5D46] shrink-0">
            Bulk discounts available on orders of 50+ guests
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start min-w-0">
          {/* Left: Interactive Tray & Pack Selector */}
          <div className="lg:col-span-7 space-y-3 min-w-0">
            {CATERING_PACKAGES.map((pkg, idx) => {
              const qty = quantities[pkg.id] || 0;
              const isSelected = qty > 0;
              const categoryColor = pkg.category.includes('Office')
                ? 'text-[#2F5D46]'
                : pkg.category.includes('Protein')
                  ? 'text-[#B8450D]'
                  : 'text-[#A61C24]';
              return (
                <div
                  key={pkg.id}
                  data-visible={sectionVisible}
                  style={{ transitionDelay: `${Math.min(idx, 5) * 60}ms` }}
                  className={`reveal-block p-4 sm:p-5 rounded-[12px] bg-[#FFFDF9] border min-w-0 transition-colors duration-200 ${
                    isSelected
                      ? 'border-[#A61C24]'
                      : 'border-[rgba(29,25,23,0.12)] hover:border-[rgba(29,25,23,0.28)]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 min-w-0">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className={`font-semibold ${categoryColor}`}>{pkg.category}</span>
                        <span aria-hidden="true" className="text-[#59504A]">
                          ·
                        </span>
                        <span className="text-[#59504A]">{pkg.servingLabel}</span>
                      </div>
                      <h3 className="font-display text-base sm:text-lg font-semibold text-[#1D1917] break-words">
                        {pkg.name}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#59504A] leading-[1.5] break-words">
                        {pkg.description}
                      </p>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[rgba(29,25,23,0.1)]">
                      <div className="sm:text-right">
                        <p className="font-mono text-base font-semibold text-[#1D1917] tabular-nums">
                          {formatNaira(pkg.pricePerUnit)}
                        </p>
                        <p className="text-[11px] text-[#59504A]">
                          per {pkg.unitLabel} (min {pkg.minUnits})
                        </p>
                      </div>

                      <div className="inline-flex items-center border border-[rgba(29,25,23,0.16)] rounded-[10px] bg-[#FFFDF9]">
                        <button
                          type="button"
                          onClick={() => adjustQuantity(pkg.id, pkg.minUnits, -1)}
                          aria-label={`Decrease ${pkg.name}`}
                          className="w-11 h-11 inline-flex items-center justify-center text-[#1D1917] hover:bg-[#F3EAD9] rounded-l-[10px] transition-colors duration-180 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-10 text-center font-mono text-xs font-semibold tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            adjustQuantity(pkg.id, pkg.minUnits, pkg.minUnits >= 10 ? 5 : 1)
                          }
                          aria-label={`Increase ${pkg.name}`}
                          className="w-11 h-11 inline-flex items-center justify-center text-[#1D1917] hover:bg-[#F3EAD9] rounded-r-[10px] transition-colors duration-180 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Live Quote Summary & Booking Form */}
          <div className="lg:col-span-5 bg-[#FFFDF9] border border-[rgba(29,25,23,0.16)] rounded-[12px] p-4 sm:p-6 lg:sticky lg:top-24 min-w-0">
            {submittedQuote ? (
              <div className="space-y-5 min-w-0">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-[#A61C24] mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#A61C24]">
                      Catering Request Logged
                    </p>
                    <h3 className="font-display text-2xl font-semibold text-[#1D1917] break-words">
                      Ref: {submittedQuote.inquiryCode}
                    </h3>
                  </div>
                </div>

                <div className="p-4 rounded-[10px] bg-[#FFFDF9] border border-[rgba(29,25,23,0.12)] space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#59504A]">Host / Organization</span>
                    <span className="font-semibold text-[#1D1917] text-right break-words">
                      {submittedQuote.organizationName}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#59504A]">Date &amp; Service Time</span>
                    <span className="font-semibold text-[#1D1917] tabular-nums text-right">
                      {submittedQuote.eventDate} · {submittedQuote.serviceTime}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#59504A]">Estimated Total</span>
                    <span className="font-mono font-semibold text-[#A61C24] tabular-nums">
                      {formatNaira(submittedQuote.estimatedTotal)}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-[#59504A] leading-relaxed">
                  Our Jaleyemi Catering Desk has received your tray breakdown. For immediate
                  event slot lock-in, send your confirmation straight to WhatsApp:
                </p>

                <div className="flex flex-col gap-2.5">
                  <a
                    href={buildWhatsAppCateringUrl(buildWhatsAppDraft(submittedQuote.inquiryCode))}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="menu-btn w-full min-h-[44px] py-3 px-4 rounded-[10px] bg-[#A61C24] text-white text-sm font-medium hover:bg-[#84141B] inline-flex items-center justify-center gap-2"
                  >
                    <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Send Catering Quote on WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setSubmittedQuote(null)}
                    className="menu-btn w-full min-h-[44px] py-2.5 rounded-[10px] border border-[rgba(29,25,23,0.16)] bg-[#FFFDF9] text-xs font-medium text-[#1D1917] hover:bg-[#F3EAD9] cursor-pointer"
                  >
                    Build Another Catering Estimate
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitQuote} className="space-y-4 min-w-0">
                <div className="pb-4 border-b border-[rgba(29,25,23,0.12)]">
                  <div className="flex items-baseline justify-between gap-2 flex-wrap">
                    <h3 className="font-display text-xl font-semibold text-[#1D1917]">
                      Your Catering Estimate
                    </h3>
                    <span className="font-mono text-xl font-semibold text-[#A61C24] tabular-nums">
                      {formatNaira(estimatedTotal)}
                    </span>
                  </div>
                  {selectedPackages.length > 0 ? (
                    <ul className="mt-2.5 space-y-1 text-xs text-[#59504A]">
                      {selectedPackages.map((line) => (
                        <li key={line.pkg.id} className="flex justify-between gap-2 min-w-0">
                          <span className="min-w-0 break-words">
                            <strong className="font-mono text-[#1D1917] tabular-nums">
                              {line.quantity}×
                            </strong>{' '}
                            {line.pkg.name}
                          </span>
                          <span className="font-mono text-[#1D1917] tabular-nums shrink-0">
                            {formatNaira(line.lineTotal)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-[#59504A]">
                      Use the + buttons on the left to add coolers, lunch packs, or protein trays.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                  <div className="min-w-0">
                    <label
                      htmlFor="cat-org"
                      className="block text-xs font-medium text-[#59504A] mb-1"
                    >
                      Company / Host Name
                    </label>
                    <div className="relative">
                      <Building2 className="w-3.5 h-3.5 text-[#59504A] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="cat-org"
                        type="text"
                        value={organizationName}
                        onChange={(e) => setOrganizationName(e.target.value)}
                        placeholder="e.g. Jaleyemi Clinic / Chief Ade"
                        className="w-full pl-8 pr-3 py-2 min-h-[44px] rounded-[10px] bg-[#FFFDF9] border border-[rgba(29,25,23,0.16)] text-sm focus:outline-none focus:border-[#A61C24]"
                      />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <label
                      htmlFor="cat-contact"
                      className="block text-xs font-medium text-[#59504A] mb-1"
                    >
                      Contact Person *
                    </label>
                    <input
                      id="cat-contact"
                      type="text"
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Full Name"
                      className="w-full px-3 py-2 min-h-[44px] rounded-[10px] bg-[#FFFDF9] border border-[rgba(29,25,23,0.16)] text-sm focus:outline-none focus:border-[#A61C24]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                  <div className="min-w-0">
                    <label
                      htmlFor="cat-phone"
                      className="block text-xs font-medium text-[#59504A] mb-1"
                    >
                      Phone / WhatsApp *
                    </label>
                    <input
                      id="cat-phone"
                      type="tel"
                      required
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="+234 902..."
                      className="w-full px-3 py-2 min-h-[44px] rounded-[10px] bg-[#FFFDF9] border border-[rgba(29,25,23,0.16)] text-sm tabular-nums focus:outline-none focus:border-[#A61C24]"
                    />
                  </div>
                  <div className="min-w-0">
                    <label
                      htmlFor="cat-email"
                      className="block text-xs font-medium text-[#59504A] mb-1"
                    >
                      Email (Optional)
                    </label>
                    <input
                      id="cat-email"
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="events@company.ng"
                      className="w-full px-3 py-2 min-h-[44px] rounded-[10px] bg-[#FFFDF9] border border-[rgba(29,25,23,0.16)] text-sm focus:outline-none focus:border-[#A61C24]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 min-w-0">
                  <div className="sm:col-span-2 min-w-0">
                    <label
                      htmlFor="cat-event"
                      className="block text-xs font-medium text-[#59504A] mb-1"
                    >
                      Event Type
                    </label>
                    <select
                      id="cat-event"
                      value={eventType}
                      onChange={(e) => setEventType(e.target.value)}
                      className="w-full px-3 py-2 min-h-[44px] rounded-[10px] bg-[#FFFDF9] border border-[rgba(29,25,23,0.16)] text-sm focus:outline-none focus:border-[#A61C24]"
                    >
                      {EVENT_TYPES.map((ev) => (
                        <option key={ev} value={ev}>
                          {ev}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label
                      htmlFor="cat-guests"
                      className="block text-xs font-medium text-[#59504A] mb-1"
                    >
                      Guests
                    </label>
                    <div className="relative">
                      <Users className="w-3.5 h-3.5 text-[#59504A] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="cat-guests"
                        type="number"
                        min={10}
                        max={2000}
                        value={guestCount}
                        onChange={(e) => setGuestCount(Number(e.target.value) || 25)}
                        className="w-full pl-8 pr-2 py-2 min-h-[44px] rounded-[10px] bg-[#FFFDF9] border border-[rgba(29,25,23,0.16)] font-mono text-sm tabular-nums focus:outline-none focus:border-[#A61C24]"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 min-w-0">
                  <div className="min-w-0">
                    <label
                      htmlFor="cat-date"
                      className="block text-xs font-medium text-[#59504A] mb-1"
                    >
                      Event Date *
                    </label>
                    <input
                      id="cat-date"
                      type="date"
                      min={today}
                      required
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="w-full px-3 py-2 min-h-[44px] rounded-[10px] bg-[#FFFDF9] border border-[rgba(29,25,23,0.16)] text-sm tabular-nums focus:outline-none focus:border-[#A61C24]"
                    />
                  </div>
                  <div className="min-w-0">
                    <label
                      htmlFor="cat-time"
                      className="block text-xs font-medium text-[#59504A] mb-1"
                    >
                      Service Time
                    </label>
                    <input
                      id="cat-time"
                      type="text"
                      value={serviceTime}
                      onChange={(e) => setServiceTime(e.target.value)}
                      placeholder="12:30 PM"
                      className="w-full px-3 py-2 min-h-[44px] rounded-[10px] bg-[#FFFDF9] border border-[rgba(29,25,23,0.16)] text-sm focus:outline-none focus:border-[#A61C24]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 min-w-0">
                  {[
                    { id: 'delivery', label: 'Orda Delivery (Osogbo)' },
                    { id: 'pickup', label: 'Kitchen Pickup' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFulfillmentMode(opt.id as 'delivery' | 'pickup')}
                      className={`py-2 px-2.5 min-h-[44px] rounded-[10px] border text-xs font-medium transition-colors cursor-pointer ${
                        fulfillmentMode === opt.id
                          ? 'bg-[#2F5D46] border-[#2F5D46] text-white'
                          : 'bg-[#FAF5EC] border-[rgba(29,25,23,0.16)] text-[#59504A] hover:text-[#1D1917]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {fulfillmentMode === 'delivery' && (
                  <input
                    type="text"
                    required
                    value={venueAddress}
                    onChange={(e) => setVenueAddress(e.target.value)}
                    placeholder="Osogbo venue / office address & landmark"
                    aria-label="Venue Address"
                    className="w-full px-3 py-2 min-h-[44px] rounded-[10px] bg-[#FFFDF9] border border-[rgba(29,25,23,0.16)] text-sm focus:outline-none focus:border-[#A61C24]"
                  />
                )}

                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional rice/swallow split, Black vs White Amala notes, or spice preference"
                  aria-label="Catering notes"
                  className="w-full px-3 py-2 rounded-[10px] bg-[#FFFDF9] border border-[rgba(29,25,23,0.16)] text-xs focus:outline-none focus:border-[#A61C24]"
                />

                {errorMsg && (
                  <p
                    role="alert"
                    className="text-xs text-[#A61C24] bg-[#F9ECED] border border-[#A61C24]/25 rounded-[10px] px-3 py-2"
                  >
                    {errorMsg}
                  </p>
                )}

                <div className="space-y-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="menu-btn w-full py-3 px-4 min-h-[46px] rounded-[10px] bg-[#A61C24] text-white text-sm font-medium hover:bg-[#84141B] cursor-pointer disabled:opacity-60"
                  >
                    {submitting
                      ? 'Submitting Catering Request...'
                      : 'Request Official Catering Quote'}
                  </button>

                  {selectedPackages.length > 0 && (
                    <a
                      href={buildWhatsAppCateringUrl(buildWhatsAppDraft())}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="menu-btn w-full min-h-[44px] py-2.5 px-4 rounded-[10px] border border-[rgba(29,25,23,0.18)] bg-[#FFFDF9] text-xs font-semibold text-[#1D1917] hover:bg-[#F3EAD9] inline-flex items-center justify-center gap-2"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#A61C24] shrink-0" aria-hidden="true" />
                      <span>Or Send Estimate via WhatsApp Now</span>
                    </a>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
