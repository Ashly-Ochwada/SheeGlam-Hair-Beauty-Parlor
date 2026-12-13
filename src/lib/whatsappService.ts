import { BookingRecord, BookingStatus, SalonSettings } from '../types/salon';
import { formatDurationLabel, formatReadableDate } from './timeUtils';

export function normalizeKenyaPhone(rawPhone: string): string {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length === 10) {
    return `254${digits.slice(1)}`;
  }
  if (digits.startsWith('254')) return digits;
  if (digits.length === 9 && (digits.startsWith('7') || digits.startsWith('1'))) {
    return `254${digits}`;
  }
  return digits;
}

export function buildWhatsAppClickToChatUrl(rawPhone: string, message: string): string {
  const digits = normalizeKenyaPhone(rawPhone);
  if (!digits) return '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/**
 * Formats the exact customer-to-salon WhatsApp booking notification message required on submission.
 */
export function formatNewBookingWhatsAppMessage(params: {
  referenceCode: string;
  customerName: string;
  customerPhone: string;
  serviceName: string;
  treatmentSummary?: string;
  appointmentDate: string;
  appointmentTime: string;
  status?: string;
}): string {
  const serviceLabel =
    params.treatmentSummary &&
    params.treatmentSummary.trim().toLowerCase() !== params.serviceName.trim().toLowerCase()
      ? `${params.serviceName} (${params.treatmentSummary})`
      : params.serviceName;

  return [
    'NEW SHEEGLAM BOOKING',
    '',
    `Booking reference: ${params.referenceCode}`,
    `Customer: ${params.customerName}`,
    `Phone: ${params.customerPhone}`,
    `Service: ${serviceLabel}`,
    `Date: ${params.appointmentDate}`,
    `Time: ${params.appointmentTime}`,
    `Status: ${(params.status || 'PENDING').toUpperCase()}`,
    '',
    'Please review this appointment.',
  ].join('\n');
}

/**
 * Formats a manual WhatsApp Click-to-Chat message for Admin -> Customer communication.
 * Includes reference, service, appointment date/time, salon location, and SheeGlam contact info.
 */
export function formatCustomerStatusWhatsAppMessage(params: {
  booking: Pick<
    BookingRecord,
    | 'referenceCode'
    | 'customerName'
    | 'serviceName'
    | 'treatmentSummary'
    | 'appointmentDate'
    | 'appointmentTime'
    | 'durationMinutes'
    | 'assignedStaffName'
    | 'preferredStaffName'
  >;
  status: BookingStatus;
  settings: Pick<SalonSettings, 'address' | 'phoneDisplay'>;
}): string {
  const { booking, status, settings } = params;
  const readableDate = formatReadableDate(booking.appointmentDate);
  const staffLine =
    booking.assignedStaffName ||
    (booking.preferredStaffName && !booking.preferredStaffName.startsWith('No Preference')
      ? booking.preferredStaffName
      : '');
  const durationNote = booking.durationMinutes
    ? ` (${formatDurationLabel(booking.durationMinutes)})`
    : '';
  const location =
    settings.address ||
    'Boon Apartments, TRM Drive, Opposite TRM, beside TRM Car Yard, Roysambu, Nairobi';
  const contact = settings.phoneDisplay || '0712 020 151';

  if (status === 'Confirmed') {
    return [
      `Hello ${booking.customerName}! Your appointment at SheeGlam Hair & Beauty Parlour is CONFIRMED.`,
      '',
      `Booking reference: ${booking.referenceCode}`,
      `Service: ${booking.serviceName} — ${booking.treatmentSummary}`,
      `Date: ${readableDate} (${booking.appointmentDate})`,
      `Time: ${booking.appointmentTime} EAT${durationNote}`,
      ...(staffLine ? [`Stylist: ${staffLine}`] : []),
      `Location: ${location}`,
      `Contact: ${contact}`,
      '',
      'We Style While You Smile!',
    ].join('\n');
  }

  return [
    `Hello ${booking.customerName}, this is an update regarding your SheeGlam Hair & Beauty Parlour appointment.`,
    '',
    `Booking reference: ${booking.referenceCode}`,
    `Service: ${booking.serviceName} — ${booking.treatmentSummary}`,
    `Requested Date & Time: ${readableDate} at ${booking.appointmentTime} EAT`,
    `Status: ${status.toUpperCase()}`,
    `Location: ${location}`,
    `Contact: ${contact}`,
  ].join('\n');
}

export interface WhatsAppDeliveryResult {
  mode: 'click_to_chat' | 'cloud_api';
  url: string;
  sentAutomatically: boolean;
}

export interface WhatsAppServiceProvider {
  prepareBusinessBookingMessage: (params: {
    businessNumber: string;
    booking: {
      referenceCode: string;
      customerName: string;
      customerPhone: string;
      serviceName: string;
      treatmentSummary?: string;
      appointmentDate: string;
      appointmentTime: string;
    };
  }) => WhatsAppDeliveryResult;
  prepareCustomerUpdateMessage: (params: {
    booking: BookingRecord;
    status: BookingStatus;
    settings: SalonSettings;
  }) => WhatsAppDeliveryResult;
}

/**
 * Click-to-Chat adapter (opens pre-filled wa.me link manually; does NOT auto-send).
 * Designed so an official WhatsApp Business Platform API adapter can replace/augment this later.
 */
export const whatsappService: WhatsAppServiceProvider = {
  prepareBusinessBookingMessage({ businessNumber, booking }) {
    const text = formatNewBookingWhatsAppMessage({ ...booking, status: 'PENDING' });
    return {
      mode: 'click_to_chat',
      url: buildWhatsAppClickToChatUrl(businessNumber || '254712020151', text),
      sentAutomatically: false,
    };
  },
  prepareCustomerUpdateMessage({ booking, status, settings }) {
    const text = formatCustomerStatusWhatsAppMessage({ booking, status, settings });
    return {
      mode: 'click_to_chat',
      url: buildWhatsAppClickToChatUrl(booking.customerPhone, text),
      sentAutomatically: false,
    };
  },
};
