import { DayKey, SALON_TIMEZONE, SalonSettings, ServiceCategory, VALIDATION_BOUNDS } from '../types/salon';

const WEEKDAY_KEYS_UTC: DayKey[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

export interface NairobiNow {
  dateIso: string;
  timeHm: string;
  minutesFromMidnight: number;
}

/**
 * Returns the current date and time in Africa/Nairobi regardless of the user's device timezone.
 */
export function getNairobiNow(now: Date = new Date()): NairobiNow {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: SALON_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  const hourNum = Number(map.hour === '24' ? '0' : map.hour || '0');
  const minNum = Number(map.minute || '0');
  const dateIso = `${map.year}-${map.month}-${map.day}`;
  const timeHm = `${String(hourNum).padStart(2, '0')}:${String(minNum).padStart(2, '0')}`;

  return {
    dateIso,
    timeHm,
    minutesFromMidnight: hourNum * 60 + minNum,
  };
}

export function addDaysIso(dateIso: string, deltaDays: number): string {
  if (!VALIDATION_BOUNDS.dateRegex.test(dateIso)) return dateIso;
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function getWeekdayKey(dateIso: string): DayKey {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return WEEKDAY_KEYS_UTC[dt.getUTCDay()];
}

export function formatReadableDate(dateIso: string): string {
  if (!VALIDATION_BOUNDS.dateRegex.test(dateIso)) return dateIso;
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return dt.toLocaleDateString('en-KE', {
    timeZone: SALON_TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function timeToMinutes(hm: string): number {
  const [h, m] = hm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function computeEndTime(startHm: string, durationMinutes: number): string {
  const safeDuration = Math.max(15, Math.min(VALIDATION_BOUNDS.durationMax, durationMinutes || 60));
  return minutesToTime(timeToMinutes(startHm) + safeDuration);
}

/**
 * Generates canonical 30-minute availability bucket times (HH:MM) overlapping [startHm, startHm + durationMinutes).
 * Capped at 8 buckets (4 hours) to stay well within Firestore transactional security-rule read limits.
 */
export function getSlotBucketTimes(
  startHm: string,
  durationMinutes: number,
  maxBuckets = 8
): string[] {
  const startMins = timeToMinutes(startHm);
  const safeDuration = Math.max(15, Math.min(VALIDATION_BOUNDS.durationMax, durationMinutes || 60));
  const endMins = startMins + safeDuration;
  const firstBucket = Math.floor(startMins / 30) * 30;
  const buckets: string[] = [];

  for (let m = firstBucket; m < endMins && buckets.length < maxBuckets; m += 30) {
    if (m >= 24 * 60) break;
    buckets.push(minutesToTime(m));
  }

  if (buckets.length === 0) {
    buckets.push(startHm);
  }
  return buckets;
}

export function resolveBookingDurationMinutes(
  service?: ServiceCategory,
  treatmentNameOrId?: string,
  settings?: SalonSettings
): number {
  if (service && treatmentNameOrId) {
    const normalized = treatmentNameOrId.trim().toLowerCase();
    const matched = service.treatments.find(
      (t) =>
        t.id.toLowerCase() === normalized ||
        t.name.toLowerCase() === normalized
    );
    if (matched?.durationMinutes && matched.durationMinutes >= VALIDATION_BOUNDS.durationMin) {
      return Math.min(VALIDATION_BOUNDS.durationMax, matched.durationMinutes);
    }
  }
  if (service?.defaultDurationMinutes && service.defaultDurationMinutes >= VALIDATION_BOUNDS.durationMin) {
    return Math.min(VALIDATION_BOUNDS.durationMax, service.defaultDurationMinutes);
  }
  if (
    settings?.defaultAppointmentDurationMinutes &&
    settings.defaultAppointmentDurationMinutes >= VALIDATION_BOUNDS.durationMin
  ) {
    return Math.min(VALIDATION_BOUNDS.durationMax, settings.defaultAppointmentDurationMinutes);
  }
  return 60;
}

export function formatDurationLabel(minutes?: number): string {
  const mins = minutes || 60;
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (rem === 0) return `${hrs} hr${hrs > 1 ? 's' : ''}`;
  return `${hrs} hr${hrs > 1 ? 's' : ''} ${rem} min`;
}

export function formatTimestampNairobi(value: unknown): string {
  if (!value) return '';
  let date: Date | null = null;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  } else if (typeof value === 'object' && value !== null) {
    const maybeTs = value as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      date = maybeTs.toDate();
    } else if (typeof maybeTs.seconds === 'number') {
      date = new Date(maybeTs.seconds * 1000);
    }
  }
  if (!date || Number.isNaN(date.getTime())) return '';
  return `${date.toLocaleString('en-KE', {
    timeZone: SALON_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })} EAT`;
}
