import {
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageSquare,
  Search,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatNaira, RESTAURANT_INFO, TIME_SLOTS } from '../data/embassyData';
import { useScrollReveal } from '../hooks/useScrollReveal';
import type { DiningZone, PaymentPublicConfig, ReservationRecord } from '../types/canteen';

interface ReservationSectionProps {
  preferredZone?: DiningZone;
  onUseReservationInOrder?: (bookingCode: string) => void;
}

const ZONE_OPTIONS: {
  id: DiningZone;
  title: string;
  subtitle: string;
  feeNote: string;
}[] = [
  {
    id: 'main-hall',
    title: 'Main Dining Hall',
    subtitle: 'Bright, clean everyday seating for quick meals',
    feeNote: 'Free reservation',
  },
  {
    id: 'vip-lounge',
    title: 'VIP Lounge',
    subtitle: 'Quiet air-conditioned lounge for business & VIP guests',
    feeNote: `${formatNaira(RESTAURANT_INFO.vipDepositAmount)} dining credit deposit`,
  },
  {
    id: 'family-booth',
    title: 'Family Group Table',
    subtitle: 'Spacious table arrangement for 4–12 diners',
    feeNote: 'Free reservation',
  },
];

export default function ReservationSection({
  preferredZone = 'main-hall',
  onUseReservationInOrder,
}: ReservationSectionProps) {
  const today = new Date().toISOString().split('T')[0];
  const { ref: sectionRef, visible: sectionVisible } = useScrollReveal<HTMLElement>();

  const [mode, setMode] = useState<'book' | 'lookup'>('book');
  const [zone, setZone] = useState<DiningZone>(preferredZone);
  const [date, setDate] = useState(today);
  const [timeSlot, setTimeSlot] = useState('01:30 PM');
  const [partySize, setPartySize] = useState(2);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [occasion, setOccasion] = useState('Regular Dining');
  const [specialRequests, setSpecialRequests] = useState('');
  const [payVipDepositNow, setPayVipDepositNow] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmedReservation, setConfirmedReservation] = useState<ReservationRecord | null>(null);
  const [vipPaystackUrl, setVipPaystackUrl] = useState<string | null>(null);
  const [verifyingVip, setVerifyingVip] = useState(false);
  const [vipPayNotice, setVipPayNotice] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState<string>(RESTAURANT_INFO.phoneDisplay);
  const [paystackConfigured, setPaystackConfigured] = useState(false);

  const [lookupCode, setLookupCode] = useState('EMB-RES-2401');
  const [lookupResult, setLookupResult] = useState<ReservationRecord | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');

  useEffect(() => {
    setZone(preferredZone);
  }, [preferredZone]);

  useEffect(() => {
    let active = true;
    fetch('/api/payments/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaymentPublicConfig | null) => {
        if (active && data) {
          if (data.whatsappPhone) {
            setWhatsappPhone(data.whatsappPhone);
          }
          setPaystackConfigured(Boolean(data.paystackConfigured));
        }
      })
      .catch(() => {
        // Ignore offline fallback
      });
    return () => {
      active = false;
    };
  }, []);

  const buildReservationWhatsAppUrl = (booking: ReservationRecord) => {
    const digits = (whatsappPhone || RESTAURANT_INFO.phoneDisplay).replace(/\D/g, '');
    const normalized = digits.startsWith('0') ? `234${digits.slice(1)}` : digits;
    const text = [
      `Hello Embassy Food Canteen (Osogbo), here is my table reservation (${booking.bookingCode}):`,
      `Guest: ${booking.guestName} (${booking.partySize} guests)`,
      `Date & Time: ${booking.date} at ${booking.timeSlot}`,
      `Zone: ${booking.zone.replace('-', ' ').toUpperCase()}`,
      booking.depositRequired
        ? `VIP Credit: ${booking.paymentStatus === 'paid' ? 'Paid' : 'Pending / On Arrival'}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');
    return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
  };

  const handleBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setVipPayNotice('');
    setVipPaystackUrl(null);
    if (!guestName.trim() || !guestPhone.trim()) {
      setErrorMessage('Please enter your full name and Nigerian phone number.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestName,
          guestPhone,
          guestEmail,
          date,
          timeSlot,
          partySize,
          zone,
          occasion,
          specialRequests,
          payVipDepositNow: zone === 'vip-lounge' && payVipDepositNow,
        }),
      });
      const data = (await response.json()) as {
        reservation?: ReservationRecord;
        error?: string;
        authorizationUrl?: string;
        paystackError?: string;
      };
      if (!response.ok || !data.reservation) {
        throw new Error(data.error || 'Could not confirm reservation.');
      }
      if (
        typeof data.authorizationUrl === 'string' &&
        data.authorizationUrl.startsWith('https://')
      ) {
        setVipPaystackUrl(data.authorizationUrl);
      } else if (data.paystackError) {
        setVipPayNotice(data.paystackError);
      }
      setConfirmedReservation(data.reservation);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to reach reservation desk.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyVipPayment = async (reference?: string) => {
    if (!reference) return;
    setVerifyingVip(true);
    setVipPayNotice('');
    try {
      const res = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference }),
      });
      const data = (await res.json()) as {
        verified?: boolean;
        reservation?: ReservationRecord;
        error?: string;
      };
      if (res.ok && data.verified && data.reservation) {
        setConfirmedReservation(data.reservation);
        setVipPaystackUrl(null);
      } else {
        setVipPayNotice(data.error || 'VIP credit payment not confirmed yet.');
      }
    } catch {
      setVipPayNotice('Unable to verify VIP deposit right now.');
    } finally {
      setVerifyingVip(false);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    setLookupResult(null);
    if (!lookupCode.trim()) return;

    setLookupLoading(true);
    try {
      const res = await fetch(`/api/reservations/${encodeURIComponent(lookupCode.trim())}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Reservation not found.');
      }
      setLookupResult(data.reservation);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Unable to check reservation.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleCancelBooking = async (bookingCode: string) => {
    try {
      const res = await fetch(`/api/reservations/${encodeURIComponent(bookingCode)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'cancelled' }),
      });
      const data = await res.json();
      if (res.ok && data.reservation) {
        if (confirmedReservation?.bookingCode === bookingCode) {
          setConfirmedReservation(data.reservation);
        }
        if (lookupResult?.bookingCode === bookingCode) {
          setLookupResult(data.reservation);
        }
      }
    } catch {
      // ignore transient error
    }
  };

  return (
    <section
      id="reservations"
      ref={sectionRef}
      className="py-12 sm:py-20 border-b border-[rgba(29,25,23,0.12)] bg-[#FAF5EC]"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 min-w-0">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start min-w-0">
          {/* Left Explanation & Mode Switch */}
          <div
            data-visible={sectionVisible}
            className="reveal-block lg:col-span-5 space-y-5 min-w-0"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2F5D46] mb-1.5">
                Table &amp; VIP Lounge Reservations
              </p>
              <h2
                className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-[#1D1917]"
                style={{ textWrap: 'balance' }}
              >
                Skip the lunch rush at Jaleyemi.
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#59504A] leading-[1.55]">
                Peak afternoon hours at Embassy Food Canteen fill quickly. Reserve your seating in
                advance for the Main Hall, a Family Table, or our quiet air-conditioned VIP Lounge.
              </p>
            </div>

            <div className="flex flex-wrap gap-6 border-b border-[rgba(29,25,23,0.12)] max-w-full">
              <button
                type="button"
                onClick={() => setMode('book')}
                className={`py-2 min-h-[44px] text-sm font-medium border-b-2 -mb-px transition-colors duration-150 ease-out cursor-pointer ${
                  mode === 'book'
                    ? 'border-[#A61C24] text-[#1D1917]'
                    : 'border-transparent text-[#59504A] hover:text-[#1D1917]'
                }`}
              >
                New Reservation
              </button>
              <button
                type="button"
                onClick={() => setMode('lookup')}
                className={`py-2 min-h-[44px] text-sm font-medium border-b-2 -mb-px transition-colors duration-150 ease-out cursor-pointer ${
                  mode === 'lookup'
                    ? 'border-[#A61C24] text-[#1D1917]'
                    : 'border-transparent text-[#59504A] hover:text-[#1D1917]'
                }`}
              >
                Check Existing Code
              </button>
            </div>

            <div className="py-4 border-y border-[rgba(29,25,23,0.12)] space-y-3 text-xs sm:text-sm min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#59504A]">Dining Hours</span>
                <span className="font-medium text-[#1D1917] tabular-nums">7:00 AM – 10:00 PM</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#59504A]">VIP Lounge Credit</span>
                <span className="font-medium text-[#1D1917] tabular-nums">
                  {formatNaira(RESTAURANT_INFO.vipDepositAmount)} (100% applied)
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#59504A]">Table Hold Window</span>
                <span className="font-medium text-[#1D1917] tabular-nums">20 minutes</span>
              </div>
            </div>
          </div>

          {/* Right Form or Confirmation Card */}
          <div
            data-visible={sectionVisible}
            style={{ transitionDelay: '60ms' }}
            className="reveal-block lg:col-span-7 min-w-0"
          >
            {mode === 'lookup' ? (
              <div className="border-t border-[rgba(29,25,23,0.22)] pt-6 space-y-5 min-w-0">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#1D1917]">
                    Retrieve or Manage Booking
                  </h3>
                  <p className="text-sm text-[#59504A] mt-1">
                    Enter your reservation reference (e.g.{' '}
                    <span className="font-mono text-[#1D1917]">EMB-RES-2401</span>).
                  </p>
                </div>

                <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-3 min-w-0">
                  <div className="relative flex-1 min-w-0">
                    <Search
                      className="w-4 h-4 text-[#59504A] absolute left-3.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={lookupCode}
                      onChange={(e) => setLookupCode(e.target.value)}
                      placeholder="EMB-RES-XXXXXX"
                      className="w-full pl-10 pr-4 py-2.5 min-h-[44px] rounded-none bg-transparent border-0 border-b border-[rgba(29,25,23,0.32)] font-mono text-sm uppercase focus:outline-none focus:border-[#1D1917]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={lookupLoading}
                    className="menu-btn px-6 py-2.5 min-h-[44px] rounded-[10px] bg-[#A61C24] text-white text-sm font-medium hover:bg-[#84141B] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {lookupLoading ? 'Checking...' : 'Find Booking'}
                  </button>
                </form>

                {lookupError && (
                  <p
                    role="alert"
                    className="text-sm text-[#A61C24] bg-[#F9ECED] border border-[#A61C24]/25 rounded-[10px] px-4 py-3"
                  >
                    {lookupError}
                  </p>
                )}

                {lookupResult && (
                  <div className="py-4 border-y border-[rgba(29,25,23,0.12)] space-y-4 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-xs text-[#59504A]">{lookupResult.bookingCode}</p>
                        <h4 className="font-display text-lg font-semibold text-[#1D1917] break-words">
                          {lookupResult.guestName} · {lookupResult.partySize} Guests
                        </h4>
                      </div>
                      <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-[6px] ${
                          lookupResult.status === 'confirmed'
                            ? 'bg-[#EEF4F0] text-[#2F5D46]'
                            : 'bg-[#F9ECED] text-[#A61C24]'
                        }`}
                      >
                        {lookupResult.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs sm:text-sm">
                      <div>
                        <span className="text-[#59504A] block">Date</span>
                        <span className="font-medium text-[#1D1917] tabular-nums">
                          {lookupResult.date}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#59504A] block">Time</span>
                        <span className="font-medium text-[#1D1917] tabular-nums">
                          {lookupResult.timeSlot}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#59504A] block">Seating Zone</span>
                        <span className="font-medium text-[#1D1917] capitalize">
                          {lookupResult.zone.replace('-', ' ')}
                        </span>
                      </div>
                    </div>

                    {lookupResult.status === 'confirmed' && (
                      <div className="pt-3 border-t border-[rgba(29,25,23,0.1)] flex flex-wrap gap-3">
                        {onUseReservationInOrder && (
                          <button
                            type="button"
                            onClick={() => onUseReservationInOrder(lookupResult.bookingCode)}
                            className="menu-btn px-4 py-2 min-h-[44px] rounded-[10px] bg-[#A61C24] text-white text-xs font-medium hover:bg-[#84141B] cursor-pointer"
                          >
                            Pre-Order Meals for This Table
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCancelBooking(lookupResult.bookingCode)}
                          className="menu-btn px-4 py-2 min-h-[44px] rounded-[10px] border border-[#A61C24]/35 text-[#A61C24] text-xs font-medium hover:bg-[#F9ECED] cursor-pointer"
                        >
                          Cancel Reservation
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : confirmedReservation ? (
              <div className="panel-fade-in border-t-2 border-[#1D1917] pt-6 space-y-5 min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <CheckCircle2 className="w-6 h-6 text-[#2F5D46] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#59504A]">
                        {confirmedReservation.status === 'confirmed'
                          ? 'Reservation Confirmed'
                          : 'Reservation Cancelled'}
                      </p>
                      <h3 className="font-display text-xl sm:text-2xl font-semibold text-[#1D1917] mt-0.5 break-words">
                        We look forward to hosting you, {confirmedReservation.guestName}.
                      </h3>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#1D1917] bg-[#F3EAD9] px-3 py-1.5 rounded-[8px] tabular-nums shrink-0">
                    {confirmedReservation.bookingCode}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-[rgba(29,25,23,0.1)] text-sm">
                  <div>
                    <span className="text-xs text-[#59504A] block">Date</span>
                    <span className="font-semibold text-[#1D1917] tabular-nums">
                      {confirmedReservation.date}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-[#59504A] block">Time</span>
                    <span className="font-semibold text-[#1D1917] tabular-nums">
                      {confirmedReservation.timeSlot}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-[#59504A] block">Party Size</span>
                    <span className="font-semibold text-[#1D1917] tabular-nums">
                      {confirmedReservation.partySize} Guests
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-[#59504A] block">Zone</span>
                    <span className="font-semibold text-[#1D1917] capitalize">
                      {confirmedReservation.zone.replace('-', ' ')}
                    </span>
                  </div>
                </div>

                {confirmedReservation.depositRequired && (
                  <div className="py-3 border-y border-[rgba(29,25,23,0.12)] space-y-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#1D1917]">VIP Lounge Priority Credit</p>
                        <p className="text-xs text-[#59504A]">
                          {confirmedReservation.paymentStatus === 'paid'
                            ? `Paid online (${confirmedReservation.paymentReference}) · Deducted from your dining bill`
                            : vipPaystackUrl
                              ? `Complete your ${formatNaira(confirmedReservation.depositAmount)} credit deposit on Paystack to lock VIP seating`
                              : 'Payable upon arrival at the Jaleyemi reception desk'}
                        </p>
                      </div>
                      <span className="font-semibold text-[#A61C24] tabular-nums">
                        {formatNaira(confirmedReservation.depositAmount)}
                      </span>
                    </div>

                    {confirmedReservation.paymentStatus !== 'paid' && vipPaystackUrl && (
                      <div className="flex flex-wrap gap-2.5 pt-1">
                        <a
                          href={vipPaystackUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="menu-btn px-4 py-2 min-h-[44px] rounded-[10px] bg-[#0E5A36] text-white text-xs font-semibold hover:bg-[#0A4328] inline-flex items-center gap-1.5"
                        >
                          <span>Pay VIP Credit on Paystack</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleVerifyVipPayment(confirmedReservation.paymentReference)}
                          disabled={verifyingVip}
                          className="menu-btn px-4 py-2 min-h-[44px] rounded-[10px] border border-[rgba(29,25,23,0.18)] bg-white text-xs font-semibold text-[#1D1917] hover:bg-[#F3EAD9] cursor-pointer disabled:opacity-60"
                        >
                          {verifyingVip ? 'Verifying...' : 'Verify Payment'}
                        </button>
                      </div>
                    )}
                    {vipPayNotice && (
                      <p className="text-xs text-[#A61C24] font-medium">{vipPayNotice}</p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  {onUseReservationInOrder && confirmedReservation.status === 'confirmed' && (
                    <button
                      type="button"
                      onClick={() => onUseReservationInOrder(confirmedReservation.bookingCode)}
                      className="menu-btn px-5 py-2.5 min-h-[44px] rounded-[10px] bg-[#A61C24] text-white text-sm font-medium hover:bg-[#84141B] cursor-pointer"
                    >
                      Pre-Order Food for This Table
                    </button>
                  )}
                  <a
                    href={buildReservationWhatsAppUrl(confirmedReservation)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="menu-btn px-4 py-2.5 min-h-[44px] rounded-[10px] border border-[#0E5A36]/35 bg-[#FFFDF9] text-sm font-medium text-[#0E5A36] hover:bg-[#0E5A36]/8 inline-flex items-center gap-2"
                  >
                    <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Share Booking on WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmedReservation(null);
                      setVipPaystackUrl(null);
                      setVipPayNotice('');
                    }}
                    className="menu-btn px-5 py-2.5 min-h-[44px] rounded-[10px] border border-[rgba(29,25,23,0.16)] text-sm font-medium text-[#1D1917] hover:bg-[#F3EAD9] cursor-pointer"
                  >
                    Book Another Table
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleBookSubmit}
                className="border-t border-[rgba(29,25,23,0.22)] pt-6 space-y-5 min-w-0"
              >
                {/* Seating Zone Selector */}
                <div>
                  <label className="block text-sm font-semibold text-[#1D1917] mb-2.5">
                    1. Choose Seating Zone
                  </label>
                  <div
                    className="border-t border-[rgba(29,25,23,0.22)] min-w-0"
                    role="radiogroup"
                    aria-label="Seating zone"
                  >
                    {ZONE_OPTIONS.map((opt) => {
                      const active = zone === opt.id;
                      const zoneActiveBg =
                        opt.id === 'vip-lounge'
                          ? 'bg-[#F9ECED]/70'
                          : opt.id === 'family-booth'
                            ? 'bg-[#EEF4F0]/80'
                            : 'bg-[#F3EAD9]/75';
                      const zoneFeeColor =
                        opt.id === 'vip-lounge'
                          ? 'text-[#A61C24]'
                          : opt.id === 'family-booth'
                            ? 'text-[#2F5D46]'
                            : 'text-[#B8450D]';
                      const radioBorder =
                        opt.id === 'vip-lounge'
                          ? 'border-[#A61C24]'
                          : opt.id === 'family-booth'
                            ? 'border-[#2F5D46]'
                            : 'border-[#B8450D]';
                      const radioFill =
                        opt.id === 'vip-lounge'
                          ? 'bg-[#A61C24]'
                          : opt.id === 'family-booth'
                            ? 'bg-[#2F5D46]'
                            : 'bg-[#B8450D]';
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setZone(opt.id)}
                          role="radio"
                          aria-checked={active}
                          className={`w-full py-3.5 px-2 -mx-2 border-b border-[rgba(29,25,23,0.12)] text-left transition-colors duration-150 ease-out cursor-pointer min-w-0 flex items-start gap-3 ${
                            active ? zoneActiveBg : 'hover:bg-[#F3EAD9]/40'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`mt-1 w-4 h-4 rounded-full border shrink-0 flex items-center justify-center ${
                              active ? radioBorder : 'border-[rgba(29,25,23,0.4)]'
                            }`}
                          >
                            {active && <span className={`w-2 h-2 rounded-full ${radioFill}`} />}
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="block text-sm font-semibold text-[#1D1917]">
                              {opt.title}
                            </span>
                            <span className="block text-xs text-[#59504A] mt-0.5 leading-snug">
                              {opt.subtitle}
                            </span>
                          </span>
                          <span className={`text-xs font-semibold tabular-nums shrink-0 text-right ${zoneFeeColor}`}>
                            {opt.feeNote}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Date, Guests, Occasion */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 min-w-0">
                  <div className="min-w-0">
                    <label htmlFor="res-date" className="block text-xs font-semibold text-[#1D1917] mb-1.5">
                      <Calendar className="w-3.5 h-3.5 inline mr-1.5 text-[#59504A]" aria-hidden="true" />
                      Date
                    </label>
                    <input
                      id="res-date"
                      type="date"
                      min={today}
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      required
                      className="w-full px-0 py-2.5 min-h-[44px] rounded-none bg-transparent border-0 border-b border-[rgba(29,25,23,0.32)] text-sm tabular-nums focus:outline-none focus:border-[#1D1917]"
                    />
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="res-guests" className="block text-xs font-semibold text-[#1D1917] mb-1.5">
                      <Users className="w-3.5 h-3.5 inline mr-1.5 text-[#59504A]" aria-hidden="true" />
                      Party Size
                    </label>
                    <select
                      id="res-guests"
                      value={partySize}
                      onChange={(e) => setPartySize(Number(e.target.value))}
                      className="w-full px-0 py-2.5 min-h-[44px] rounded-none bg-transparent border-0 border-b border-[rgba(29,25,23,0.32)] text-sm tabular-nums focus:outline-none focus:border-[#1D1917]"
                    >
                      {[1, 2, 3, 4, 5, 6, 8, 10, 12, 16].map((num) => (
                        <option key={num} value={num}>
                          {num} {num === 1 ? 'Guest' : 'Guests'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="res-occasion" className="block text-xs font-semibold text-[#1D1917] mb-1.5">
                      Occasion
                    </label>
                    <select
                      id="res-occasion"
                      value={occasion}
                      onChange={(e) => setOccasion(e.target.value)}
                      className="w-full px-0 py-2.5 min-h-[44px] rounded-none bg-transparent border-0 border-b border-[rgba(29,25,23,0.32)] text-sm focus:outline-none focus:border-[#1D1917]"
                    >
                      <option value="Regular Dining">Regular Dining</option>
                      <option value="Business Lunch">Business Lunch</option>
                      <option value="Family Hangout">Family Hangout</option>
                      <option value="Birthday / Celebration">Birthday / Celebration</option>
                    </select>
                  </div>
                </div>

                {/* Time Slots */}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#1D1917] mb-2">
                    <Clock className="w-3.5 h-3.5 inline mr-1.5 text-[#59504A]" aria-hidden="true" />
                    Select Arrival Time
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-px bg-[rgba(29,25,23,0.14)] border border-[rgba(29,25,23,0.14)] min-w-0">
                    {TIME_SLOTS.map((slot) => {
                      const active = timeSlot === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setTimeSlot(slot)}
                          className={`py-2 px-1.5 min-h-[44px] text-xs tabular-nums transition-colors duration-150 ease-out cursor-pointer ${
                            active
                              ? 'bg-[#A61C24] text-white font-semibold'
                              : 'bg-[#FFFDF9] text-[#1D1917] hover:bg-[#F3EAD9]'
                          }`}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Guest Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 min-w-0">
                  <div className="min-w-0">
                    <label htmlFor="res-name" className="block text-xs font-semibold text-[#1D1917] mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="res-name"
                      type="text"
                      required
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="e.g. Olawale Adesina"
                      className="w-full px-0 py-2.5 min-h-[44px] rounded-none bg-transparent border-0 border-b border-[rgba(29,25,23,0.32)] text-sm focus:outline-none focus:border-[#1D1917]"
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="res-phone" className="block text-xs font-semibold text-[#1D1917] mb-1.5">
                      Phone Number (Nigeria)
                    </label>
                    <input
                      id="res-phone"
                      type="tel"
                      required
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="+234 813 000 0000"
                      className="w-full px-0 py-2.5 min-h-[44px] rounded-none bg-transparent border-0 border-b border-[rgba(29,25,23,0.32)] text-sm tabular-nums focus:outline-none focus:border-[#1D1917]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 min-w-0">
                  <div className="min-w-0">
                    <label htmlFor="res-email" className="block text-xs font-semibold text-[#1D1917] mb-1.5">
                      Email Address (Optional)
                    </label>
                    <input
                      id="res-email"
                      type="email"
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="you@example.ng"
                      className="w-full px-0 py-2.5 min-h-[44px] rounded-none bg-transparent border-0 border-b border-[rgba(29,25,23,0.32)] text-sm focus:outline-none focus:border-[#1D1917]"
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="res-requests" className="block text-xs font-semibold text-[#1D1917] mb-1.5">
                      Seating or Meal Notes (Optional)
                    </label>
                    <input
                      id="res-requests"
                      type="text"
                      value={specialRequests}
                      onChange={(e) => setSpecialRequests(e.target.value)}
                      placeholder="e.g. Reserve Amala & Bokoto"
                      className="w-full px-0 py-2.5 min-h-[44px] rounded-none bg-transparent border-0 border-b border-[rgba(29,25,23,0.32)] text-sm focus:outline-none focus:border-[#1D1917]"
                    />
                  </div>
                </div>

                {zone === 'vip-lounge' && (
                  paystackConfigured ? (
                    <label className="flex items-start gap-3 py-3 border-y border-[rgba(29,25,23,0.22)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={payVipDepositNow}
                        onChange={(e) => setPayVipDepositNow(e.target.checked)}
                        className="mt-1 accent-[#A61C24] w-4 h-4 shrink-0"
                      />
                      <span className="text-xs sm:text-sm text-[#1D1917]">
                        Lock my VIP Lounge table immediately with{' '}
                        <strong className="tabular-nums">
                          {formatNaira(RESTAURANT_INFO.vipDepositAmount)}
                        </strong>{' '}
                        priority dining credit via Paystack (100% redeemable against your meal bill).
                      </span>
                    </label>
                  ) : (
                    <p className="text-xs sm:text-sm text-[#59504A] py-3 border-y border-[rgba(29,25,23,0.22)]">
                      VIP Lounge requires a{' '}
                      <strong className="text-[#1D1917] tabular-nums">
                        {formatNaira(RESTAURANT_INFO.vipDepositAmount)}
                      </strong>{' '}
                      dining credit (100% redeemable against your meal bill), payable on arrival at Jaleyemi Lounge.
                    </p>
                  )
                )}

                {errorMessage && (
                  <p
                    role="alert"
                    className="text-sm text-[#A61C24] bg-[#F9ECED] border border-[#A61C24]/25 rounded-[10px] px-4 py-3"
                  >
                    {errorMessage}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="menu-btn w-full py-3 px-6 min-h-[46px] rounded-[10px] bg-[#A61C24] text-white text-sm font-medium hover:bg-[#84141B] cursor-pointer disabled:opacity-60"
                >
                  {submitting
                    ? 'Confirming Reservation...'
                    : zone === 'vip-lounge' && payVipDepositNow && paystackConfigured
                      ? `Confirm VIP Table & Pay ${formatNaira(RESTAURANT_INFO.vipDepositAmount)} Credit`
                      : 'Confirm Table Reservation'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
