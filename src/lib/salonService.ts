import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_GALLERY,
  DEFAULT_SALON_SETTINGS,
  DEFAULT_SERVICES,
  DEFAULT_STAFF,
} from '../data/defaultSalonData';
import {
  AvailabilitySlot,
  BookingRecord,
  BookingStatus,
  BookingTrackerRecord,
  GalleryItem,
  SALON_TIMEZONE,
  SalonSettings,
  ServiceBookingDetails,
  ServiceCategory,
  StaffMember,
  VALIDATION_BOUNDS,
} from '../types/salon';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  computeEndTime,
  getNairobiNow,
  getSlotBucketTimes,
  getWeekdayKey,
  timeToMinutes,
} from './timeUtils';
import { normalizeKenyaPhone, whatsappService } from './whatsappService';

export function normalizeReferenceCode(rawRef: string): string {
  return (rawRef || '').trim().toUpperCase().replace(/\s+/g, '');
}

export async function computeBookingTrackerId(
  referenceCode: string,
  phone: string
): Promise<string> {
  const normRef = normalizeReferenceCode(referenceCode);
  const normPhone = normalizeKenyaPhone(phone);
  if (!normRef || !/^SG-[A-Z0-9]{6,10}$/.test(normRef)) {
    throw new Error('Please enter a valid booking reference (e.g., SG-XXXXXX).');
  }
  if (!normPhone || normPhone.length < 7) {
    throw new Error('Please enter the phone number used when booking.');
  }
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.subtle) {
    throw new Error('Secure verification is unavailable in this browser.');
  }
  const encoded = new TextEncoder().encode(`${normRef}:${normPhone}`);
  const hashBuffer = await cryptoObj.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const stamp = Date.now().toString(36);
  return `${prefix}-${stamp}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function makeReferenceCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `SG-${code}`;
}

export function buildSlotId(date: string, time: string, staffId: string): string {
  const cleanTime = time.replace(':', '');
  const cleanStaff = staffId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `${date}_${cleanTime}_${cleanStaff}`;
}

export function extractStaffIdFromSlotId(slotId: string): string {
  const parts = slotId.split('_');
  if (parts.length < 3) return '';
  return parts.slice(2).join('_');
}

export function validateExternalImageUrl(rawUrl: string, maxLength = 1000): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.length > maxLength) {
    throw new Error(`Image URL must be ${maxLength} characters or fewer.`);
  }
  if (trimmed.startsWith('/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Image URL must start with https:// or http://.');
    }
    return parsed.toString();
  } catch {
    throw new Error('Please enter a valid image URL starting with https:// or http://.');
  }
}

function normalizeLocalImagePath(url?: string): string {
  if (!url) return '';
  if (url.startsWith('/src/assets/images/')) {
    return `/images/${url.slice('/src/assets/images/'.length)}`;
  }
  return url;
}

const LEGACY_NAILS_PLACEHOLDER_IMAGE = '/images/service_nails_manicure_1797091489636.jpg';
const LEGACY_HAIR_PLACEHOLDER_IMAGE = '/images/service_hair_braids_1797091488665.jpg';
const LEGACY_HAIR_EDITORIAL_IMAGE = '/images/hero_editorial_beauty_1797110652945.jpg';

export async function fetchPublicCatalog(): Promise<{
  services: ServiceCategory[];
  staff: StaffMember[];
  gallery: GalleryItem[];
  settings: SalonSettings;
  fromDatabase: boolean;
}> {
  let services = DEFAULT_SERVICES;
  let staff = DEFAULT_STAFF;
  let gallery = DEFAULT_GALLERY;
  let settings = DEFAULT_SALON_SETTINGS;
  let fromDatabase = false;

  try {
    const [servicesSnap, staffSnap, gallerySnap, settingsSnap] = await Promise.all([
      getDocs(query(collection(db, 'services'), limit(25))),
      getDocs(query(collection(db, 'staff'), limit(25))),
      getDocs(query(collection(db, 'gallery'), limit(60))),
      getDoc(doc(db, 'salonSettings', 'config')),
    ]);

    if (!servicesSnap.empty) {
      services = servicesSnap.docs
        .map((d) => {
          const item = d.data() as ServiceCategory;
          const fallback = DEFAULT_SERVICES.find((s) => s.id === item.id);
          const rawTreatments = item.treatments || [];
          const hasAnyPricedTreatment = rawTreatments.some(
            (t) => typeof t.priceKes === 'number' && t.priceKes > 0
          );
          const shouldUpgradeUnpricedCatalog =
            fallback &&
            ['nails', 'waxing', 'dreadlocks', 'facials'].includes(item.id) &&
            !hasAnyPricedTreatment;

          const mergedTreatments = shouldUpgradeUnpricedCatalog
            ? fallback.treatments
            : rawTreatments.map((t) => {
                if (typeof t.durationMinutes === 'number' && t.durationMinutes > 0) {
                  return t;
                }
                const fallbackTreatment = fallback?.treatments.find(
                  (ft) =>
                    ft.id === t.id ||
                    ft.name.trim().toLowerCase() === t.name.trim().toLowerCase()
                );
                return fallbackTreatment?.durationMinutes
                  ? { ...t, durationMinutes: fallbackTreatment.durationMinutes }
                  : t;
              });
          const normalizedCover = normalizeLocalImagePath(item.coverImage);
          let coverImage = normalizedCover;
          if (
            item.id === 'nails' &&
            (!normalizedCover || normalizedCover === LEGACY_NAILS_PLACEHOLDER_IMAGE) &&
            fallback?.coverImage
          ) {
            coverImage = fallback.coverImage;
          } else if (
            item.id === 'hair' &&
            (!normalizedCover || normalizedCover === LEGACY_HAIR_PLACEHOLDER_IMAGE) &&
            fallback?.coverImage
          ) {
            coverImage = fallback.coverImage;
          }
          return {
            ...item,
            tagline:
              shouldUpgradeUnpricedCatalog && item.id === 'waxing' && fallback
                ? fallback.tagline
                : item.tagline,
            description:
              shouldUpgradeUnpricedCatalog && item.id === 'waxing' && fallback
                ? fallback.description
                : item.description,
            treatments: mergedTreatments,
            defaultDurationMinutes:
              item.defaultDurationMinutes ?? fallback?.defaultDurationMinutes ?? 60,
            coverImage,
          };
        })
        .sort((a, b) => a.displayOrder - b.displayOrder);
      fromDatabase = true;
    }

    if (!staffSnap.empty) {
      staff = staffSnap.docs.map((d) => {
        const member = d.data() as StaffMember;
        return {
          ...member,
          avatarUrl: normalizeLocalImagePath(member.avatarUrl),
        };
      });
    }

    if (!gallerySnap.empty) {
      const dbGallery = gallerySnap.docs.map((d) => {
        const item = d.data() as GalleryItem;
        const normalizedImage = normalizeLocalImagePath(item.imageUrl);
        if (
          item.id === 'gal-nails-1' &&
          normalizedImage === LEGACY_NAILS_PLACEHOLDER_IMAGE
        ) {
          const replacement = DEFAULT_GALLERY.find((g) => g.id === 'gal-nails-1');
          if (replacement) return replacement;
        }
        if (
          (item.id === 'gal-braids-1' && normalizedImage === LEGACY_HAIR_PLACEHOLDER_IMAGE) ||
          (item.id === 'gal-hair-1' && normalizedImage === LEGACY_HAIR_EDITORIAL_IMAGE)
        ) {
          const replacement = DEFAULT_GALLERY.find((g) => g.id === item.id);
          if (replacement) return replacement;
        }
        return {
          ...item,
          imageUrl: normalizedImage,
          beforeImageUrl: item.beforeImageUrl
            ? normalizeLocalImagePath(item.beforeImageUrl)
            : undefined,
        };
      });

      const hasCuratedNailGallery = dbGallery.some(
        (g) => (g.category === 'Nail designs' || g.category === 'Pedicures') && !g.isPlaceholder
      );
      const hasCuratedHairGallery = dbGallery.some(
        (g) =>
          (g.category === 'Braids' || g.category === 'Hairstyles' || g.category === 'Hair installations') &&
          !g.isPlaceholder
      );

      let mergedGallery = [...dbGallery];
      if (!hasCuratedNailGallery) {
        const existingIds = new Set(mergedGallery.map((g) => g.id));
        const defaultNailItems = DEFAULT_GALLERY.filter(
          (g) => g.category === 'Nail designs' && !existingIds.has(g.id)
        );
        mergedGallery = [...mergedGallery, ...defaultNailItems];
      }
      if (!hasCuratedHairGallery) {
        const existingIds = new Set(mergedGallery.map((g) => g.id));
        const defaultHairItems = DEFAULT_GALLERY.filter(
          (g) =>
            (g.category === 'Braids' || g.category === 'Hairstyles') &&
            !existingIds.has(g.id)
        );
        mergedGallery = [...mergedGallery, ...defaultHairItems];
      }
      gallery = mergedGallery;
    }

    if (settingsSnap.exists()) {
      const loaded = settingsSnap.data() as SalonSettings;
      const cleanWa =
        !loaded.whatsappNumber || loaded.whatsappNumber === '254114660199'
          ? DEFAULT_SALON_SETTINGS.whatsappNumber
          : loaded.whatsappNumber;
      const cleanPhone =
        !loaded.phoneDisplay || loaded.phoneDisplay === '0114 660 199'
          ? DEFAULT_SALON_SETTINGS.phoneDisplay
          : loaded.phoneDisplay;
      const cleanIg =
        !loaded.instagramUrl || loaded.instagramUrl === 'https://www.instagram.com/'
          ? DEFAULT_SALON_SETTINGS.instagramUrl
          : loaded.instagramUrl;
      const cleanTikTok =
        !loaded.tiktokUrl || loaded.tiktokUrl === 'https://www.tiktok.com/'
          ? DEFAULT_SALON_SETTINGS.tiktokUrl
          : loaded.tiktokUrl;
      const cleanFb =
        !loaded.facebookUrl
          ? DEFAULT_SALON_SETTINGS.facebookUrl
          : loaded.facebookUrl;

      settings = {
        ...DEFAULT_SALON_SETTINGS,
        ...loaded,
        whatsappNumber: cleanWa,
        phoneDisplay: cleanPhone,
        instagramUrl: cleanIg,
        tiktokUrl: cleanTikTok,
        facebookUrl: cleanFb,
        workingHours: {
          ...DEFAULT_SALON_SETTINGS.workingHours,
          ...(loaded.workingHours || {}),
        },
      };
    }
  } catch (err) {
    console.warn('Using bundled catalog defaults while Firestore initializes:', err);
  }

  return { services, staff, gallery, settings, fromDatabase };
}

export async function fetchBookedSlotsForDate(date: string): Promise<AvailabilitySlot[]> {
  if (!VALIDATION_BOUNDS.dateRegex.test(date)) return [];
  const path = 'availabilitySlots';
  try {
    const q = query(
      collection(db, path),
      where('date', '==', date),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AvailabilitySlot);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CreateBookingInput {
  serviceId: string;
  serviceName: string;
  treatmentSummary: string;
  estimatedPriceKes?: number | null;
  priceDisplay: string;
  serviceDetails: ServiceBookingDetails;
  referenceImageUrl?: string;
  appointmentDate: string;
  appointmentTime: string;
  durationMinutes: number;
  preferredStaffId: string;
  preferredStaffName: string;
  candidateStaffIds: string[];
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  notes?: string;
  salonSettings?: SalonSettings;
}

export interface CreateBookingResult {
  booking: BookingRecord;
  whatsappUrl: string;
  whatsappMessage: string;
  channels: {
    emailAdmin: string;
    emailCustomer: string;
    whatsappAdmin: string;
  };
}

export async function submitBookingRequest(
  input: CreateBookingInput
): Promise<CreateBookingResult> {
  const bookingId = makeSafeId('bk');
  const referenceCode = makeReferenceCode();

  const customerName = input.customerName.trim().slice(0, VALIDATION_BOUNDS.customerNameMax);
  const customerPhone = input.customerPhone.trim().slice(0, VALIDATION_BOUNDS.customerPhoneMax);
  const customerEmail = input.customerEmail?.trim().slice(0, VALIDATION_BOUNDS.customerEmailMax) || '';
  const notes = input.notes?.trim().slice(0, VALIDATION_BOUNDS.notesMax) || '';
  const treatmentSummary = input.treatmentSummary
    .trim()
    .slice(0, VALIDATION_BOUNDS.treatmentSummaryMax);

  if (customerName.length < 2) {
    throw new Error('Please enter your full name.');
  }
  if (!VALIDATION_BOUNDS.phoneRegex.test(customerPhone)) {
    throw new Error('Please enter a valid phone number (e.g., 0712 345 678).');
  }
  if (!VALIDATION_BOUNDS.dateRegex.test(input.appointmentDate)) {
    throw new Error('Please choose a valid appointment date.');
  }
  if (!VALIDATION_BOUNDS.timeRegex.test(input.appointmentTime)) {
    throw new Error('Please choose an available appointment time.');
  }

  const activeSettings = input.salonSettings || DEFAULT_SALON_SETTINGS;
  const nairobiNow = getNairobiNow();
  if (input.appointmentDate < nairobiNow.dateIso) {
    throw new Error('Please select today or a future date in Nairobi time (EAT).');
  }
  if (
    input.appointmentDate === nairobiNow.dateIso &&
    timeToMinutes(input.appointmentTime) <= nairobiNow.minutesFromMidnight
  ) {
    throw new Error('That time slot has already passed today. Please select an upcoming time.');
  }
  if (activeSettings.blockedDates.includes(input.appointmentDate)) {
    throw new Error('This date is currently closed. Please choose another available date.');
  }
  const dayKey = getWeekdayKey(input.appointmentDate);
  const dayHours = activeSettings.workingHours[dayKey];
  if (!dayHours || dayHours.closed) {
    throw new Error('The salon is closed on that day. Please select another date.');
  }

  const durationMinutes = Math.max(
    VALIDATION_BOUNDS.durationMin,
    Math.min(
      VALIDATION_BOUNDS.durationMax,
      Math.round(input.durationMinutes || activeSettings.defaultAppointmentDurationMinutes || 60)
    )
  );
  const endTime = computeEndTime(input.appointmentTime, durationMinutes);
  const openMins = timeToMinutes(dayHours.open);
  const closeMins = timeToMinutes(dayHours.close);
  const startMins = timeToMinutes(input.appointmentTime);
  if (startMins < openMins || startMins + durationMinutes > closeMins) {
    throw new Error(
      `This ${durationMinutes}-minute treatment (${input.appointmentTime} – ${endTime}) extends past our ${dayHours.close} closing time. Please select an earlier slot.`
    );
  }

  const bucketTimes = getSlotBucketTimes(input.appointmentTime, durationMinutes);
  const staffPool =
    input.preferredStaffId !== 'any'
      ? [input.preferredStaffId]
      : input.candidateStaffIds.length > 0
      ? input.candidateStaffIds
      : ['salon-desk'];

  let safeReferenceImageUrl = '';
  if (input.referenceImageUrl?.trim()) {
    safeReferenceImageUrl = validateExternalImageUrl(input.referenceImageUrl, 1200);
  }

  let committedSlotIds: string[] = [];
  const trackerId = await computeBookingTrackerId(referenceCode, customerPhone);

  try {
    await runTransaction(db, async (tx) => {
      // Read ALL candidate slot documents before making any writes
      const candidateChecks = await Promise.all(
        staffPool.map(async (staffId) => {
          const slotIds = bucketTimes.map((t) => buildSlotId(input.appointmentDate, t, staffId));
          const snaps = await Promise.all(
            slotIds.map((id) => tx.get(doc(db, 'availabilitySlots', id)))
          );
          const allFree = snaps.every((snap) => !snap.exists());
          return { staffId, slotIds, allFree };
        })
      );

      const availableMatch = candidateChecks.find((c) => c.allFree);
      if (!availableMatch) {
        throw new Error(
          `CONFLICT: The ${input.appointmentTime} – ${endTime} EAT time window is no longer available${
            input.preferredStaffId !== 'any' ? ` for ${input.preferredStaffName}` : ''
          }. Please pick another time slot.`
        );
      }

      committedSlotIds = availableMatch.slotIds;

      const bookingPayload: Record<string, unknown> = {
        id: bookingId,
        referenceCode,
        serviceId: input.serviceId,
        serviceName: input.serviceName.slice(0, 80),
        treatmentSummary: (treatmentSummary || input.serviceName).slice(
          0,
          VALIDATION_BOUNDS.treatmentSummaryMax
        ),
        priceDisplay: input.priceDisplay.slice(0, 80),
        serviceDetails: input.serviceDetails,
        appointmentDate: input.appointmentDate,
        appointmentTime: input.appointmentTime,
        durationMinutes,
        endTime,
        timezone: SALON_TIMEZONE,
        preferredStaffId: input.preferredStaffId,
        preferredStaffName: input.preferredStaffName.slice(0, 80),
        customerName,
        customerPhone,
        status: 'Pending',
        slotId: committedSlotIds[0],
        slotIds: committedSlotIds,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (typeof input.estimatedPriceKes === 'number' && input.estimatedPriceKes >= 0) {
        bookingPayload.estimatedPriceKes = input.estimatedPriceKes;
      }
      if (safeReferenceImageUrl) {
        bookingPayload.referenceImageUrl = safeReferenceImageUrl;
      }
      if (customerEmail) {
        bookingPayload.customerEmail = customerEmail;
      }
      if (notes) {
        bookingPayload.notes = notes;
      }

      tx.set(doc(db, 'bookings', bookingId), bookingPayload);

      const trackerPayload: Record<string, unknown> = {
        id: trackerId,
        bookingId,
        referenceCode,
        customerName,
        serviceName: input.serviceName.slice(0, 80),
        treatmentSummary: (treatmentSummary || input.serviceName).slice(
          0,
          VALIDATION_BOUNDS.treatmentSummaryMax
        ),
        priceDisplay: input.priceDisplay.slice(0, 80),
        appointmentDate: input.appointmentDate,
        appointmentTime: input.appointmentTime,
        durationMinutes,
        endTime,
        timezone: SALON_TIMEZONE,
        preferredStaffName: input.preferredStaffName.slice(0, 80),
        status: 'Pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      tx.set(doc(db, 'bookingTrackers', trackerId), trackerPayload);

      bucketTimes.forEach((bucketTime, idx) => {
        const sId = committedSlotIds[idx];
        tx.set(doc(db, 'availabilitySlots', sId), {
          id: sId,
          date: input.appointmentDate,
          time: bucketTime,
          staffId: availableMatch.staffId,
          bookingId,
          status: 'Pending',
          createdAt: serverTimestamp(),
        });
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('CONFLICT:')) {
      throw new Error(error.message.replace(/^CONFLICT:\s*/, ''));
    }
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      throw new Error(
        'That time window was just reserved by another guest. Please refresh and choose another available time.'
      );
    }
    handleFirestoreError(error, OperationType.WRITE, `bookings/${bookingId}`);
  }

  const businessWa = whatsappService.prepareBusinessBookingMessage({
    businessNumber: activeSettings.whatsappNumber || DEFAULT_SALON_SETTINGS.whatsappNumber,
    booking: {
      referenceCode,
      customerName,
      customerPhone,
      serviceName: input.serviceName,
      treatmentSummary,
      appointmentDate: input.appointmentDate,
      appointmentTime: input.appointmentTime,
    },
  });

  const whatsappMessage = decodeURIComponent(businessWa.url.split('?text=')[1] || '');

  let channels = {
    emailAdmin: 'not_configured',
    emailCustomer: 'not_configured',
    whatsappAdmin: 'click_to_chat',
  };

  try {
    const notifyRes = await fetch('/api/notifications/booking-created', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        referenceCode,
        serviceName: input.serviceName,
        treatmentSummary,
        appointmentDate: input.appointmentDate,
        appointmentTime: input.appointmentTime,
        customerName,
        customerPhone,
        customerEmail,
        businessWhatsAppNumber: activeSettings.whatsappNumber,
      }),
    });

    const contentType = notifyRes.headers.get('content-type') || '';
    if (notifyRes.ok && contentType.includes('application/json')) {
      const data = (await notifyRes.json()) as {
        channels?: typeof channels;
      };
      if (data?.channels) channels = data.channels;
    }
  } catch {
    // Zero-API fallback: booking is already saved in Firestore and triggers real-time admin alerts + WhatsApp handoff.
  }

  const createdBooking: BookingRecord = {
    id: bookingId,
    referenceCode,
    serviceId: input.serviceId,
    serviceName: input.serviceName.slice(0, 80),
    treatmentSummary: treatmentSummary || input.serviceName,
    estimatedPriceKes: input.estimatedPriceKes,
    priceDisplay: input.priceDisplay.slice(0, 80),
    serviceDetails: input.serviceDetails,
    referenceImageUrl: safeReferenceImageUrl || undefined,
    appointmentDate: input.appointmentDate,
    appointmentTime: input.appointmentTime,
    durationMinutes,
    endTime,
    timezone: SALON_TIMEZONE,
    preferredStaffId: input.preferredStaffId,
    preferredStaffName: input.preferredStaffName.slice(0, 80),
    customerName,
    customerPhone,
    customerEmail: customerEmail || undefined,
    notes: notes || undefined,
    status: 'Pending',
    slotId: committedSlotIds[0] || '',
    slotIds: committedSlotIds,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  return {
    booking: createdBooking,
    whatsappUrl: businessWa.url,
    whatsappMessage,
    channels,
  };
}

// --- Admin Operations ---

export async function initializeDefaultCatalogInFirestore(): Promise<void> {
  const batch = writeBatch(db);
  for (const service of DEFAULT_SERVICES) {
    batch.set(doc(db, 'services', service.id), {
      ...service,
      updatedAt: new Date().toISOString(),
    });
  }
  for (const member of DEFAULT_STAFF) {
    batch.set(doc(db, 'staff', member.id), {
      ...member,
      updatedAt: new Date().toISOString(),
    });
  }
  for (const item of DEFAULT_GALLERY) {
    batch.set(doc(db, 'gallery', item.id), {
      ...item,
      createdAt: new Date().toISOString(),
    });
  }
  batch.set(doc(db, 'salonSettings', 'config'), {
    ...DEFAULT_SALON_SETTINGS,
    updatedAt: new Date().toISOString(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'services/catalog');
  }
}

export async function fetchAllBookingsForAdmin(): Promise<BookingRecord[]> {
  const path = 'bookings';
  try {
    const q = query(collection(db, path), orderBy('appointmentDate', 'desc'), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as BookingRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeToAdminBookings(
  onData: (bookings: BookingRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'bookings';
  const q = query(collection(db, path), orderBy('appointmentDate', 'desc'), limit(250));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as BookingRecord));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (err) {
        if (onError) {
          onError(err instanceof Error ? err : new Error('Unable to sync bookings.'));
        }
      }
    }
  );
}

export function subscribeToBookingTrackerById(
  trackerId: string,
  onData: (tracker: BookingTrackerRecord | null) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `bookingTrackers/${trackerId}`;
  return onSnapshot(
    doc(db, 'bookingTrackers', trackerId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as BookingTrackerRecord) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (err) {
        if (onError) {
          onError(err instanceof Error ? err : new Error('Unable to check booking status.'));
        }
      }
    }
  );
}

export async function updateBookingStatusAsAdmin(params: {
  booking: BookingRecord;
  nextStatus: BookingStatus;
  newDate?: string;
  newTime?: string;
  durationMinutes?: number;
  assignedStaffId?: string;
  assignedStaffName?: string;
  candidateStaffIds?: string[];
  adminNotes?: string;
  salonSettings?: SalonSettings;
}): Promise<{ clientWhatsAppUrl: string; updatedBooking: BookingRecord }> {
  const {
    booking,
    nextStatus,
    newDate,
    newTime,
    assignedStaffId,
    assignedStaffName,
    candidateStaffIds = [],
    adminNotes,
    salonSettings = DEFAULT_SALON_SETTINGS,
  } = params;

  const targetDate = newDate || booking.appointmentDate;
  const targetTime = newTime || booking.appointmentTime;
  const durationMinutes = Math.max(
    VALIDATION_BOUNDS.durationMin,
    Math.min(
      VALIDATION_BOUNDS.durationMax,
      Math.round(
        params.durationMinutes ||
          booking.durationMinutes ||
          salonSettings.defaultAppointmentDurationMinutes ||
          60
      )
    )
  );
  const endTime = computeEndTime(targetTime, durationMinutes);
  const requestedStaffId = assignedStaffId || booking.assignedStaffId || booking.preferredStaffId;
  const requestedStaffName =
    assignedStaffName || booking.assignedStaffName || booking.preferredStaffName;

  const shouldReleaseSlot = nextStatus === 'Cancelled' || nextStatus === 'Rejected';
  const oldSlotIds =
    booking.slotIds && booking.slotIds.length > 0
      ? booking.slotIds
      : booking.slotId
      ? [booking.slotId]
      : [];

  const existingAllocatedStaffId = oldSlotIds[0]
    ? extractStaffIdFromSlotId(oldSlotIds[0])
    : '';
  const targetBucketTimes = getSlotBucketTimes(targetTime, durationMinutes);

  const staffPool =
    requestedStaffId && requestedStaffId !== 'any'
      ? [requestedStaffId]
      : Array.from(
          new Set(
            [
              existingAllocatedStaffId,
              ...candidateStaffIds,
              'salon-desk',
            ].filter(Boolean)
          )
        );

  const bookingRef = doc(db, 'bookings', booking.id);
  const trackerId = await computeBookingTrackerId(booking.referenceCode, booking.customerPhone);
  const trackerRef = doc(db, 'bookingTrackers', trackerId);
  let nextSlotIds: string[] = [];
  let recordedConfirmedAt: unknown = booking.confirmedAt;
  let recordedCancelledAt: unknown = booking.cancelledAt;

  try {
    await runTransaction(db, async (tx) => {
      const [bookingSnap, trackerSnap, ...oldSlotSnaps] = await Promise.all([
        tx.get(bookingRef),
        tx.get(trackerRef),
        ...oldSlotIds.map((id) => tx.get(doc(db, 'availabilitySlots', id))),
      ]);
      if (!bookingSnap.exists()) {
        throw new Error('Booking record could not be found.');
      }

      const existingBooking = bookingSnap.data() as BookingRecord;

      // Guard against duplicate accidental Confirm / Cancel when status & details are unchanged
      const hasScheduleOrStaffOrNotesChange =
        targetDate !== existingBooking.appointmentDate ||
        targetTime !== existingBooking.appointmentTime ||
        durationMinutes !== (existingBooking.durationMinutes || 60) ||
        (requestedStaffId && requestedStaffId !== 'any' && requestedStaffId !== existingBooking.assignedStaffId) ||
        (typeof adminNotes === 'string' && adminNotes.trim() !== (existingBooking.adminNotes || '').trim());

      if (
        (nextStatus === 'Confirmed' || nextStatus === 'Cancelled') &&
        existingBooking.status === nextStatus &&
        !hasScheduleOrStaffOrNotesChange
      ) {
        throw new Error(`DUPLICATE: This appointment is already ${nextStatus}.`);
      }

      let chosenStaffForSlots = '';
      if (!shouldReleaseSlot) {
        const candidateChecks = await Promise.all(
          staffPool.map(async (sId) => {
            const slotIds = targetBucketTimes.map((t) => buildSlotId(targetDate, t, sId));
            const snaps = await Promise.all(
              slotIds.map((id) => tx.get(doc(db, 'availabilitySlots', id)))
            );
            const allAvailableForThisBooking = snaps.every((snap) => {
              if (!snap.exists()) return true;
              const data = snap.data() as AvailabilitySlot;
              return data.bookingId === booking.id;
            });
            return { staffId: sId, slotIds, allFree: allAvailableForThisBooking };
          })
        );

        const match = candidateChecks.find((c) => c.allFree);
        if (!match) {
          throw new Error(
            `CONFLICT: ${
              requestedStaffId !== 'any' ? `${requestedStaffName} is` : 'All stylists are'
            } already booked during ${targetDate} ${targetTime} – ${endTime} EAT. Please choose another time or stylist.`
          );
        }
        chosenStaffForSlots = match.staffId;
        nextSlotIds = match.slotIds;
      } else {
        nextSlotIds = [];
      }

      // Delete old slots that are no longer needed
      oldSlotIds.forEach((oldId, idx) => {
        if (!nextSlotIds.includes(oldId) && oldSlotSnaps[idx]?.exists()) {
          const oldData = oldSlotSnaps[idx].data() as AvailabilitySlot;
          if (oldData.bookingId === booking.id) {
            tx.delete(doc(db, 'availabilitySlots', oldId));
          }
        }
      });

      // Write/update active reservation slots
      if (!shouldReleaseSlot) {
        const slotStatus: 'Pending' | 'Reserved' =
          nextStatus === 'Confirmed' || nextStatus === 'Completed' ? 'Reserved' : 'Pending';

        targetBucketTimes.forEach((bucketTime, idx) => {
          const slotId = nextSlotIds[idx];
          const wasAlreadyOwned = oldSlotIds.includes(slotId);
          if (wasAlreadyOwned) {
            const existingIdx = oldSlotIds.indexOf(slotId);
            if (oldSlotSnaps[existingIdx]?.exists()) {
              tx.update(doc(db, 'availabilitySlots', slotId), {
                status: slotStatus,
              });
              return;
            }
          }
          tx.set(doc(db, 'availabilitySlots', slotId), {
            id: slotId,
            date: targetDate,
            time: bucketTime,
            staffId: chosenStaffForSlots,
            bookingId: booking.id,
            status: slotStatus,
            createdAt: serverTimestamp(),
          });
        });
      }

      const updatePayload: Record<string, unknown> = {
        status: nextStatus,
        appointmentDate: targetDate,
        appointmentTime: targetTime,
        durationMinutes,
        endTime,
        timezone: SALON_TIMEZONE,
        slotId: nextSlotIds[0] || '',
        slotIds: nextSlotIds,
        updatedAt: serverTimestamp(),
      };

      if (requestedStaffId && requestedStaffId !== 'any') {
        updatePayload.assignedStaffId = requestedStaffId;
        updatePayload.assignedStaffName = requestedStaffName.slice(0, 80);
      }
      if (typeof adminNotes === 'string') {
        updatePayload.adminNotes = adminNotes.trim().slice(0, VALIDATION_BOUNDS.notesMax);
      }

      const nowIso = new Date().toISOString();
      if (nextStatus === 'Confirmed' && (existingBooking.status !== 'Confirmed' || !existingBooking.confirmedAt)) {
        updatePayload.confirmedAt = serverTimestamp();
        recordedConfirmedAt = nowIso;
      } else if (existingBooking.confirmedAt) {
        recordedConfirmedAt = existingBooking.confirmedAt;
      }

      if (nextStatus === 'Cancelled' && (existingBooking.status !== 'Cancelled' || !existingBooking.cancelledAt)) {
        updatePayload.cancelledAt = serverTimestamp();
        recordedCancelledAt = nowIso;
      } else if (existingBooking.cancelledAt) {
        recordedCancelledAt = existingBooking.cancelledAt;
      }

      tx.update(bookingRef, updatePayload);

      const trackerStatusPayload: Record<string, unknown> = {
        status: nextStatus,
        appointmentDate: targetDate,
        appointmentTime: targetTime,
        durationMinutes,
        endTime,
        timezone: SALON_TIMEZONE,
        updatedAt: serverTimestamp(),
      };
      if (requestedStaffId && requestedStaffId !== 'any') {
        trackerStatusPayload.assignedStaffName = requestedStaffName.slice(0, 80);
      }
      if (updatePayload.confirmedAt) {
        trackerStatusPayload.confirmedAt = updatePayload.confirmedAt;
      } else if (existingBooking.confirmedAt) {
        trackerStatusPayload.confirmedAt = existingBooking.confirmedAt;
      }
      if (updatePayload.cancelledAt) {
        trackerStatusPayload.cancelledAt = updatePayload.cancelledAt;
      } else if (existingBooking.cancelledAt) {
        trackerStatusPayload.cancelledAt = existingBooking.cancelledAt;
      }

      if (trackerSnap.exists()) {
        tx.update(trackerRef, trackerStatusPayload);
      } else {
        tx.set(trackerRef, {
          id: trackerId,
          bookingId: existingBooking.id,
          referenceCode: existingBooking.referenceCode,
          customerName: existingBooking.customerName.slice(0, VALIDATION_BOUNDS.customerNameMax),
          serviceName: existingBooking.serviceName.slice(0, 80),
          treatmentSummary: existingBooking.treatmentSummary.slice(
            0,
            VALIDATION_BOUNDS.treatmentSummaryMax
          ),
          priceDisplay: (existingBooking.priceDisplay || 'Price upon consultation').slice(0, 80),
          preferredStaffName: existingBooking.preferredStaffName.slice(0, 80),
          ...trackerStatusPayload,
          createdAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('CONFLICT:')) {
      throw new Error(error.message.replace(/^CONFLICT:\s*/, ''));
    }
    if (error instanceof Error && error.message.startsWith('DUPLICATE:')) {
      throw new Error(error.message.replace(/^DUPLICATE:\s*/, ''));
    }
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
  }

  const updatedBooking: BookingRecord = {
    ...booking,
    status: nextStatus,
    appointmentDate: targetDate,
    appointmentTime: targetTime,
    durationMinutes,
    endTime,
    timezone: SALON_TIMEZONE,
    slotId: nextSlotIds[0] || '',
    slotIds: nextSlotIds,
    ...(recordedConfirmedAt ? { confirmedAt: recordedConfirmedAt } : {}),
    ...(recordedCancelledAt ? { cancelledAt: recordedCancelledAt } : {}),
    ...(requestedStaffId && requestedStaffId !== 'any'
      ? { assignedStaffId: requestedStaffId, assignedStaffName: requestedStaffName.slice(0, 80) }
      : {}),
    ...(typeof adminNotes === 'string'
      ? { adminNotes: adminNotes.trim().slice(0, VALIDATION_BOUNDS.notesMax) }
      : {}),
  };

  const clientWa = whatsappService.prepareCustomerUpdateMessage({
    booking: updatedBooking,
    status: nextStatus,
    settings: salonSettings,
  });

  try {
    const idToken = await auth.currentUser?.getIdToken();
    if (idToken) {
      await fetch('/api/notifications/booking-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          referenceCode: booking.referenceCode,
          status: nextStatus,
          serviceName: booking.serviceName,
          appointmentDate: targetDate,
          appointmentTime: targetTime,
          customerName: booking.customerName,
          customerPhone: booking.customerPhone,
          customerEmail: booking.customerEmail || '',
          assignedStaffName: requestedStaffId !== 'any' ? requestedStaffName : '',
          adminNotes: '',
        }),
      });
    }
  } catch {
    // Non-blocking optional notification channels
  }

  return { clientWhatsAppUrl: clientWa.url, updatedBooking };
}

export async function saveBookingCalendarSyncMetadata(
  bookingId: string,
  meta: {
    googleCalendarEventId?: string;
    googleCalendarId?: string;
    googleCalendarSyncedAt?: string;
    googleCalendarSyncError?: string;
  }
): Promise<void> {
  const path = `bookings/${bookingId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof meta.googleCalendarEventId === 'string') {
      payload.googleCalendarEventId = meta.googleCalendarEventId.slice(0, 256);
    }
    if (typeof meta.googleCalendarId === 'string') {
      payload.googleCalendarId = meta.googleCalendarId.slice(0, 256);
    }
    if (typeof meta.googleCalendarSyncedAt === 'string') {
      payload.googleCalendarSyncedAt = meta.googleCalendarSyncedAt.slice(0, 64);
    }
    if (typeof meta.googleCalendarSyncError === 'string') {
      payload.googleCalendarSyncError = meta.googleCalendarSyncError.slice(0, 300);
    }
    await updateDoc(doc(db, 'bookings', bookingId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveServiceAsAdmin(service: ServiceCategory): Promise<void> {
  const path = `services/${service.id}`;
  try {
    await setDoc(doc(db, 'services', service.id), {
      ...service,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveStaffAsAdmin(member: StaffMember): Promise<void> {
  const path = `staff/${member.id}`;
  const safeAvatar = member.avatarUrl?.trim()
    ? validateExternalImageUrl(member.avatarUrl, 1000)
    : '/images/hero_sheeglam_salon_1797091488524.jpg';
  try {
    await setDoc(doc(db, 'staff', member.id), {
      ...member,
      avatarUrl: safeAvatar,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStaffAsAdmin(staffId: string): Promise<void> {
  const path = `staff/${staffId}`;
  try {
    await deleteDoc(doc(db, 'staff', staffId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveGalleryItemAsAdmin(item: GalleryItem): Promise<void> {
  const path = `gallery/${item.id}`;
  const safeImageUrl = validateExternalImageUrl(item.imageUrl, 1000);
  if (!safeImageUrl) {
    throw new Error('Please provide a valid main image URL.');
  }
  const safeBeforeUrl = item.beforeImageUrl?.trim()
    ? validateExternalImageUrl(item.beforeImageUrl, 1000)
    : '';
  const payload: Record<string, unknown> = {
    ...item,
    imageUrl: safeImageUrl,
    createdAt: item.createdAt || new Date().toISOString(),
  };
  if (safeBeforeUrl) {
    payload.beforeImageUrl = safeBeforeUrl;
  } else {
    delete payload.beforeImageUrl;
  }
  try {
    await setDoc(doc(db, 'gallery', item.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteGalleryItemAsAdmin(itemId: string): Promise<void> {
  const path = `gallery/${itemId}`;
  try {
    await deleteDoc(doc(db, 'gallery', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSalonSettingsAsAdmin(settings: SalonSettings): Promise<void> {
  const path = 'salonSettings/config';
  try {
    await setDoc(doc(db, 'salonSettings', 'config'), {
      ...settings,
      timezone: SALON_TIMEZONE,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
