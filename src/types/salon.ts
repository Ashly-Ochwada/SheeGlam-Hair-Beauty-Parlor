export type ServiceId =
  | 'hair'
  | 'nails'
  | 'lashes'
  | 'waxing'
  | 'massage'
  | 'dreadlocks'
  | 'facials'
  | 'makeup';

export type BookingStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Completed'
  | 'Cancelled'
  | 'Rejected';

export const GALLERY_CATEGORIES = [
  'Hairstyles',
  'Braids',
  'Hair installations',
  'Dreadlocks',
  'Nail designs',
  'Pedicures',
  'Cluster lashes',
  'Individual lashes',
  'Makeup',
  'Facials',
  'Waxing',
  'Massage',
] as const;

export type GalleryCategory = (typeof GALLERY_CATEGORIES)[number];

export const SALON_TIMEZONE = 'Africa/Nairobi';

export interface TreatmentOption {
  id: string;
  name: string;
  group?: string;
  durationMinutes?: number;
  priceKes?: number | null;
  priceLabel?: string;
  description?: string;
}

export interface ServiceCategory {
  id: string;
  slug: string;
  code: string;
  name: string;
  tagline: string;
  description: string;
  coverImage: string;
  isActive: boolean;
  displayOrder: number;
  defaultDurationMinutes?: number;
  treatments: TreatmentOption[];
  updatedAt?: string;
}

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  specialties: string[];
  bio: string;
  avatarUrl: string;
  isActive: boolean;
  updatedAt?: string;
}

export interface GalleryItem {
  id: string;
  title: string;
  category: GalleryCategory;
  imageUrl: string;
  beforeImageUrl?: string;
  caption?: string;
  isPlaceholder: boolean;
  featured: boolean;
  createdAt?: string;
}

export type DayKey =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

export interface DayHours {
  open: string;
  close: string;
  closed: boolean;
}

export interface SalonSettings {
  workingHours: Record<DayKey, DayHours>;
  slotIntervalMinutes: number;
  defaultAppointmentDurationMinutes?: number;
  timezone?: string;
  blockedDates: string[];
  promoTitle: string;
  promoText: string;
  promoActive: boolean;
  whatsappNumber: string;
  phoneDisplay: string;
  address: string;
  instagramUrl: string;
  tiktokUrl: string;
  facebookUrl?: string;
  requireManualApproval?: boolean;
  bookingConfirmationNotice?: string;
  googleCalendarId?: string;
  googleCalendarName?: string;
  autoSyncGoogleCalendar?: boolean;
  updatedAt?: string;
}

export interface ServiceBookingDetails {
  // Hair
  hairstyleDescription?: string;
  hairLength?: string;
  hairCondition?: string;
  bringingOwnExtensions?: string;
  // Nails
  nailServiceType?: string;
  nailOtherDescription?: string;
  nailDesignStyle?: string;
  // Lashes
  lashClusterSet?: string;
  lashColoredAddon?: boolean;
  lashVisitType?: 'New installation' | 'Refill';
  // Makeup
  makeupOption?: string;
  makeupLookDescription?: string;
  // Waxing
  waxingAreas?: string[];
  // Massage
  massageTreatment?: string;
  massageDuration?: string;
  // Dreadlocks
  dreadlockNeed?: string;
  dreadlockDescription?: string;
  // Facials
  facialTreatment?: string;
  facialPreferences?: string;
}

export interface BookingRecord {
  id: string;
  referenceCode: string;
  serviceId: string;
  serviceName: string;
  treatmentSummary: string;
  estimatedPriceKes?: number | null;
  priceDisplay: string;
  serviceDetails: ServiceBookingDetails;
  referenceImageUrl?: string;
  appointmentDate: string;
  appointmentTime: string;
  durationMinutes?: number;
  endTime?: string;
  timezone?: string;
  preferredStaffId: string;
  preferredStaffName: string;
  assignedStaffId?: string;
  assignedStaffName?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  notes?: string;
  status: BookingStatus;
  adminNotes?: string;
  slotId: string;
  slotIds?: string[];
  googleCalendarEventId?: string;
  googleCalendarId?: string;
  googleCalendarSyncedAt?: string;
  googleCalendarSyncError?: string;
  confirmedAt?: unknown;
  cancelledAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BookingTrackerRecord {
  id: string;
  bookingId: string;
  referenceCode: string;
  customerName: string;
  serviceName: string;
  treatmentSummary: string;
  priceDisplay?: string;
  appointmentDate: string;
  appointmentTime: string;
  durationMinutes?: number;
  endTime?: string;
  timezone?: string;
  preferredStaffName: string;
  assignedStaffName?: string;
  status: BookingStatus;
  confirmedAt?: unknown;
  cancelledAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AvailabilitySlot {
  id: string;
  date: string;
  time: string;
  staffId: string;
  bookingId: string;
  status: 'Pending' | 'Reserved';
}

export const VALIDATION_BOUNDS = {
  idRegex: /^[a-zA-Z0-9_-]+$/,
  dateRegex: /^\d{4}-\d{2}-\d{2}$/,
  timeRegex: /^\d{2}:\d{2}$/,
  phoneRegex: /^[0-9+\-\s()]{7,20}$/,
  customerNameMax: 100,
  customerPhoneMax: 20,
  customerEmailMax: 120,
  notesMax: 600,
  treatmentSummaryMax: 300,
  serviceDescMax: 1000,
  durationMin: 15,
  durationMax: 480,
};

export const NAIL_SERVICE_OPTIONS = [
  'Gel',
  'Tips and Gel',
  'Builder Gel',
  'Builder Gel with Tips',
  'Gum Gel',
  'Gum Gel with Tips',
  'Pedicure',
  'Manicure',
  'Nail Art',
  'Other',
] as const;

export const NAIL_DESIGN_STYLES = [
  'Simple design',
  'French tips',
  'Nail art',
  'Custom design',
] as const;

export const WAXING_AREAS = [
  'Under arms',
  'Brazilian',
  'Bikini',
  'Tummy',
  'Full legs',
  'Chin',
  'Underarms (Men)',
  'Manzilian',
  'Chest',
  'Tummy (Men)',
  'Full hands (Men)',
  'Half hands (Men)',
  'Full legs (Men)',
  'Half legs (Men)',
  'Full Vajacial Treatment',
  'Mini Vajacial',
] as const;

export const DREADLOCK_NEEDS = [
  'Artificial Dreadlock Installation',
  'Wash & Retwisting',
  'Loc Styling & Updos',
  'Maintenance & Repair',
  'Detox',
  'Other',
] as const;

export const FACIAL_TREATMENTS = [
  'Facial',
  'Facial (Garnier)',
  'Facial (CeraVe)',
  'Deep Cleansing Facial',
] as const;

export const HERO_IMAGE_PATH = '/images/hero_editorial_beauty_1797110652945.jpg';
export const STUDIO_INTERIOR_IMAGE_PATH = '/images/hero_sheeglam_salon_1797091488524.jpg';
export const LOGO_IMAGE_PATH = '/images/SHEEGLAM_logo_noBG_50bb9d6f.png';

