import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  Sparkles,
  User,
  XCircle,
} from 'lucide-react';
import { PageMeta } from '../components/PageMeta';
import { useSalon } from '../context/SalonContext';
import {
  computeBookingTrackerId,
  normalizeReferenceCode,
  subscribeToBookingTrackerById,
} from '../lib/salonService';
import {
  computeEndTime,
  formatDurationLabel,
  formatReadableDate,
  formatTimestampNairobi,
} from '../lib/timeUtils';
import { buildWhatsAppClickToChatUrl } from '../lib/whatsappService';
import { BookingStatus, BookingTrackerRecord } from '../types/salon';

interface StatusPresentation {
  label: string;
  headline: string;
  message: string;
  containerClass: string;
  badgeClass: string;
  icon: React.ReactNode;
}

function getStatusPresentation(status: BookingStatus): StatusPresentation {
  if (status === 'Confirmed') {
    return {
      label: 'Confirmed',
      headline: 'Appointment Confirmed',
      message: 'Your appointment has been confirmed. We look forward to seeing you!',
      containerClass: 'bg-emerald-50 border-emerald-600 text-emerald-950',
      badgeClass: 'bg-emerald-700 text-white',
      icon: <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0" aria-hidden="true" />,
    };
  }
  if (status === 'Cancelled' || status === 'Rejected') {
    return {
      label: status,
      headline: status === 'Cancelled' ? 'Appointment Cancelled' : 'Appointment Unavailable',
      message:
        'Your appointment has been cancelled. Please contact SheeGlam if you need assistance.',
      containerClass: 'bg-neutral-100 border-neutral-500 text-[#080808]',
      badgeClass: 'bg-[#080808] text-white',
      icon: <XCircle className="w-6 h-6 text-[#B80D4F] shrink-0" aria-hidden="true" />,
    };
  }
  if (status === 'Completed') {
    return {
      label: 'Completed',
      headline: 'Appointment Completed',
      message: 'Thank you for visiting SheeGlam Hair & Beauty Parlour. We style while you smile!',
      containerClass: 'bg-sky-50 border-sky-700 text-sky-950',
      badgeClass: 'bg-sky-800 text-white',
      icon: <Sparkles className="w-6 h-6 text-sky-700 shrink-0" aria-hidden="true" />,
    };
  }
  return {
    label: 'Pending',
    headline: 'Awaiting Confirmation',
    message: 'Your appointment request is awaiting confirmation.',
    containerClass: 'bg-[#FFF3F7] border-[#FF2D7A] text-[#080808]',
    badgeClass: 'bg-[#FF2D7A] text-white',
    icon: <Clock className="w-6 h-6 text-[#FF2D7A] shrink-0" aria-hidden="true" />,
  };
}

export function TrackBookingPage() {
  const { settings } = useSalon();
  const [searchParams] = useSearchParams();

  const [referenceInput, setReferenceInput] = useState(
    () => normalizeReferenceCode(searchParams.get('ref') || '')
  );
  const [phoneInput, setPhoneInput] = useState('');

  const [activeTrackerId, setActiveTrackerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [tracker, setTracker] = useState<BookingTrackerRecord | null>(null);
  const [liveUpdateBanner, setLiveUpdateBanner] = useState<string | null>(null);

  const previousStatusRef = useRef<BookingStatus | null>(null);

  useEffect(() => {
    const paramRef = normalizeReferenceCode(searchParams.get('ref') || '');
    if (paramRef && !referenceInput) {
      setReferenceInput(paramRef);
    }
  }, [searchParams, referenceInput]);

  useEffect(() => {
    if (!activeTrackerId) return;

    setLoading(true);
    setFormError(null);
    previousStatusRef.current = null;
    setLiveUpdateBanner(null);

    const unsubscribe = subscribeToBookingTrackerById(
      activeTrackerId,
      (record) => {
        setLoading(false);
        setHasSearched(true);

        if (
          record &&
          previousStatusRef.current !== null &&
          previousStatusRef.current !== record.status
        ) {
          setLiveUpdateBanner(`Live status update: Your booking is now ${record.status}.`);
        }

        previousStatusRef.current = record ? record.status : null;
        setTracker(record);
      },
      (err) => {
        setLoading(false);
        setHasSearched(true);
        setTracker(null);
        setFormError(err.message || 'Unable to check appointment status right now.');
      }
    );

    return () => {
      unsubscribe();
    };
  }, [activeTrackerId]);

  const handleLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setLiveUpdateBanner(null);

    try {
      const nextId = await computeBookingTrackerId(referenceInput, phoneInput);
      if (nextId === activeTrackerId) {
        return;
      }
      setTracker(null);
      setHasSearched(false);
      setActiveTrackerId(nextId);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Please enter a valid booking reference and phone number.'
      );
    }
  };

  const handleReset = () => {
    setActiveTrackerId(null);
    setTracker(null);
    setHasSearched(false);
    setFormError(null);
    setLiveUpdateBanner(null);
    previousStatusRef.current = null;
  };

  const waNumber = settings.whatsappNumber || '254712020151';
  const inquiryMessage = tracker
    ? `Hello SheeGlam, I am checking on my booking ${tracker.referenceCode} for ${tracker.serviceName} on ${tracker.appointmentDate} at ${tracker.appointmentTime}.`
    : referenceInput
    ? `Hello SheeGlam, I need help checking my booking reference ${normalizeReferenceCode(
        referenceInput
      )}.`
    : 'Hello SheeGlam, I would like assistance with my appointment booking.';
  const waHelpHref = buildWhatsAppClickToChatUrl(waNumber, inquiryMessage);

  const statusUi = tracker ? getStatusPresentation(tracker.status) : null;
  const displayStylist =
    tracker?.assignedStaffName &&
    !tracker.assignedStaffName.startsWith('Any Available') &&
    !tracker.assignedStaffName.startsWith('No Preference')
      ? tracker.assignedStaffName
      : tracker?.preferredStaffName || '';

  return (
    <div className="bg-white min-h-screen">
      <PageMeta
        title="Track My Booking | SheeGlam Hair & Beauty Parlour"
        description="Check your SheeGlam appointment confirmation status in real time using your booking reference and phone number."
      />

      {/* Editorial Header */}
      <section className="bg-[#080808] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold mb-3">
            Live Appointment Status · Roysambu, Nairobi
          </p>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-white tracking-tight mb-3 [text-wrap:balance]">
            Track My Booking
          </h1>
          <p className="text-base sm:text-lg text-neutral-300 max-w-2xl leading-relaxed">
            Enter your booking reference number and the phone number you booked with to check your
            appointment status in real time.
          </p>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Lookup Form */}
          <div className="lg:col-span-5 bg-[#FFF3F7] border border-black/12 p-6 sm:p-8">
            <p className="text-xs uppercase tracking-[0.2em] text-[#FF2D7A] font-semibold mb-1">
              Verify Your Details
            </p>
            <h2 className="font-display text-3xl font-semibold text-[#080808] mb-2">
              Find Your Appointment
            </h2>
            <p className="text-xs sm:text-sm text-neutral-600 mb-6 leading-relaxed">
              Both your booking reference and phone number are required to protect your privacy.
            </p>

            <form onSubmit={handleLookupSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="track-ref"
                  className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2"
                >
                  Booking Reference Number <span className="text-[#FF2D7A]">*</span>
                </label>
                <input
                  id="track-ref"
                  type="text"
                  required
                  value={referenceInput}
                  onChange={(e) => setReferenceInput(e.target.value.toUpperCase())}
                  placeholder="e.g., SG-A7K9M2"
                  className="w-full h-12 px-4 bg-white border border-black/20 text-[#080808] font-mono text-sm uppercase tracking-wider focus:outline-none focus:border-[#FF2D7A]"
                />
              </div>

              <div>
                <label
                  htmlFor="track-phone"
                  className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2"
                >
                  Phone Number Used When Booking <span className="text-[#FF2D7A]">*</span>
                </label>
                <input
                  id="track-phone"
                  type="tel"
                  required
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="e.g., 0712 345 678"
                  className="w-full h-12 px-4 bg-white border border-black/20 text-[#080808] font-mono text-sm focus:outline-none focus:border-[#FF2D7A]"
                />
              </div>

              {formError && (
                <div
                  role="alert"
                  className="p-3.5 bg-white border border-[#FF2D7A] text-xs text-[#B80D4F] flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="pt-1 flex flex-col sm:flex-row gap-2.5">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#FF2D7A] hover:bg-[#080808] disabled:opacity-60 text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Search className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{loading ? 'Checking Status...' : 'Check Status'}</span>
                </button>

                {activeTrackerId && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="min-h-[48px] inline-flex items-center justify-center px-4 py-3 border border-black/15 bg-white hover:border-[#080808] text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] transition-colors"
                  >
                    Clear
                  </button>
                )}
              </div>
            </form>

            <div className="mt-6 pt-5 border-t border-black/10 text-xs text-neutral-600 space-y-1.5">
              <p className="font-semibold text-[#080808]">Real-Time Updates Enabled</p>
              <p className="leading-relaxed">
                Keep this page open after checking — your appointment status updates automatically as
                soon as our front desk confirms or updates your booking.
              </p>
            </div>
          </div>

          {/* Result / Status Display */}
          <div className="lg:col-span-7 space-y-6">
            {!activeTrackerId && !loading && (
              <div className="bg-white border border-black/12 p-8 sm:p-10">
                <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF37] font-semibold mb-2">
                  How It Works
                </p>
                <h3 className="font-display text-3xl font-semibold text-[#080808] mb-4">
                  Instant Booking Verification
                </h3>
                <ol className="space-y-4 text-sm text-neutral-700">
                  <li className="flex items-start gap-3">
                    <span className="font-mono text-xs font-bold px-2 py-1 bg-[#FFF3F7] border border-black/10 text-[#FF2D7A] shrink-0">
                      01
                    </span>
                    <span>
                      Enter the <strong className="text-[#080808]">SG-XXXXXX</strong> reference
                      number shown when you submitted your appointment.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="font-mono text-xs font-bold px-2 py-1 bg-[#FFF3F7] border border-black/10 text-[#FF2D7A] shrink-0">
                      02
                    </span>
                    <span>
                      Enter the exact phone number you used during booking (formats like{' '}
                      <span className="font-mono">0712 345 678</span> or{' '}
                      <span className="font-mono">+254712345678</span> both work).
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="font-mono text-xs font-bold px-2 py-1 bg-[#FFF3F7] border border-black/10 text-[#FF2D7A] shrink-0">
                      03
                    </span>
                    <span>
                      View your live status (<strong className="text-[#080808]">Pending</strong>,{' '}
                      <strong className="text-[#080808]">Confirmed</strong>, or{' '}
                      <strong className="text-[#080808]">Cancelled</strong>) with automatic
                      real-time updates.
                    </span>
                  </li>
                </ol>
              </div>
            )}

            {loading && !tracker && (
              <div className="bg-white border border-black/12 p-12 text-center">
                <Loader2
                  className="w-7 h-7 text-[#FF2D7A] animate-spin mx-auto mb-3"
                  aria-hidden="true"
                />
                <p className="text-sm text-neutral-600">
                  Retrieving your appointment details...
                </p>
              </div>
            )}

            {!loading && hasSearched && !tracker && !formError && (
              <div
                role="status"
                className="bg-[#FFF3F7] border border-[#FF2D7A] p-7 sm:p-9 space-y-4"
              >
                <div className="flex items-start gap-3">
                  <AlertCircle
                    className="w-6 h-6 text-[#FF2D7A] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#080808] mb-1">
                      Appointment Not Found
                    </h3>
                    <p className="text-sm text-neutral-700 leading-relaxed">
                      We could not find an appointment matching that booking reference and phone
                      number combination. Please check both entries carefully and try again.
                    </p>
                  </div>
                </div>
                <div className="pt-2 flex flex-wrap gap-3">
                  <a
                    href={waHelpHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-3 bg-[#080808] hover:bg-[#FF2D7A] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Message Front Desk</span>
                  </a>
                  <Link
                    to="/book"
                    className="inline-flex items-center gap-2 px-5 py-3 border border-black/15 bg-white hover:border-[#080808] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                  >
                    Book New Appointment
                  </Link>
                </div>
              </div>
            )}

            {tracker && statusUi && (
              <div className="bg-white border border-black/12">
                {liveUpdateBanner && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="bg-[#080808] text-white px-6 py-3.5 flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.14em]"
                  >
                    <RefreshCw className="w-4 h-4 text-[#D4AF37] shrink-0" aria-hidden="true" />
                    <span>{liveUpdateBanner}</span>
                  </div>
                )}

                {/* Status Banner */}
                <div className={`p-6 sm:p-8 border-b-2 ${statusUi.containerClass}`}>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      {statusUi.icon}
                      <div>
                        <p className="text-xs uppercase tracking-[0.18em] font-semibold text-neutral-600 mb-1">
                          Booking Reference ·{' '}
                          <span className="font-mono text-[#080808]">{tracker.referenceCode}</span>
                        </p>
                        <h3 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808]">
                          {statusUi.headline}
                        </h3>
                      </div>
                    </div>
                    <span
                      className={`px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] ${statusUi.badgeClass}`}
                    >
                      {statusUi.label}
                    </span>
                  </div>
                  <p className="mt-4 text-sm sm:text-base font-medium leading-relaxed">
                    {statusUi.message}
                  </p>
                </div>

                {/* Appointment Details */}
                <div className="p-6 sm:p-8">
                  <dl className="divide-y divide-black/10 text-sm">
                    <div className="py-3.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                      <dt className="text-neutral-500">Booking Reference</dt>
                      <dd className="font-mono font-semibold text-[#080808]">
                        {tracker.referenceCode}
                      </dd>
                    </div>
                    <div className="py-3.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                      <dt className="text-neutral-500">Customer Name</dt>
                      <dd className="font-semibold text-[#080808] flex items-center gap-1.5 sm:justify-end">
                        <User className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
                        <span>{tracker.customerName}</span>
                      </dd>
                    </div>
                    <div className="py-3.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                      <dt className="text-neutral-500">Service Booked</dt>
                      <dd className="text-[#080808] sm:text-right">
                        <span className="font-semibold">{tracker.serviceName}</span>
                        {tracker.treatmentSummary &&
                          tracker.treatmentSummary !== tracker.serviceName && (
                            <span className="block text-xs text-neutral-600 mt-0.5">
                              {tracker.treatmentSummary}
                            </span>
                          )}
                      </dd>
                    </div>
                    <div className="py-3.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                      <dt className="text-neutral-500">Appointment Date &amp; Time</dt>
                      <dd className="font-mono tabular-nums text-[#080808] sm:text-right flex items-center gap-1.5 sm:justify-end">
                        <CalendarIcon
                          className="w-3.5 h-3.5 text-[#FF2D7A] shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {formatReadableDate(tracker.appointmentDate)} · {tracker.appointmentTime}{' '}
                          –{' '}
                          {tracker.endTime ||
                            computeEndTime(
                              tracker.appointmentTime,
                              tracker.durationMinutes || 60
                            )}{' '}
                          EAT
                          {tracker.durationMinutes
                            ? ` (${formatDurationLabel(tracker.durationMinutes)})`
                            : ''}
                        </span>
                      </dd>
                    </div>
                    {displayStylist && (
                      <div className="py-3.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                        <dt className="text-neutral-500">
                          {tracker.assignedStaffName ? 'Assigned Stylist' : 'Preferred Stylist'}
                        </dt>
                        <dd className="text-[#080808] font-medium sm:text-right">
                          {displayStylist}
                        </dd>
                      </div>
                    )}
                    <div className="py-3.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                      <dt className="text-neutral-500">Current Booking Status</dt>
                      <dd className="font-mono font-semibold text-[#080808] sm:text-right">
                        {tracker.status}
                      </dd>
                    </div>
                    {Boolean(tracker.confirmedAt) && tracker.status === 'Confirmed' && (
                      <div className="py-3.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                        <dt className="text-neutral-500">Confirmed On</dt>
                        <dd className="font-mono text-xs text-emerald-700 font-semibold sm:text-right">
                          {formatTimestampNairobi(tracker.confirmedAt)}
                        </dd>
                      </div>
                    )}
                    {Boolean(tracker.cancelledAt) && tracker.status === 'Cancelled' && (
                      <div className="py-3.5 flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4">
                        <dt className="text-neutral-500">Cancelled On</dt>
                        <dd className="font-mono text-xs text-neutral-700 font-semibold sm:text-right">
                          {formatTimestampNairobi(tracker.cancelledAt)}
                        </dd>
                      </div>
                    )}
                  </dl>

                  {/* Salon Contact Information */}
                  <div className="mt-6 bg-[#FFF3F7] border border-black/10 p-5 space-y-3">
                    <p className="text-xs uppercase tracking-[0.16em] text-[#D4AF37] font-semibold">
                      SheeGlam Salon Contact Information
                    </p>
                    <p className="text-sm text-[#080808] flex items-start gap-2.5">
                      <MapPin
                        className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{settings.address}</span>
                    </p>
                    <p className="text-sm text-[#080808] flex items-center gap-2.5">
                      <Phone className="w-4 h-4 text-[#FF2D7A] shrink-0" aria-hidden="true" />
                      <a
                        href={`tel:+${waNumber}`}
                        className="font-mono font-semibold hover:text-[#FF2D7A] transition-colors"
                      >
                        {settings.phoneDisplay || '0712 020 151'}
                      </a>
                    </p>

                    <div className="pt-2 flex flex-wrap gap-3">
                      <a
                        href={waHelpHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" aria-hidden="true" />
                        <span>Contact SheeGlam on WhatsApp</span>
                      </a>
                      <Link
                        to="/book"
                        className="inline-flex items-center justify-center px-5 py-3 border border-black/15 bg-white hover:border-[#080808] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                      >
                        Book Another Visit
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
