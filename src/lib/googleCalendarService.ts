import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { BookingRecord, SALON_TIMEZONE, SalonSettings } from '../types/salon';
import { auth } from './firebase';
import { computeEndTime } from './timeUtils';

export const GOOGLE_CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.calendars',
  'https://www.googleapis.com/auth/calendar.events',
] as const;

export interface GoogleCalendarSummary {
  id: string;
  summary: string;
  timeZone?: string;
  primary?: boolean;
  accessRole?: string;
}

// Strict in-memory token cache (never stored in localStorage or sessionStorage)
let cachedCalendarAccessToken: string | null = null;
let cachedTokenExpiresAtMs = 0;

export function clearCalendarAccessToken(): void {
  cachedCalendarAccessToken = null;
  cachedTokenExpiresAtMs = 0;
}

export function getCalendarAccessToken(): string | null {
  if (!cachedCalendarAccessToken) return null;
  if (Date.now() >= cachedTokenExpiresAtMs) {
    clearCalendarAccessToken();
    return null;
  }
  return cachedCalendarAccessToken;
}

export function hasCalendarAccessToken(): boolean {
  return Boolean(getCalendarAccessToken());
}

/**
 * Triggers interactive Google Sign-In popup requesting minimal Google Calendar scopes.
 * Caches the resulting OAuth access token strictly in JS memory.
 */
export async function authorizeGoogleCalendar(): Promise<string> {
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_CALENDAR_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'consent',
    include_granted_scopes: 'true',
  });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error(
      'Google did not return a Calendar access token. Please allow Google Calendar permissions and try again.'
    );
  }

  cachedCalendarAccessToken = credential.accessToken;
  // Google OAuth access tokens typically last 60 minutes; refresh after 50 minutes
  cachedTokenExpiresAtMs = Date.now() + 50 * 60 * 1000;
  return cachedCalendarAccessToken;
}

async function calendarFetch<T>(
  path: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(`https://www.googleapis.com/calendar/v3${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });

  if (res.status === 401 || res.status === 403) {
    if (res.status === 401) {
      clearCalendarAccessToken();
    }
    const errBody = await res.json().catch(() => ({}));
    const msg =
      (errBody as { error?: { message?: string } })?.error?.message ||
      'Google Calendar authorization expired or missing permissions. Please click "Connect Google Calendar" again.';
    throw new Error(msg);
  }

  if (res.status === 204) {
    return {} as T;
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const msg =
      (errBody as { error?: { message?: string } })?.error?.message ||
      `Google Calendar request failed (${res.status}).`;
    throw new Error(msg);
  }

  return (await res.json()) as T;
}

export async function listUserCalendars(
  accessToken: string
): Promise<GoogleCalendarSummary[]> {
  const data = await calendarFetch<{
    items?: Array<{
      id: string;
      summary?: string;
      timeZone?: string;
      primary?: boolean;
      accessRole?: string;
    }>;
  }>('/users/me/calendarList?minAccessRole=writer', accessToken);

  return (data.items || []).map((item) => ({
    id: item.id,
    summary: item.summary || item.id,
    timeZone: item.timeZone,
    primary: item.primary,
    accessRole: item.accessRole,
  }));
}

export async function createDedicatedSheeGlamCalendar(
  accessToken: string,
  summary = 'SheeGlam Appointments'
): Promise<GoogleCalendarSummary> {
  const created = await calendarFetch<{
    id: string;
    summary: string;
    timeZone?: string;
  }>('/calendars', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      summary: summary.trim() || 'SheeGlam Appointments',
      description:
        'Dedicated salon booking calendar for SheeGlam Hair & Beauty Parlour, Boon Apartments, TRM Drive, Roysambu, Nairobi.',
      timeZone: SALON_TIMEZONE,
    }),
  });

  return {
    id: created.id,
    summary: created.summary,
    timeZone: created.timeZone || SALON_TIMEZONE,
    accessRole: 'owner',
  };
}

function buildCalendarEventPayload(
  booking: BookingRecord,
  settings: SalonSettings
) {
  const duration = booking.durationMinutes || settings.defaultAppointmentDurationMinutes || 60;
  const endHm = booking.endTime || computeEndTime(booking.appointmentTime, duration);
  const staffName =
    booking.assignedStaffName ||
    (booking.preferredStaffName && !booking.preferredStaffName.startsWith('No Preference')
      ? booking.preferredStaffName
      : 'Any Available Stylist');

  const descriptionLines = [
    `Booking Reference: ${booking.referenceCode}`,
    `Customer: ${booking.customerName}`,
    `Phone: ${booking.customerPhone}`,
    ...(booking.customerEmail ? [`Email: ${booking.customerEmail}`] : []),
    `Service: ${booking.serviceName}`,
    `Treatment: ${booking.treatmentSummary}`,
    `Duration: ${duration} minutes`,
    `Stylist: ${staffName}`,
    `Estimated Rate: ${booking.priceDisplay}`,
    `Status: ${booking.status}`,
    ...(booking.notes ? [`Client Notes: ${booking.notes}`] : []),
  ];

  return {
    summary: `SheeGlam: ${booking.serviceName} — ${booking.customerName} (${booking.referenceCode})`,
    location:
      settings.address ||
      'Boon Apartments, TRM Drive, Opposite TRM, beside TRM Car Yard, Roysambu, Nairobi, Kenya',
    description: descriptionLines.join('\n'),
    start: {
      dateTime: `${booking.appointmentDate}T${booking.appointmentTime}:00+03:00`,
      timeZone: SALON_TIMEZONE,
    },
    end: {
      dateTime: `${booking.appointmentDate}T${endHm}:00+03:00`,
      timeZone: SALON_TIMEZONE,
    },
    status:
      booking.status === 'Cancelled' || booking.status === 'Rejected'
        ? 'cancelled'
        : 'confirmed',
  };
}

export async function upsertBookingCalendarEvent(params: {
  accessToken: string;
  calendarId: string;
  booking: BookingRecord;
  settings: SalonSettings;
}): Promise<{ eventId: string; htmlLink?: string }> {
  const { accessToken, calendarId, booking, settings } = params;
  const targetCalId = calendarId || 'primary';
  const payload = buildCalendarEventPayload(booking, settings);

  if (
    booking.googleCalendarEventId &&
    (!booking.googleCalendarId || booking.googleCalendarId === targetCalId)
  ) {
    try {
      const updated = await calendarFetch<{ id: string; htmlLink?: string }>(
        `/calendars/${encodeURIComponent(targetCalId)}/events/${encodeURIComponent(
          booking.googleCalendarEventId
        )}`,
        accessToken,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      );
      return { eventId: updated.id, htmlLink: updated.htmlLink };
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (!msg.includes('404') && !msg.includes('not found') && !msg.includes('deleted')) {
        throw err;
      }
      // Fall through to create a new event if the previous one was deleted externally
    }
  }

  const created = await calendarFetch<{ id: string; htmlLink?: string }>(
    `/calendars/${encodeURIComponent(targetCalId)}/events`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return { eventId: created.id, htmlLink: created.htmlLink };
}

export async function deleteBookingCalendarEvent(params: {
  accessToken: string;
  calendarId: string;
  eventId: string;
}): Promise<void> {
  const { accessToken, calendarId, eventId } = params;
  if (!eventId) return;
  const targetCalId = calendarId || 'primary';

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      targetCalId
    )}/events/${encodeURIComponent(eventId)}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (res.status === 404 || res.status === 410 || res.status === 204 || res.ok) {
    return;
  }

  if (res.status === 401) {
    clearCalendarAccessToken();
  }

  const errBody = await res.json().catch(() => ({}));
  throw new Error(
    (errBody as { error?: { message?: string } })?.error?.message ||
      `Unable to remove Google Calendar event (${res.status}).`
  );
}
