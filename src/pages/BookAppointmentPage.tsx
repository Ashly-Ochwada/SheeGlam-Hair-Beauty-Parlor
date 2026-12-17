import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Link2,
  Loader2,
  MessageCircle,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { PageMeta } from '../components/PageMeta';
import { SafeImage } from '../components/SafeImage';
import { useSalon } from '../context/SalonContext';
import {
  CreateBookingResult,
  fetchBookedSlotsForDate,
  submitBookingRequest,
  validateExternalImageUrl,
} from '../lib/salonService';
import {
  addDaysIso,
  computeEndTime,
  formatDurationLabel,
  formatReadableDate,
  getNairobiNow,
  getSlotBucketTimes,
  getWeekdayKey,
  resolveBookingDurationMinutes,
  timeToMinutes,
} from '../lib/timeUtils';
import {
  AvailabilitySlot,
  DREADLOCK_NEEDS,
  FACIAL_TREATMENTS,
  NAIL_DESIGN_STYLES,
  NAIL_SERVICE_OPTIONS,
  ServiceBookingDetails,
  VALIDATION_BOUNDS,
} from '../types/salon';

const STEP_LABELS = [
  { num: 1, title: 'Service' },
  { num: 2, title: 'Treatment' },
  { num: 3, title: 'Date & Time' },
  { num: 4, title: 'Stylist' },
  { num: 5, title: 'Your Details' },
  { num: 6, title: 'Review' },
  { num: 7, title: 'Confirm' },
];

const CALENDAR_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function generateTimeSlots(
  open: string,
  close: string,
  intervalMinutes: number,
  durationMinutes: number
): string[] {
  const startTotal = timeToMinutes(open);
  const endTotal = timeToMinutes(close);
  if (endTotal <= startTotal) return [];
  const step = intervalMinutes >= 15 ? intervalMinutes : 30;
  const minRequiredEnd = Math.min(endTotal - startTotal, Math.max(30, durationMinutes));
  const slots: string[] = [];
  for (let mins = startTotal; mins + minRequiredEnd <= endTotal; mins += step) {
    const h = String(Math.floor(mins / 60)).padStart(2, '0');
    const m = String(mins % 60).padStart(2, '0');
    slots.push(`${h}:${m}`);
  }
  return slots;
}

export function BookAppointmentPage() {
  const { services, staff, settings } = useSalon();
  const [searchParams] = useSearchParams();

  const activeServices = useMemo(() => services.filter((s) => s.isActive), [services]);
  const activeStaff = useMemo(() => staff.filter((m) => m.isActive), [staff]);

  const initialServiceParam = searchParams.get('service');
  const initialStaffParam = searchParams.get('staff');

  const [step, setStep] = useState<number>(
    initialServiceParam && activeServices.some((s) => s.id === initialServiceParam) ? 2 : 1
  );
  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    initialServiceParam && activeServices.some((s) => s.id === initialServiceParam)
      ? initialServiceParam
      : 'hair'
  );
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  // Step 2: Dynamic service-specific state
  const [hairstyleDescription, setHairstyleDescription] = useState('');
  const [hairLength, setHairLength] = useState('');
  const [hairCondition, setHairCondition] = useState('');
  const [bringingOwnExtensions, setBringingOwnExtensions] = useState(
    'Yes, I will bring my own extensions/products'
  );

  const [nailServiceType, setNailServiceType] = useState<string>('Gel');
  const [nailOtherDescription, setNailOtherDescription] = useState('');
  const [nailDesignStyle, setNailDesignStyle] = useState<string>('Simple design');

  const [lashSetId, setLashSetId] = useState<string>('lash-classic');
  const [lashColoredAddon, setLashColoredAddon] = useState<boolean>(false);
  const [lashVisitType, setLashVisitType] = useState<'New installation' | 'Refill'>(
    'New installation'
  );

  const [makeupOptionId, setMakeupOptionId] = useState<string>('makeup-soft');
  const [makeupLookDescription, setMakeupLookDescription] = useState('');

  const [waxingAreas, setWaxingAreas] = useState<string[]>([]);
  const [waxingNotes, setWaxingNotes] = useState('');

  const [massageTreatmentId, setMassageTreatmentId] = useState<string>('msg-indian-30');

  const [dreadlockNeed, setDreadlockNeed] = useState<string>('Wash & Retwisting');
  const [dreadlockDescription, setDreadlockDescription] = useState('');

  const [facialTreatment, setFacialTreatment] = useState<string>(FACIAL_TREATMENTS[0]);
  const [facialPreferences, setFacialPreferences] = useState('');

  const [referenceImageUrl, setReferenceImageUrl] = useState<string>('');

  // Step 3: Custom Interactive Calendar + Time Slots (Africa/Nairobi)
  const nairobiNow = getNairobiNow();
  const todayIso = nairobiNow.dateIso;
  const [calendarCursor, setCalendarCursor] = useState<{ year: number; month: number }>(() => {
    const [y, m] = todayIso.split('-').map(Number);
    return { year: y, month: m - 1 };
  });
  const [appointmentDate, setAppointmentDate] = useState<string>(todayIso);
  const [appointmentTime, setAppointmentTime] = useState<string>('');
  const [bookedSlots, setBookedSlots] = useState<AvailabilitySlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  // Step 4: Stylist Preference (Optional)
  const [preferredStaffId, setPreferredStaffId] = useState<string>(
    initialStaffParam && activeStaff.some((m) => m.id === initialStaffParam)
      ? initialStaffParam
      : 'any'
  );

  // Step 5: Customer Details
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [notes, setNotes] = useState('');

  // Submission & validation
  const [stepError, setStepError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedResult, setConfirmedResult] = useState<CreateBookingResult | null>(null);
  const [copiedWaMessage, setCopiedWaMessage] = useState(false);

  const selectedService = useMemo(
    () => activeServices.find((s) => s.id === selectedServiceId) || activeServices[0],
    [activeServices, selectedServiceId]
  );

  useEffect(() => {
    if (initialServiceParam && activeServices.some((s) => s.id === initialServiceParam)) {
      setSelectedServiceId(initialServiceParam);
    }
    if (initialStaffParam && activeStaff.some((m) => m.id === initialStaffParam)) {
      setPreferredStaffId(initialStaffParam);
    }
  }, [initialServiceParam, initialStaffParam, activeServices, activeStaff]);

  // Fetch booked slots whenever appointmentDate changes
  useEffect(() => {
    let active = true;
    async function load() {
      setLoadingSlots(true);
      try {
        const slots = await fetchBookedSlotsForDate(appointmentDate);
        if (active) setBookedSlots(slots);
      } catch {
        if (active) setBookedSlots([]);
      } finally {
        if (active) setLoadingSlots(false);
      }
    }
    if (appointmentDate) void load();
    return () => {
      active = false;
    };
  }, [appointmentDate]);

  const qualifiedStaff = useMemo(() => {
    const matching = activeStaff.filter((m) => m.specialties.includes(selectedServiceId));
    return matching.length > 0 ? matching : activeStaff;
  }, [activeStaff, selectedServiceId]);

  const selectedDurationMinutes = useMemo(() => {
    let treatmentKey: string | undefined;
    if (selectedServiceId === 'nails') treatmentKey = nailServiceType;
    else if (selectedServiceId === 'lashes') treatmentKey = lashSetId;
    else if (selectedServiceId === 'makeup') treatmentKey = makeupOptionId;
    else if (selectedServiceId === 'massage') treatmentKey = massageTreatmentId;
    else if (selectedServiceId === 'dreadlocks') treatmentKey = dreadlockNeed;
    else if (selectedServiceId === 'facials') treatmentKey = facialTreatment;
    return resolveBookingDurationMinutes(selectedService, treatmentKey, settings);
  }, [
    selectedService,
    selectedServiceId,
    nailServiceType,
    lashSetId,
    makeupOptionId,
    massageTreatmentId,
    dreadlockNeed,
    facialTreatment,
    settings,
  ]);

  const isDateDisabled = (iso: string): { disabled: boolean; reason?: string } => {
    if (iso < todayIso) return { disabled: true, reason: 'Past date' };
    if (settings.blockedDates.includes(iso)) {
      return { disabled: true, reason: 'Closed / Unavailable date' };
    }
    const dayKey = getWeekdayKey(iso);
    const hours = settings.workingHours[dayKey];
    if (!hours || hours.closed) {
      return { disabled: true, reason: 'Salon closed' };
    }
    return { disabled: false };
  };

  // Auto-advance initial date if today happens to be closed/blocked
  useEffect(() => {
    const check = isDateDisabled(appointmentDate);
    if (check.disabled && appointmentDate === todayIso) {
      for (let offset = 1; offset <= 14; offset++) {
        const candidate = addDaysIso(todayIso, offset);
        if (!isDateDisabled(candidate).disabled) {
          const [cy, cm] = candidate.split('-').map(Number);
          setAppointmentDate(candidate);
          setCalendarCursor({ year: cy, month: cm - 1 });
          break;
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.blockedDates, settings.workingHours, todayIso]);

  const selectedDayInfo = useMemo(() => {
    if (!VALIDATION_BOUNDS.dateRegex.test(appointmentDate)) {
      return { closed: true, reason: 'Please select a valid date.', timeSlots: [] as string[] };
    }
    if (settings.blockedDates.includes(appointmentDate)) {
      return {
        closed: true,
        reason: 'This date is closed for a salon holiday or private event. Please choose another date.',
        timeSlots: [] as string[],
      };
    }
    const dayKey = getWeekdayKey(appointmentDate);
    const hours = settings.workingHours[dayKey];
    if (!hours || hours.closed) {
      return {
        closed: true,
        reason: 'The salon is closed on this day. Please choose another date.',
        timeSlots: [] as string[],
      };
    }
    const slots = generateTimeSlots(
      hours.open,
      hours.close,
      settings.slotIntervalMinutes || 30,
      selectedDurationMinutes
    );
    return { closed: false, reason: '', timeSlots: slots };
  }, [appointmentDate, settings, selectedDurationMinutes]);

  const calendarCells = useMemo(() => {
    const { year, month } = calendarCursor;
    const firstDay = new Date(Date.UTC(year, month, 1));
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    // Monday-first offset (0 = Mon ... 6 = Sun)
    const startOffset = (firstDay.getUTCDay() + 6) % 7;
    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, iso: toIsoDate(year, month, d) });
    }
    return cells;
  }, [calendarCursor]);

  const calendarMonthLabel = useMemo(
    () =>
      new Date(Date.UTC(calendarCursor.year, calendarCursor.month, 1, 12, 0, 0)).toLocaleDateString(
        'en-KE',
        {
          timeZone: 'Africa/Nairobi',
          month: 'long',
          year: 'numeric',
        }
      ),
    [calendarCursor]
  );

  const isSlotUnavailable = (time: string, staffIdToCheck: string): boolean => {
    // Reject slots that have already passed in Nairobi time
    if (appointmentDate === todayIso) {
      const currentNairobi = getNairobiNow();
      if (timeToMinutes(time) <= currentNairobi.minutesFromMidnight) {
        return true;
      }
    }

    const requiredBuckets = getSlotBucketTimes(time, selectedDurationMinutes);
    if (staffIdToCheck !== 'any') {
      return requiredBuckets.some((bucketTime) =>
        bookedSlots.some((s) => s.time === bucketTime && s.staffId === staffIdToCheck)
      );
    }

    if (qualifiedStaff.length === 0) {
      return requiredBuckets.some((bucketTime) =>
        bookedSlots.some((s) => s.time === bucketTime && s.staffId === 'salon-desk')
      );
    }

    // Slot is only unavailable for 'any' if EVERY qualified active stylist has an overlap
    return qualifiedStaff.every((member) =>
      requiredBuckets.some((bucketTime) =>
        bookedSlots.some((s) => s.time === bucketTime && s.staffId === member.id)
      )
    );
  };

  // Compute summary & pricing dynamically
  const bookingSummaryData = useMemo(() => {
    let treatmentSummary = selectedService.name;
    let estimatedPriceKes: number | null = null;
    let priceDisplay = 'Price upon consultation';
    const serviceDetails: ServiceBookingDetails = {};

    if (selectedServiceId === 'hair') {
      treatmentSummary = hairstyleDescription.trim() || 'Custom Hair Service';
      serviceDetails.hairstyleDescription = hairstyleDescription.trim();
      if (hairLength.trim()) serviceDetails.hairLength = hairLength.trim();
      if (hairCondition.trim()) serviceDetails.hairCondition = hairCondition.trim();
      serviceDetails.bringingOwnExtensions = bringingOwnExtensions;
    } else if (selectedServiceId === 'nails') {
      treatmentSummary =
        nailServiceType === 'Other'
          ? `Other: ${nailOtherDescription.trim() || 'Custom nail service'} (${nailDesignStyle})`
          : `${nailServiceType} · ${nailDesignStyle}`;
      serviceDetails.nailServiceType = nailServiceType;
      if (nailServiceType === 'Other') {
        serviceDetails.nailOtherDescription = nailOtherDescription.trim();
      }
      serviceDetails.nailDesignStyle = nailDesignStyle;
      const matched = selectedService.treatments.find((t) => t.name === nailServiceType);
      if (matched && typeof matched.priceKes === 'number') {
        estimatedPriceKes = matched.priceKes;
        priceDisplay = matched.priceLabel || `KES ${matched.priceKes.toLocaleString()}`;
      }
    } else if (selectedServiceId === 'lashes') {
      const lashSets = selectedService.treatments.filter((t) => t.id !== 'lash-colour');
      const chosen = lashSets.find((t) => t.id === lashSetId) || lashSets[0];
      const basePrice = typeof chosen?.priceKes === 'number' ? chosen.priceKes : 800;
      const total = basePrice + (lashColoredAddon ? 100 : 0);
      treatmentSummary = `${chosen?.name || 'Cluster Lashes'} (${lashVisitType})${
        lashColoredAddon ? ' + Coloured Lash Add-on' : ''
      }`;
      estimatedPriceKes = total;
      priceDisplay = `KES ${total.toLocaleString()}`;
      serviceDetails.lashClusterSet = chosen?.name;
      serviceDetails.lashColoredAddon = lashColoredAddon;
      serviceDetails.lashVisitType = lashVisitType;
    } else if (selectedServiceId === 'makeup') {
      const chosen =
        selectedService.treatments.find((t) => t.id === makeupOptionId) ||
        selectedService.treatments[0];
      treatmentSummary = chosen?.name || 'Makeup';
      if (typeof chosen?.priceKes === 'number') {
        estimatedPriceKes = chosen.priceKes;
        priceDisplay = `KES ${chosen.priceKes.toLocaleString()}`;
      }
      serviceDetails.makeupOption = chosen?.name;
      if (makeupLookDescription.trim()) {
        serviceDetails.makeupLookDescription = makeupLookDescription.trim();
      }
    } else if (selectedServiceId === 'waxing') {
      const hasFreeSteamingCombo =
        waxingAreas.includes('Brazilian') && waxingAreas.includes('Full Vajacial Treatment');
      treatmentSummary =
        waxingAreas.length > 0
          ? `Waxing: ${waxingAreas.join(', ')}${hasFreeSteamingCombo ? ' (+ Free Steaming)' : ''}${
              waxingNotes.trim() ? ` — ${waxingNotes.trim()}` : ''
            }`
          : waxingNotes.trim() || 'Custom Waxing Treatment';
      serviceDetails.waxingAreas = waxingAreas;
      if (waxingAreas.length > 0) {
        let total = 0;
        let hasUnpriced = false;
        for (const area of waxingAreas) {
          const matched = selectedService.treatments.find((t) => t.name === area);
          if (matched && typeof matched.priceKes === 'number') {
            total += matched.priceKes;
          } else {
            hasUnpriced = true;
          }
        }
        if (total > 0) {
          estimatedPriceKes = total;
          priceDisplay = hasUnpriced
            ? `From KES ${total.toLocaleString()}`
            : `KES ${total.toLocaleString()}${hasFreeSteamingCombo ? ' (+ Free Steaming)' : ''}`;
        }
      }
    } else if (selectedServiceId === 'massage') {
      const chosen =
        selectedService.treatments.find((t) => t.id === massageTreatmentId) ||
        selectedService.treatments[0];
      treatmentSummary = chosen?.name || 'Massage Treatment';
      if (typeof chosen?.priceKes === 'number') {
        estimatedPriceKes = chosen.priceKes;
        priceDisplay = `KES ${chosen.priceKes.toLocaleString()}`;
      }
      serviceDetails.massageTreatment = chosen?.name;
      serviceDetails.massageDuration = chosen?.durationMinutes
        ? `${chosen.durationMinutes} minutes`
        : undefined;
    } else if (selectedServiceId === 'dreadlocks') {
      treatmentSummary = `${dreadlockNeed}${
        dreadlockDescription.trim() ? ` — ${dreadlockDescription.trim()}` : ''
      }`;
      serviceDetails.dreadlockNeed = dreadlockNeed;
      if (dreadlockDescription.trim()) {
        serviceDetails.dreadlockDescription = dreadlockDescription.trim();
      }
      const matched = selectedService.treatments.find((t) => t.name === dreadlockNeed);
      if (matched && typeof matched.priceKes === 'number') {
        estimatedPriceKes = matched.priceKes;
        priceDisplay = matched.priceLabel || `KES ${matched.priceKes.toLocaleString()}`;
      }
    } else if (selectedServiceId === 'facials') {
      treatmentSummary = `${facialTreatment}${
        facialPreferences.trim() ? ` — ${facialPreferences.trim()}` : ''
      }`;
      serviceDetails.facialTreatment = facialTreatment;
      if (facialPreferences.trim()) {
        serviceDetails.facialPreferences = facialPreferences.trim();
      }
      const matched = selectedService.treatments.find((t) => t.name === facialTreatment);
      if (matched && typeof matched.priceKes === 'number') {
        estimatedPriceKes = matched.priceKes;
        priceDisplay = matched.priceLabel || `KES ${matched.priceKes.toLocaleString()}`;
      }
    }

    const staffMember = activeStaff.find((m) => m.id === preferredStaffId);
    const preferredStaffName =
      preferredStaffId === 'any' || !staffMember
        ? 'No Preference (Any Available Stylist)'
        : staffMember.name;

    return {
      treatmentSummary,
      estimatedPriceKes,
      priceDisplay,
      serviceDetails,
      preferredStaffName,
    };
  }, [
    selectedService,
    selectedServiceId,
    hairstyleDescription,
    hairLength,
    hairCondition,
    bringingOwnExtensions,
    nailServiceType,
    nailOtherDescription,
    nailDesignStyle,
    lashSetId,
    lashColoredAddon,
    lashVisitType,
    makeupOptionId,
    makeupLookDescription,
    waxingAreas,
    waxingNotes,
    massageTreatmentId,
    dreadlockNeed,
    dreadlockDescription,
    facialTreatment,
    facialPreferences,
    activeStaff,
    preferredStaffId,
  ]);

  const validateStep = (targetStep: number): boolean => {
    setStepError(null);
    if (targetStep === 2) {
      if (selectedServiceId === 'hair' && hairstyleDescription.trim().length < 3) {
        setStepError('Please describe the hairstyle you would like.');
        return false;
      }
      if (
        selectedServiceId === 'nails' &&
        nailServiceType === 'Other' &&
        nailOtherDescription.trim().length < 3
      ) {
        setStepError('Please describe the nail service you need.');
        return false;
      }
      if (selectedServiceId === 'waxing' && waxingAreas.length === 0 && !waxingNotes.trim()) {
        setStepError('Please select at least one treatment area or describe your waxing session.');
        return false;
      }
      if (referenceImageUrl.trim()) {
        try {
          validateExternalImageUrl(referenceImageUrl, 1200);
        } catch (err) {
          setStepError(
            err instanceof Error
              ? err.message
              : 'Please enter a valid external image URL or leave it blank.'
          );
          return false;
        }
      }
    }
    if (targetStep === 3) {
      if (!appointmentDate || appointmentDate < todayIso) {
        setStepError('Please select today or a future appointment date.');
        return false;
      }
      if (selectedDayInfo.closed) {
        setStepError(selectedDayInfo.reason);
        return false;
      }
      if (!appointmentTime) {
        setStepError('Please select an available appointment time slot.');
        return false;
      }
      if (isSlotUnavailable(appointmentTime, preferredStaffId)) {
        setStepError('That time slot is already booked. Please choose another available time.');
        return false;
      }
    }
    if (targetStep === 4) {
      if (appointmentTime && isSlotUnavailable(appointmentTime, preferredStaffId)) {
        setStepError(
          'Your selected specialist is already booked at that time. Choose another specialist or select No Preference.'
        );
        return false;
      }
    }
    if (targetStep === 5) {
      if (customerName.trim().length < 2) {
        setStepError('Please enter your full name.');
        return false;
      }
      if (!VALIDATION_BOUNDS.phoneRegex.test(customerPhone.trim())) {
        setStepError('Please enter a valid phone number (e.g., 0712 345 678).');
        return false;
      }
      if (customerEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
        setStepError('Please enter a valid email address or leave it blank.');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    setStep((prev) => Math.min(7, prev + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitBooking = async () => {
    if (submitting) return;
    if (!validateStep(5)) {
      setStep(5);
      return;
    }
    setStepError(null);
    setSubmitting(true);
    try {
      const result = await submitBookingRequest({
        serviceId: selectedService.id,
        serviceName: selectedService.name,
        treatmentSummary: bookingSummaryData.treatmentSummary,
        estimatedPriceKes: bookingSummaryData.estimatedPriceKes,
        priceDisplay: bookingSummaryData.priceDisplay,
        serviceDetails: bookingSummaryData.serviceDetails,
        referenceImageUrl: referenceImageUrl || undefined,
        appointmentDate,
        appointmentTime,
        durationMinutes: selectedDurationMinutes,
        preferredStaffId,
        preferredStaffName: bookingSummaryData.preferredStaffName,
        candidateStaffIds: qualifiedStaff.map((m) => m.id),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim() || undefined,
        notes: notes.trim() || undefined,
        salonSettings: settings,
      });
      setConfirmedResult(result);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setStepError(
        err instanceof Error ? err.message : 'Unable to submit booking. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // SUCCESS SCREEN (Explicit Pending Confirmation Messaging + Open in WhatsApp)
  if (confirmedResult) {
    const { booking, whatsappUrl, whatsappMessage, channels } = confirmedResult;
    const endTimeDisplay =
      booking.endTime || computeEndTime(booking.appointmentTime, booking.durationMinutes || 60);
    const handleCopyDetails = async () => {
      try {
        await navigator.clipboard.writeText(whatsappMessage);
        setCopiedWaMessage(true);
        setTimeout(() => setCopiedWaMessage(false), 2500);
      } catch {
        // Ignore clipboard errors if blocked by browser permissions
      }
    };
    return (
      <div className="bg-[#FFF3F7] min-h-screen py-16 px-4">
        <PageMeta
          title="Booking Request Submitted (Pending Approval) | SheeGlam"
          description="Your SheeGlam appointment request has been saved with status PENDING."
        />
        <div className="max-w-2xl mx-auto bg-white border border-black/10 p-8 sm:p-12">
          <div className="w-12 h-12 bg-[#FF2D7A] text-white flex items-center justify-center mb-6">
            <Check className="w-6 h-6" />
          </div>
          <p className="text-xs uppercase tracking-[0.22em] text-[#D4AF37] font-semibold mb-2">
            Booking Request Received
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#080808] mb-4">
            Thank You, {booking.customerName}
          </h1>
          <div className="bg-[#080808] text-white p-5 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#D4AF37] font-semibold mb-1">
                Your Booking Reference Number
              </p>
              <p className="font-mono text-2xl sm:text-3xl font-bold tracking-wider text-white">
                {booking.referenceCode}
              </p>
              <p className="text-xs text-neutral-300 mt-1">
                Keep this reference number and your booking phone number to track your status in real time.
              </p>
            </div>
            <Link
              to={`/track?ref=${encodeURIComponent(booking.referenceCode)}`}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#FF2D7A] hover:bg-white hover:text-[#080808] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors shrink-0"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              <span>Track My Booking</span>
            </Link>
          </div>
          <div className="bg-[#FFF3F7] border border-[#FF2D7A] p-4 mb-6">
            <p className="text-xs uppercase tracking-[0.16em] font-semibold text-[#FF2D7A] mb-1">
              Status: PENDING CONFIRMATION
            </p>
            <p className="text-sm text-[#080808] leading-relaxed">
              {settings.bookingConfirmationNotice ||
                'Your appointment request has been received and is awaiting confirmation from our SheeGlam team.'}
            </p>
          </div>

          <dl className="divide-y divide-black/10 border-t border-b border-black/10 text-sm mb-8">
            <div className="py-3.5 flex justify-between gap-4">
              <dt className="text-neutral-500">Booking Reference</dt>
              <dd className="font-mono font-semibold text-[#080808]">{booking.referenceCode}</dd>
            </div>
            <div className="py-3.5 flex justify-between gap-4">
              <dt className="text-neutral-500">Status</dt>
              <dd className="font-mono font-semibold text-[#FF2D7A]">PENDING (Awaiting Approval)</dd>
            </div>
            <div className="py-3.5 flex justify-between gap-4">
              <dt className="text-neutral-500">Service</dt>
              <dd className="text-[#080808] font-medium text-right">{booking.serviceName}</dd>
            </div>
            <div className="py-3.5 flex justify-between gap-4">
              <dt className="text-neutral-500">Treatment Details</dt>
              <dd className="text-[#080808] text-right max-w-sm">{booking.treatmentSummary}</dd>
            </div>
            <div className="py-3.5 flex justify-between gap-4">
              <dt className="text-neutral-500">Estimated Duration</dt>
              <dd className="font-mono text-[#080808] text-right">
                {formatDurationLabel(booking.durationMinutes)}
              </dd>
            </div>
            <div className="py-3.5 flex justify-between gap-4">
              <dt className="text-neutral-500">Estimated Rate</dt>
              <dd className="font-mono tabular-nums text-[#080808] font-semibold text-right">
                {booking.priceDisplay}
              </dd>
            </div>
            <div className="py-3.5 flex justify-between gap-4">
              <dt className="text-neutral-500">Requested Date &amp; Time</dt>
              <dd className="font-mono tabular-nums text-[#080808] text-right">
                {formatReadableDate(booking.appointmentDate)} · {booking.appointmentTime} –{' '}
                {endTimeDisplay} EAT
              </dd>
            </div>
            <div className="py-3.5 flex justify-between gap-4">
              <dt className="text-neutral-500">Stylist Preference</dt>
              <dd className="text-[#080808] text-right">{booking.preferredStaffName}</dd>
            </div>
          </dl>

          <div className="bg-[#FFF3F7] border border-black/10 p-4 text-xs text-neutral-700 mb-6 space-y-1.5">
            <p className="font-semibold text-[#080808]">Next Steps</p>
            <p>
              {channels.emailCustomer === 'sent'
                ? 'Your booking request is live on our studio desk and a copy has been emailed to you.'
                : 'Your booking request is saved and visible on our studio desk immediately. Tap "Send Booking on WhatsApp" below to notify our front desk directly on WhatsApp.'}
            </p>
            <p className="text-neutral-600">
              Opening WhatsApp pre-fills your booking details so you can tap Send in one step.
            </p>
            <p>
              Location: {settings.address} · Tel:{' '}
              <span className="font-mono text-[#080808]">
                {settings.phoneDisplay || '0712 020 151'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-6 py-4 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              <span>Send Booking on WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={() => {
                void handleCopyDetails();
              }}
              className="inline-flex items-center justify-center gap-2 px-5 py-4 border border-black/15 hover:border-[#080808] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
            >
              {copiedWaMessage ? (
                <>
                  <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  <span>Copied Details</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  <span>Copy Details</span>
                </>
              )}
            </button>
            <Link
              to="/"
              className="inline-flex items-center justify-center px-6 py-4 border border-black/15 hover:border-[#080808] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
            >
              Return Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white min-h-screen">
      <PageMeta
        title="Let's Book Your Beauty Experience | SheeGlam Hair & Beauty Parlour"
        description="Reserve your hair, nails, lashes, waxing, massage, dreadlocks, facial, or makeup experience at SheeGlam Roysambu."
      />

      {/* Editorial Booking Header */}
      <section className="bg-[#080808] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold mb-3">
            Boon Apartments, TRM Drive · Roysambu, Nairobi
          </p>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-white tracking-tight mb-3 [text-wrap:balance]">
            Let&rsquo;s Book Your Beauty Experience
          </h1>
          <p className="text-base sm:text-lg text-neutral-300 max-w-2xl leading-relaxed">
            Choose your service, tell us what you have in mind, and let&rsquo;s get you booked.
          </p>
        </div>
      </section>

      {/* Visible Progress Bar */}
      <div className="bg-[#FFF3F7] border-b border-black/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between gap-4 mb-3 lg:hidden">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF2D7A]">
              Step {step} of {STEP_LABELS.length}: {STEP_LABELS[step - 1].title}
            </span>
            <span className="font-mono text-xs tabular-nums text-neutral-600">
              {Math.round((step / STEP_LABELS.length) * 100)}%
            </span>
          </div>

          <nav aria-label="Booking Progress" className="overflow-x-auto">
            <ol className="grid grid-cols-7 gap-2 min-w-[640px]">
              {STEP_LABELS.map((item) => {
                const isCurrent = step === item.num;
                const isDone = step > item.num;
                return (
                  <li key={item.num}>
                    <button
                      type="button"
                      disabled={item.num > step}
                      onClick={() => {
                        if (item.num < step) {
                          setStepError(null);
                          setStep(item.num);
                        }
                      }}
                      className={`w-full text-left py-2.5 px-3 border-t-2 transition-colors ${
                        isCurrent
                          ? 'border-[#FF2D7A] text-[#080808] font-semibold'
                          : isDone
                          ? 'border-[#D4AF37] text-[#080808] hover:text-[#FF2D7A]'
                          : 'border-black/10 text-neutral-400 cursor-not-allowed'
                      }`}
                    >
                      <span className="block font-mono text-[11px] tabular-nums text-neutral-500">
                        0{item.num}
                      </span>
                      <span className="block text-xs whitespace-nowrap">{item.title}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>
      </div>

      {/* Main 2-Column Booking Studio */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        {/* Mobile Collapsible Summary */}
        <div className="lg:hidden mb-6 border border-black/10 bg-[#FFF3F7]">
          <button
            type="button"
            onClick={() => setMobileSummaryOpen((prev) => !prev)}
            className="w-full min-h-[52px] px-5 py-3 flex items-center justify-between text-left"
          >
            <div>
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#FF2D7A] font-semibold">
                Booking Summary
              </p>
              <p className="text-sm font-semibold text-[#080808]">
                {selectedService.name} ·{' '}
                <span className="font-mono text-xs text-neutral-700">
                  {bookingSummaryData.priceDisplay}
                </span>
              </p>
            </div>
            {mobileSummaryOpen ? (
              <ChevronUp className="w-5 h-5 text-[#080808]" />
            ) : (
              <ChevronDown className="w-5 h-5 text-[#080808]" />
            )}
          </button>

          {mobileSummaryOpen && (
            <dl className="px-5 pb-5 pt-2 border-t border-black/10 space-y-2.5 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="text-neutral-500">Treatment</dt>
                <dd className="text-[#080808] text-right font-medium">
                  {bookingSummaryData.treatmentSummary}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-neutral-500">Date &amp; Time</dt>
                <dd className="font-mono text-[#080808] text-right">
                  {appointmentDate ? formatReadableDate(appointmentDate) : '—'} ·{' '}
                  {appointmentTime || 'Choose time'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-neutral-500">Stylist</dt>
                <dd className="text-[#080808] text-right">
                  {bookingSummaryData.preferredStaffName}
                </dd>
              </div>
            </dl>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* LEFT COLUMN: Active Booking Step */}
          <div
            key={step}
            className="lg:col-span-8 animate-step-enter bg-white border border-black/12 p-6 sm:p-10"
          >
            {stepError && (
              <div
                role="alert"
                className="mb-6 p-4 bg-[#FFF3F7] border border-[#FF2D7A] text-sm text-[#080808] font-medium"
              >
                {stepError}
              </div>
            )}

            {/* STEP 1: SELECT YOUR SERVICE */}
            {step === 1 && (
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-[#FF2D7A] font-semibold mb-1">
                  Step 1 of 7
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808] mb-2">
                  Select Your Service
                </h2>
                <p className="text-sm text-neutral-600 mb-8">
                  Choose the beauty or spa category for your upcoming visit to SheeGlam.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {activeServices.map((service) => {
                    const selected = service.id === selectedServiceId;
                    return (
                      <button
                        key={service.id}
                        type="button"
                        onClick={() => {
                          setSelectedServiceId(service.id);
                          setAppointmentTime('');
                          setStepError(null);
                        }}
                        className={`group text-left border transition-colors flex flex-col overflow-hidden ${
                          selected
                            ? 'border-2 border-[#FF2D7A] bg-[#FFF3F7]'
                            : 'border-black/12 bg-white hover:border-[#D4AF37]'
                        }`}
                      >
                        <div className="aspect-[16/10] w-full overflow-hidden bg-neutral-100 relative">
                          <SafeImage
                            src={service.coverImage}
                            alt={service.name}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                          {selected && (
                            <span className="absolute top-3 right-3 w-7 h-7 bg-[#FF2D7A] text-white flex items-center justify-center">
                              <Check className="w-4 h-4" />
                            </span>
                          )}
                        </div>
                        <div className="p-5 flex-1 flex flex-col">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <h3 className="font-display text-2xl font-semibold text-[#080808]">
                              {service.name}
                            </h3>
                            <span className="font-mono text-xs text-neutral-500">
                              {service.code}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                            {service.tagline}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 2: SELECT YOUR TREATMENT (Dynamic per Service) */}
            {step === 2 && (
              <div className="space-y-6">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-[#FF2D7A] font-semibold mb-1">
                    Step 2 of 7 · {selectedService.name}
                  </p>
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808] mb-2">
                    Select Your Treatment
                  </h2>
                  <p className="text-sm text-neutral-600">
                    Tailor your {selectedService.name.toLowerCase()} appointment details so our team
                    prepares everything before you arrive.
                  </p>
                </div>

                {/* HAIR */}
                {selectedServiceId === 'hair' && (
                  <div className="space-y-5">
                    <div>
                      <label
                        htmlFor="hair-desc"
                        className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2"
                      >
                        Describe the hairstyle you want <span className="text-[#FF2D7A]">*</span>
                      </label>
                      <textarea
                        id="hair-desc"
                        rows={5}
                        value={hairstyleDescription}
                        onChange={(e) => setHairstyleDescription(e.target.value)}
                        placeholder="Describe your desired hairstyle, hair length, colour, installation method, styling preferences, or any special requirements..."
                        className="w-full px-4 py-3.5 bg-white border border-black/20 text-[#080808] text-sm leading-relaxed focus:outline-none focus:border-[#FF2D7A]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="hair-length"
                          className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2"
                        >
                          Preferred Hair Length (optional)
                        </label>
                        <input
                          id="hair-length"
                          type="text"
                          value={hairLength}
                          onChange={(e) => setHairLength(e.target.value)}
                          placeholder="e.g., Shoulder length, Waist length"
                          className="w-full h-12 px-4 bg-white border border-black/20 text-[#080808] text-sm focus:outline-none focus:border-[#FF2D7A]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="hair-condition"
                          className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2"
                        >
                          Hair Condition / Scalp Notes (optional)
                        </label>
                        <input
                          id="hair-condition"
                          type="text"
                          value={hairCondition}
                          onChange={(e) => setHairCondition(e.target.value)}
                          placeholder="e.g., Natural, relaxed, sensitive scalp"
                          className="w-full h-12 px-4 bg-white border border-black/20 text-[#080808] text-sm focus:outline-none focus:border-[#FF2D7A]"
                        />
                      </div>
                    </div>

                    <div>
                      <p className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2.5">
                        Will you bring your own hair extensions or products?
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {[
                          'Yes, I will bring my own extensions/products',
                          'No, I would like the salon to provide/advise',
                          'Not sure yet — please advise',
                        ].map((option) => (
                          <button
                            key={option}
                            type="button"
                            onClick={() => setBringingOwnExtensions(option)}
                            className={`min-h-[48px] p-3.5 text-left text-xs font-medium border transition-colors ${
                              bringingOwnExtensions === option
                                ? 'border-[#FF2D7A] bg-[#FFF3F7] text-[#080808]'
                                : 'border-black/15 bg-white text-neutral-700 hover:border-black/40'
                            }`}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* NAILS */}
                {selectedServiceId === 'nails' && (
                  <div className="space-y-6">
                    <div>
                      <p className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-3">
                        Choose Nail Service
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {NAIL_SERVICE_OPTIONS.map((opt) => {
                          const matched = selectedService.treatments.find((t) => t.name === opt);
                          const priceText =
                            matched && typeof matched.priceKes === 'number'
                              ? matched.priceLabel || `KES ${matched.priceKes.toLocaleString()}`
                              : opt === 'Other'
                              ? 'Custom'
                              : 'Consultation';
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setNailServiceType(opt)}
                              className={`min-h-[52px] px-4 py-3 text-left text-xs sm:text-sm font-medium border flex items-center justify-between gap-3 transition-colors ${
                                nailServiceType === opt
                                  ? 'border-[#FF2D7A] bg-[#FFF3F7] text-[#080808] font-semibold'
                                  : 'border-black/15 bg-white text-neutral-700 hover:border-[#D4AF37]'
                              }`}
                            >
                              <span>{opt}</span>
                              <span className="font-mono text-xs tabular-nums text-[#080808] shrink-0">
                                {priceText}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {nailServiceType === 'Other' && (
                      <div>
                        <label
                          htmlFor="nail-other-desc"
                          className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2"
                        >
                          Describe your custom nail service <span className="text-[#FF2D7A]">*</span>
                        </label>
                        <textarea
                          id="nail-other-desc"
                          rows={3}
                          value={nailOtherDescription}
                          onChange={(e) => setNailOtherDescription(e.target.value)}
                          placeholder="Tell us about soak-off, nail repair, acrylics, or custom treatment..."
                          className="w-full px-4 py-3 bg-white border border-black/20 text-[#080808] text-sm focus:outline-none focus:border-[#FF2D7A]"
                        />
                      </div>
                    )}

                    <div>
                      <p className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-3">
                        Preferred Finish / Design Style
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {NAIL_DESIGN_STYLES.map((style) => (
                          <button
                            key={style}
                            type="button"
                            onClick={() => setNailDesignStyle(style)}
                            className={`min-h-[44px] px-3 py-2.5 text-xs font-medium border transition-colors ${
                              nailDesignStyle === style
                                ? 'border-[#FF2D7A] bg-[#080808] text-white'
                                : 'border-black/15 bg-white text-neutral-700 hover:border-black/40'
                            }`}
                          >
                            {style}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* LASHES */}
                {selectedServiceId === 'lashes' && (
                  <div className="space-y-6">
                    <div>
                      <p className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-3">
                        Select Cluster Lash Set
                      </p>
                      <div className="divide-y divide-black/10 border border-black/15">
                        {selectedService.treatments
                          .filter((t) => t.id !== 'lash-colour')
                          .map((t) => {
                            const active = lashSetId === t.id;
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => setLashSetId(t.id)}
                                className={`w-full min-h-[54px] px-5 py-3.5 flex items-center justify-between gap-4 text-left transition-colors ${
                                  active
                                    ? 'bg-[#FFF3F7] text-[#080808]'
                                    : 'bg-white text-neutral-700 hover:bg-neutral-50'
                                }`}
                              >
                                <span className="flex items-center gap-3 text-sm font-medium">
                                  <span
                                    className={`w-4 h-4 border flex items-center justify-center ${
                                      active
                                        ? 'border-[#FF2D7A] bg-[#FF2D7A] text-white'
                                        : 'border-black/30'
                                    }`}
                                  >
                                    {active && <Check className="w-3 h-3" />}
                                  </span>
                                  <span>{t.name}</span>
                                </span>
                                <span className="font-mono text-sm tabular-nums font-semibold text-[#080808]">
                                  KES {(t.priceKes || 0).toLocaleString()}
                                </span>
                              </button>
                            );
                          })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <button
                        type="button"
                        onClick={() => setLashColoredAddon((prev) => !prev)}
                        className={`min-h-[52px] px-4 py-3 border flex items-center justify-between gap-3 text-left transition-colors ${
                          lashColoredAddon
                            ? 'border-[#FF2D7A] bg-[#FFF3F7]'
                            : 'border-black/15 bg-white'
                        }`}
                      >
                        <span className="text-sm font-medium text-[#080808]">
                          Coloured Lash Add-on
                        </span>
                        <span className="font-mono text-xs tabular-nums font-semibold text-[#FF2D7A]">
                          + KES 100
                        </span>
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        {(['New installation', 'Refill'] as const).map((vt) => (
                          <button
                            key={vt}
                            type="button"
                            onClick={() => setLashVisitType(vt)}
                            className={`min-h-[52px] px-3 py-2 text-xs font-semibold border transition-colors ${
                              lashVisitType === vt
                                ? 'border-[#080808] bg-[#080808] text-white'
                                : 'border-black/15 bg-white text-neutral-700'
                            }`}
                          >
                            {vt}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* MAKEUP */}
                {selectedServiceId === 'makeup' && (
                  <div className="space-y-6">
                    <div>
                      <p className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-3">
                        Select Makeup Package
                      </p>
                      <div className="divide-y divide-black/10 border border-black/15">
                        {selectedService.treatments.map((t) => {
                          const active = makeupOptionId === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setMakeupOptionId(t.id)}
                              className={`w-full min-h-[54px] px-5 py-3.5 flex items-center justify-between gap-4 text-left transition-colors ${
                                active
                                  ? 'bg-[#FFF3F7] text-[#080808]'
                                  : 'bg-white text-neutral-700 hover:bg-neutral-50'
                              }`}
                            >
                              <span className="flex items-center gap-3 text-sm font-medium">
                                <span
                                  className={`w-4 h-4 border flex items-center justify-center ${
                                    active
                                      ? 'border-[#FF2D7A] bg-[#FF2D7A] text-white'
                                      : 'border-black/30'
                                  }`}
                                >
                                  {active && <Check className="w-3 h-3" />}
                                </span>
                                <span>{t.name}</span>
                              </span>
                              <span className="font-mono text-sm tabular-nums font-semibold text-[#080808]">
                                KES {(t.priceKes || 0).toLocaleString()}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="makeup-notes"
                        className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2"
                      >
                        Occasion &amp; Glam Preferences (optional)
                      </label>
                      <textarea
                        id="makeup-notes"
                        rows={3}
                        value={makeupLookDescription}
                        onChange={(e) => setMakeupLookDescription(e.target.value)}
                        placeholder="e.g., Wedding guest, neutral golden eye, matte nude lip, skin sensitivity notes..."
                        className="w-full px-4 py-3 bg-white border border-black/20 text-[#080808] text-sm focus:outline-none focus:border-[#FF2D7A]"
                      />
                    </div>
                  </div>
                )}

                {/* MASSAGE */}
                {selectedServiceId === 'massage' && (
                  <div className="space-y-6">
                    {(['Express Massages', 'Full Body Treatments'] as const).map((group) => (
                      <div key={group}>
                        <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF2D7A] mb-3">
                          {group}
                        </h3>
                        <div className="divide-y divide-black/10 border border-black/15">
                          {selectedService.treatments
                            .filter((t) => t.group === group)
                            .map((t) => {
                              const active = massageTreatmentId === t.id;
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => setMassageTreatmentId(t.id)}
                                  className={`w-full min-h-[52px] px-5 py-3 flex items-center justify-between gap-4 text-left transition-colors ${
                                    active
                                      ? 'bg-[#FFF3F7] text-[#080808]'
                                      : 'bg-white text-neutral-700 hover:bg-neutral-50'
                                  }`}
                                >
                                  <span className="flex items-center gap-3 text-sm font-medium">
                                    <span
                                      className={`w-4 h-4 border flex items-center justify-center shrink-0 ${
                                        active
                                          ? 'border-[#FF2D7A] bg-[#FF2D7A] text-white'
                                          : 'border-black/30'
                                      }`}
                                    >
                                      {active && <Check className="w-3 h-3" />}
                                    </span>
                                    <span>{t.name}</span>
                                  </span>
                                  <span className="font-mono text-sm tabular-nums font-semibold text-[#080808] shrink-0">
                                    KES {(t.priceKes || 0).toLocaleString()}
                                  </span>
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* WAXING & VAJACIAL */}
                {selectedServiceId === 'waxing' && (
                  <div className="space-y-6">
                    {(
                      Array.from(
                        new Set(selectedService.treatments.map((t) => t.group || 'Waxing'))
                      ) as string[]
                    ).map((groupName) => (
                      <div key={groupName}>
                        <p className="block text-xs font-semibold uppercase tracking-[0.14em] text-[#FF2D7A] mb-3">
                          {groupName === "Women's Waxing" ? 'Waxing' : groupName}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {selectedService.treatments
                            .filter((t) => (t.group || 'Waxing') === groupName)
                            .map((t) => {
                              const selected = waxingAreas.includes(t.name);
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() =>
                                    setWaxingAreas((prev) =>
                                      prev.includes(t.name)
                                        ? prev.filter((x) => x !== t.name)
                                        : [...prev, t.name]
                                    )
                                  }
                                  className={`min-h-[50px] px-4 py-2.5 text-left text-xs sm:text-sm font-medium border flex items-center justify-between gap-2 transition-colors ${
                                    selected
                                      ? 'border-[#FF2D7A] bg-[#FFF3F7] text-[#080808] font-semibold'
                                      : 'border-black/15 bg-white text-neutral-700 hover:border-[#D4AF37]'
                                  }`}
                                >
                                  <span className="flex items-center gap-2">
                                    {selected && (
                                      <Check className="w-3.5 h-3.5 text-[#FF2D7A] shrink-0" />
                                    )}
                                    <span>{t.name}</span>
                                  </span>
                                  <span className="font-mono text-xs tabular-nums font-semibold text-[#080808] shrink-0">
                                    {typeof t.priceKes === 'number'
                                      ? t.priceLabel || `KES ${t.priceKes.toLocaleString()}`
                                      : t.priceLabel || 'Consultation'}
                                  </span>
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    ))}

                    <div className="p-4 bg-[#FFF3F7] border border-[#D4AF37]/50 text-xs text-[#080808]">
                      {waxingAreas.includes('Brazilian') &&
                      waxingAreas.includes('Full Vajacial Treatment') ? (
                        <p className="font-semibold text-[#FF2D7A]">
                          Complimentary Steaming Unlocked: You selected both Brazilian &amp; Full
                          Vajacial — free steaming is included with your visit.
                        </p>
                      ) : (
                        <p className="text-neutral-700">
                          <span className="font-semibold text-[#080808]">Studio Offer:</span> Get
                          both <strong>Brazilian</strong> and <strong>Full Vajacial</strong> and
                          receive a <span className="text-[#FF2D7A] font-semibold">free steaming</span>.
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="waxing-notes"
                        className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2"
                      >
                        Additional Treatment Details (optional)
                      </label>
                      <textarea
                        id="waxing-notes"
                        rows={3}
                        value={waxingNotes}
                        onChange={(e) => setWaxingNotes(e.target.value)}
                        placeholder="Skin sensitivity or custom area preferences..."
                        className="w-full px-4 py-3 bg-white border border-black/20 text-[#080808] text-sm focus:outline-none focus:border-[#FF2D7A]"
                      />
                    </div>
                  </div>
                )}

                {/* DREADLOCKS */}
                {selectedServiceId === 'dreadlocks' && (
                  <div className="space-y-5">
                    <div>
                      <p className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-3">
                        Dreadlock Service Needed
                      </p>
                      <div className="divide-y divide-black/10 border border-black/15">
                        {[
                          ...(selectedService.treatments.length > 0
                            ? selectedService.treatments
                            : DREADLOCK_NEEDS.filter((n) => n !== 'Other').map((name) => ({
                                id: name,
                                name,
                                priceKes: null as number | null,
                                priceLabel: 'Price upon consultation',
                              }))),
                          {
                            id: 'loc-other',
                            name: 'Other',
                            priceKes: null as number | null,
                            priceLabel: 'Custom',
                          },
                        ].map((item) => {
                          const active = dreadlockNeed === item.name;
                          const priceText =
                            typeof item.priceKes === 'number'
                              ? item.priceLabel || `KES ${item.priceKes.toLocaleString()}`
                              : item.priceLabel || 'Price upon consultation';
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setDreadlockNeed(item.name)}
                              className={`w-full min-h-[52px] px-5 py-3 flex items-center justify-between gap-4 text-left text-sm font-medium transition-colors ${
                                active
                                  ? 'bg-[#FFF3F7] text-[#080808]'
                                  : 'bg-white text-neutral-700 hover:bg-neutral-50'
                              }`}
                            >
                              <span className="flex items-center gap-3">
                                <span
                                  className={`w-4 h-4 border flex items-center justify-center shrink-0 ${
                                    active
                                      ? 'border-[#FF2D7A] bg-[#FF2D7A] text-white'
                                      : 'border-black/30'
                                  }`}
                                >
                                  {active && <Check className="w-3 h-3" />}
                                </span>
                                <span>{item.name}</span>
                              </span>
                              <span className="font-mono text-xs tabular-nums font-semibold text-[#080808] shrink-0">
                                {priceText}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="loc-desc"
                        className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2"
                      >
                        Describe your installation, retwist, maintenance or styling
                      </label>
                      <textarea
                        id="loc-desc"
                        rows={4}
                        value={dreadlockDescription}
                        onChange={(e) => setDreadlockDescription(e.target.value)}
                        placeholder="Share loc length, whether you need two-strand twists, barrel rolls, or repair details..."
                        className="w-full px-4 py-3 bg-white border border-black/20 text-[#080808] text-sm focus:outline-none focus:border-[#FF2D7A]"
                      />
                    </div>
                  </div>
                )}

                {/* FACIALS */}
                {selectedServiceId === 'facials' && (
                  <div className="space-y-5">
                    <div>
                      <p className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-3">
                        Choose Facial Treatment
                      </p>
                      <div className="divide-y divide-black/10 border border-black/15">
                        {(selectedService.treatments.length > 0
                          ? selectedService.treatments
                          : FACIAL_TREATMENTS.map((name) => ({
                              id: name,
                              name,
                              priceKes: null as number | null,
                              priceLabel: 'Price upon consultation',
                            }))
                        ).map((ft) => {
                          const active = facialTreatment === ft.name;
                          return (
                            <button
                              key={ft.id}
                              type="button"
                              onClick={() => setFacialTreatment(ft.name)}
                              className={`w-full min-h-[52px] px-5 py-3 flex items-center justify-between gap-4 text-left text-sm font-medium transition-colors ${
                                active
                                  ? 'bg-[#FFF3F7] text-[#080808]'
                                  : 'bg-white text-neutral-700 hover:bg-neutral-50'
                              }`}
                            >
                              <span className="flex items-center gap-3">
                                <span
                                  className={`w-4 h-4 border flex items-center justify-center shrink-0 ${
                                    active
                                      ? 'border-[#FF2D7A] bg-[#FF2D7A] text-white'
                                      : 'border-black/30'
                                  }`}
                                >
                                  {active && <Check className="w-3 h-3" />}
                                </span>
                                <span>{ft.name}</span>
                              </span>
                              <span className="font-mono text-sm tabular-nums font-semibold text-[#080808] shrink-0">
                                {typeof ft.priceKes === 'number'
                                  ? ft.priceLabel || `KES ${ft.priceKes.toLocaleString()}`
                                  : ft.priceLabel || 'Consultation'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="facial-pref"
                        className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2"
                      >
                        Skin Goals, Allergies or Notes (optional)
                      </label>
                      <textarea
                        id="facial-pref"
                        rows={3}
                        value={facialPreferences}
                        onChange={(e) => setFacialPreferences(e.target.value)}
                        placeholder="Describe any skin sensitivities, focus areas, or preferred skin outcomes..."
                        className="w-full px-4 py-3 bg-white border border-black/20 text-[#080808] text-sm focus:outline-none focus:border-[#FF2D7A]"
                      />
                    </div>
                  </div>
                )}

                {/* Optional External Inspiration Photo URL */}
                <div className="pt-6 border-t border-black/10 space-y-3">
                  <label
                    htmlFor="ref-image-url"
                    className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808]"
                  >
                    Inspiration Photo Link (Optional)
                  </label>
                  <p className="text-xs text-neutral-500">
                    Have a Pinterest, Instagram, or web image URL showing your look? Paste it below
                    or leave blank to continue.
                  </p>
                  <div className="relative">
                    <Link2
                      className="w-4 h-4 text-[#D4AF37] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="ref-image-url"
                      type="url"
                      value={referenceImageUrl}
                      onChange={(e) => {
                        setReferenceImageUrl(e.target.value);
                        setStepError(null);
                      }}
                      placeholder="https://example.com/inspiration-look.jpg (optional)"
                      className="w-full h-12 pl-11 pr-4 bg-white border border-black/20 text-[#080808] text-sm focus:outline-none focus:border-[#FF2D7A]"
                    />
                  </div>
                  {referenceImageUrl.trim() && (
                    <div className="flex items-center justify-between gap-4 p-3 bg-[#FFF3F7] border border-black/10">
                      <div className="flex items-center gap-3">
                        <SafeImage
                          src={referenceImageUrl.trim()}
                          alt="Inspiration preview"
                          fallbackTitle="Link attached"
                          className="w-12 h-12 object-cover border border-black/10"
                        />
                        <span className="text-xs text-[#080808]">Reference URL attached</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReferenceImageUrl('')}
                        className="inline-flex items-center gap-1 text-xs text-neutral-600 hover:text-[#FF2D7A]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Clear
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 3: SELECT DATE AND TIME (Custom Editorial Calendar + Live Slot Availability) */}
            {step === 3 && (
              <div className="space-y-8">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-[#FF2D7A] font-semibold mb-1">
                    Step 3 of 7
                  </p>
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808] mb-2">
                    Select Date and Time
                  </h2>
                  <p className="text-sm text-neutral-600">
                    Unavailable dates and already booked slots are automatically disabled in real
                    time.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
                  {/* Integrated Monthly Calendar */}
                  <div className="md:col-span-7 border border-black/15 p-5 bg-white">
                    <div className="flex items-center justify-between mb-4 pb-3 border-b border-black/10">
                      <button
                        type="button"
                        aria-label="Previous month"
                        onClick={() =>
                          setCalendarCursor((prev) => {
                            const d = new Date(prev.year, prev.month - 1, 1);
                            return { year: d.getFullYear(), month: d.getMonth() };
                          })
                        }
                        className="w-9 h-9 border border-black/15 hover:border-[#080808] flex items-center justify-center text-[#080808]"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <p className="font-display text-xl font-semibold text-[#080808] flex items-center gap-2">
                        <CalendarIcon className="w-4 h-4 text-[#D4AF37]" aria-hidden="true" />
                        <span>{calendarMonthLabel}</span>
                      </p>
                      <button
                        type="button"
                        aria-label="Next month"
                        onClick={() =>
                          setCalendarCursor((prev) => {
                            const d = new Date(prev.year, prev.month + 1, 1);
                            return { year: d.getFullYear(), month: d.getMonth() };
                          })
                        }
                        className="w-9 h-9 border border-black/15 hover:border-[#080808] flex items-center justify-center text-[#080808]"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-7 gap-1 text-center mb-2">
                      {CALENDAR_WEEKDAYS.map((wd) => (
                        <span
                          key={wd}
                          className="text-[11px] uppercase tracking-wider text-neutral-500 font-semibold py-1"
                        >
                          {wd}
                        </span>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 gap-1">
                      {calendarCells.map((cell, i) => {
                        if (!cell.day || !cell.iso) {
                          return <div key={`empty-${i}`} className="h-10" />;
                        }
                        const status = isDateDisabled(cell.iso);
                        const selected = appointmentDate === cell.iso;
                        return (
                          <button
                            key={cell.iso}
                            type="button"
                            disabled={status.disabled}
                            title={status.reason}
                            onClick={() => {
                              setAppointmentDate(cell.iso!);
                              setAppointmentTime('');
                              setStepError(null);
                            }}
                            className={`h-10 sm:h-11 font-mono text-xs tabular-nums transition-colors ${
                              status.disabled
                                ? 'text-neutral-300 bg-neutral-50 cursor-not-allowed line-through'
                                : selected
                                ? 'bg-[#FF2D7A] text-white font-semibold'
                                : 'text-[#080808] hover:bg-[#FFF3F7] border border-transparent hover:border-[#FF2D7A]/40'
                            }`}
                          >
                            {cell.day}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-4 pt-3 border-t border-black/10 flex flex-wrap items-center gap-4 text-[11px] text-neutral-500">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 bg-[#FF2D7A] inline-block" /> Selected
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-3 bg-neutral-100 border border-black/10 inline-block" />{' '}
                        Closed / Past
                      </span>
                    </div>
                  </div>

                  {/* Time Slots Panel */}
                  <div className="md:col-span-5">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#080808]">
                        Available Times
                      </p>
                      {loadingSlots && (
                        <span className="inline-flex items-center gap-1 text-xs text-neutral-500">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Checking...
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-500 mb-4 font-mono">
                      {formatReadableDate(appointmentDate)} · {formatDurationLabel(selectedDurationMinutes)} (Nairobi EAT)
                    </p>

                    {selectedDayInfo.closed ? (
                      <div className="p-4 bg-[#FFF3F7] border border-[#D4AF37] text-xs text-[#080808]">
                        {selectedDayInfo.reason}
                      </div>
                    ) : selectedDayInfo.timeSlots.length === 0 ? (
                      <div className="p-4 bg-[#FFF3F7] border border-[#D4AF37] text-xs text-[#080808]">
                        No time slots fit this {formatDurationLabel(selectedDurationMinutes)} treatment before closing. Please try another date.
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-2 gap-2.5">
                        {selectedDayInfo.timeSlots.map((time) => {
                          const blocked = isSlotUnavailable(time, preferredStaffId);
                          const selected = appointmentTime === time;
                          return (
                            <button
                              key={time}
                              type="button"
                              disabled={blocked}
                              onClick={() => {
                                setAppointmentTime(time);
                                setStepError(null);
                              }}
                              className={`min-h-[46px] px-3 py-2.5 border font-mono text-xs tabular-nums flex items-center justify-center gap-1.5 transition-colors ${
                                blocked
                                  ? 'border-black/10 bg-neutral-50 text-neutral-400 cursor-not-allowed line-through'
                                  : selected
                                  ? 'border-[#FF2D7A] bg-[#FF2D7A] text-white font-semibold'
                                  : 'border-black/15 bg-white text-[#080808] hover:border-[#FF2D7A]'
                              }`}
                            >
                              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>{blocked ? `${time} Busy` : time}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: STYLIST PREFERENCE */}
            {step === 4 && (
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-[#FF2D7A] font-semibold mb-1">
                  Step 4 of 7 (Optional)
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808] mb-2">
                  Do you have a preferred stylist or technician?
                </h2>
                <p className="text-sm text-neutral-600 mb-8">
                  Select a specialist below or choose &ldquo;No Preference&rdquo; so our salon
                  coordinator assigns the first available professional for{' '}
                  <span className="font-mono text-[#080808]">
                    {formatReadableDate(appointmentDate)} at {appointmentTime}
                  </span>
                  .
                </p>

                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setPreferredStaffId('any')}
                    className={`w-full text-left p-5 border flex items-center justify-between gap-4 transition-colors ${
                      preferredStaffId === 'any'
                        ? 'border-2 border-[#FF2D7A] bg-[#FFF3F7]'
                        : 'border-black/15 bg-white hover:border-[#D4AF37]'
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-[#080808] text-[#D4AF37] flex items-center justify-center shrink-0">
                        <UserCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-[#080808]">
                          No Preference (Any Available Stylist)
                        </p>
                        <p className="text-xs text-neutral-600">
                          Recommended for fastest confirmation at your chosen time.
                        </p>
                      </div>
                    </div>
                    {preferredStaffId === 'any' && (
                      <Check className="w-5 h-5 text-[#FF2D7A] shrink-0" />
                    )}
                  </button>

                  {qualifiedStaff.map((member) => {
                    const busyAtSelectedTime = appointmentTime
                      ? isSlotUnavailable(appointmentTime, member.id)
                      : false;
                    const selected = preferredStaffId === member.id;
                    return (
                      <button
                        key={member.id}
                        type="button"
                        disabled={busyAtSelectedTime}
                        onClick={() => setPreferredStaffId(member.id)}
                        className={`w-full text-left p-5 border flex items-center justify-between gap-4 transition-colors ${
                          busyAtSelectedTime
                            ? 'border-black/10 bg-neutral-50 opacity-50 cursor-not-allowed'
                            : selected
                            ? 'border-2 border-[#FF2D7A] bg-[#FFF3F7]'
                            : 'border-black/15 bg-white hover:border-[#D4AF37]'
                        }`}
                      >
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 overflow-hidden bg-neutral-100 shrink-0">
                            <SafeImage
                              src={member.avatarUrl}
                              alt={member.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-[#080808]">{member.name}</p>
                            <p className="text-xs text-neutral-600">{member.role}</p>
                          </div>
                        </div>
                        {busyAtSelectedTime ? (
                          <span className="font-mono text-xs text-[#FF2D7A]">
                            Booked at {appointmentTime}
                          </span>
                        ) : selected ? (
                          <Check className="w-5 h-5 text-[#FF2D7A] shrink-0" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 5: CUSTOMER DETAILS */}
            {step === 5 && (
              <div className="space-y-5">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-[#FF2D7A] font-semibold mb-1">
                    Step 5 of 7
                  </p>
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808] mb-2">
                    Your Contact Details
                  </h2>
                  <p className="text-sm text-neutral-600">
                    Our salon front desk uses these details to confirm your slot and share arrival
                    notes.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="cust-name"
                    className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2"
                  >
                    Full Name <span className="text-[#FF2D7A]">*</span>
                  </label>
                  <input
                    id="cust-name"
                    type="text"
                    required
                    maxLength={VALIDATION_BOUNDS.customerNameMax}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g., Wanjiku Mwangi"
                    className="w-full h-12 px-4 bg-white border border-black/20 text-[#080808] text-sm focus:outline-none focus:border-[#FF2D7A]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="cust-phone"
                      className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2"
                    >
                      Phone Number <span className="text-[#FF2D7A]">*</span>
                    </label>
                    <input
                      id="cust-phone"
                      type="tel"
                      required
                      maxLength={VALIDATION_BOUNDS.customerPhoneMax}
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="e.g., 0712 345 678"
                      className="w-full h-12 px-4 bg-white border border-black/20 text-[#080808] text-sm font-mono focus:outline-none focus:border-[#FF2D7A]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cust-email"
                      className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2"
                    >
                      Email Address (optional)
                    </label>
                    <input
                      id="cust-email"
                      type="email"
                      maxLength={VALIDATION_BOUNDS.customerEmailMax}
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-12 px-4 bg-white border border-black/20 text-[#080808] text-sm focus:outline-none focus:border-[#FF2D7A]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cust-notes"
                    className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2"
                  >
                    Additional Notes (optional)
                  </label>
                  <textarea
                    id="cust-notes"
                    rows={3}
                    maxLength={VALIDATION_BOUNDS.notesMax}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Timing flexibility, tea/coffee preference, or parking instructions..."
                    className="w-full px-4 py-3 bg-white border border-black/20 text-[#080808] text-sm focus:outline-none focus:border-[#FF2D7A]"
                  />
                </div>
              </div>
            )}

            {/* STEP 6: BOOKING REVIEW */}
            {step === 6 && (
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-[#FF2D7A] font-semibold mb-1">
                  Step 6 of 7
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808] mb-2">
                  Review Your Booking
                </h2>
                <p className="text-sm text-neutral-600 mb-6">
                  Verify your service details, date, time, and contact information before proceeding
                  to confirmation.
                </p>

                <dl className="divide-y divide-black/10 border-t border-b border-black/10 text-sm">
                  <div className="py-3.5 flex justify-between gap-4">
                    <dt className="text-neutral-500">Service</dt>
                    <dd className="text-[#080808] font-semibold text-right">
                      {selectedService.name}
                    </dd>
                  </div>
                  <div className="py-3.5 flex justify-between gap-4">
                    <dt className="text-neutral-500">Treatment</dt>
                    <dd className="text-[#080808] text-right max-w-sm">
                      {bookingSummaryData.treatmentSummary}
                    </dd>
                  </div>
                  <div className="py-3.5 flex justify-between gap-4">
                    <dt className="text-neutral-500">Date &amp; Time</dt>
                    <dd className="font-mono text-[#080808] tabular-nums text-right">
                      {formatReadableDate(appointmentDate)} · {appointmentTime}
                    </dd>
                  </div>
                  <div className="py-3.5 flex justify-between gap-4">
                    <dt className="text-neutral-500">Preferred Stylist</dt>
                    <dd className="text-[#080808] text-right">
                      {bookingSummaryData.preferredStaffName}
                    </dd>
                  </div>
                  <div className="py-3.5 flex justify-between gap-4">
                    <dt className="text-neutral-500">Client</dt>
                    <dd className="text-[#080808] text-right">
                      {customerName} · <span className="font-mono">{customerPhone}</span>
                      {customerEmail ? ` · ${customerEmail}` : ''}
                    </dd>
                  </div>
                  <div className="py-3.5 flex justify-between gap-4">
                    <dt className="text-neutral-500">Estimated Rate</dt>
                    <dd className="font-mono font-semibold text-[#FF2D7A] tabular-nums text-right">
                      {bookingSummaryData.priceDisplay}
                    </dd>
                  </div>
                </dl>

                {referenceImageUrl.trim() && (
                  <div className="mt-5 flex items-center gap-4 p-3 bg-[#FFF3F7] border border-black/10">
                    <SafeImage
                      src={referenceImageUrl.trim()}
                      alt="Attached inspiration"
                      className="w-14 h-14 object-cover shrink-0"
                    />
                    <span className="text-xs text-[#080808]">
                      Inspiration photo link attached for your stylist
                    </span>
                  </div>
                )}

                <div className="mt-6 p-4 bg-[#FFF3F7] border border-[#D4AF37]/50 text-xs text-neutral-700 leading-relaxed">
                  Please note that prices are subject to change. Custom hairstyles, Builder Gel or
                  Gum Gel tip length variations, and loc styling or maintenance depend on length or
                  complexity and are confirmed by your stylist prior to starting.
                </div>
              </div>
            )}

            {/* STEP 7: SUBMIT BOOKING */}
            {step === 7 && (
              <div className="space-y-6">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-[#FF2D7A] font-semibold mb-1">
                    Step 7 of 7
                  </p>
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808] mb-2">
                    Submit Your Request
                  </h2>
                  <p className="text-sm text-neutral-600 leading-relaxed">
                    Click below to reserve your requested slot. Your booking will be created with
                    status <strong className="text-[#080808]">PENDING</strong>, and a SheeGlam
                    coordinator will contact you to confirm your appointment.
                  </p>
                </div>

                <div className="bg-[#FFF3F7] border border-black/10 p-6 space-y-2 text-sm">
                  <p className="font-semibold text-[#080808]">
                    {selectedService.name} — {bookingSummaryData.treatmentSummary}
                  </p>
                  <p className="font-mono text-xs text-neutral-700">
                    {formatReadableDate(appointmentDate)} at {appointmentTime} ·{' '}
                    {bookingSummaryData.preferredStaffName}
                  </p>
                  <p className="font-mono text-sm font-semibold text-[#FF2D7A]">
                    {bookingSummaryData.priceDisplay}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmitBooking}
                  className="w-full min-h-[56px] inline-flex items-center justify-center gap-2.5 px-8 py-4 bg-[#FF2D7A] hover:bg-[#080808] disabled:opacity-60 text-white text-xs font-semibold uppercase tracking-[0.18em] transition-colors"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {submitting ? 'Submitting Booking Request...' : 'CONFIRM BOOKING REQUEST'}
                  </span>
                </button>
              </div>
            )}

            {/* Step Navigation Footer */}
            <div className="mt-10 pt-6 border-t border-black/10 flex items-center justify-between gap-4">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setStepError(null);
                    setStep((prev) => Math.max(1, prev - 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="min-h-[48px] inline-flex items-center gap-2 px-5 py-3 border border-black/15 hover:border-[#080808] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Back</span>
                </button>
              ) : (
                <span />
              )}

              {step < 7 && (
                <button
                  type="button"
                  onClick={handleNext}
                  className="min-h-[48px] inline-flex items-center gap-2 px-7 py-3 bg-[#080808] hover:bg-[#FF2D7A] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                >
                  <span>Continue</span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Sticky Appointment Summary */}
          <aside className="hidden lg:block lg:col-span-4 bg-[#FFF3F7] border border-black/12 p-7 lg:sticky lg:top-24">
            <p className="text-xs uppercase tracking-[0.2em] text-[#FF2D7A] font-semibold mb-1">
              Your Appointment
            </p>
            <h3 className="font-display text-3xl font-semibold text-[#080808] mb-5">
              {selectedService.name}
            </h3>

            <dl className="space-y-4 text-sm border-t border-black/10 pt-5">
              <div>
                <dt className="text-xs uppercase tracking-wider text-neutral-500">Treatment</dt>
                <dd className="text-[#080808] font-medium mt-1">
                  {bookingSummaryData.treatmentSummary}
                </dd>
              </div>

              <div>
                <dt className="text-xs uppercase tracking-wider text-neutral-500">
                  Estimated Duration
                </dt>
                <dd className="font-mono text-xs text-[#080808] mt-1">
                  {formatDurationLabel(selectedDurationMinutes)}
                </dd>
              </div>

              <div>
                <dt className="text-xs uppercase tracking-wider text-neutral-500">
                  Date &amp; Time (Nairobi)
                </dt>
                <dd className="font-mono text-xs text-[#080808] tabular-nums mt-1">
                  {appointmentDate ? formatReadableDate(appointmentDate) : '—'} ·{' '}
                  {appointmentTime
                    ? `${appointmentTime} – ${computeEndTime(appointmentTime, selectedDurationMinutes)}`
                    : 'Select slot'}
                </dd>
              </div>

              <div>
                <dt className="text-xs uppercase tracking-wider text-neutral-500">
                  Preferred Stylist
                </dt>
                <dd className="text-[#080808] mt-1">{bookingSummaryData.preferredStaffName}</dd>
              </div>

              {customerName.trim() && (
                <div>
                  <dt className="text-xs uppercase tracking-wider text-neutral-500">Guest</dt>
                  <dd className="text-[#080808] mt-1">
                    {customerName}
                    {customerPhone ? ` · ${customerPhone}` : ''}
                  </dd>
                </div>
              )}

              <div className="pt-4 border-t border-black/10 flex items-baseline justify-between gap-2">
                <dt className="text-xs uppercase tracking-wider text-neutral-500">Estimated Rate</dt>
                <dd className="font-mono text-base font-semibold text-[#FF2D7A] tabular-nums">
                  {bookingSummaryData.priceDisplay}
                </dd>
              </div>
            </dl>

            <div className="mt-6 pt-5 border-t border-black/10 text-xs text-neutral-600 space-y-1">
              <p className="font-medium text-[#080808]">SheeGlam Hair &amp; Beauty Parlour</p>
              <p>{settings.address}</p>
              <p className="font-mono text-[#080808]">Tel: {settings.phoneDisplay || '0712 020 151'}</p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
