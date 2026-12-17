import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  List,
  Loader2,
  LogOut,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { PageMeta } from '../components/PageMeta';
import { SafeImage } from '../components/SafeImage';
import { useSalon } from '../context/SalonContext';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/firebase';
import {
  deleteGalleryItemAsAdmin,
  deleteStaffAsAdmin,
  fetchAllBookingsForAdmin,
  initializeDefaultCatalogInFirestore,
  makeSafeId,
  saveBookingCalendarSyncMetadata,
  saveGalleryItemAsAdmin,
  saveSalonSettingsAsAdmin,
  saveServiceAsAdmin,
  saveStaffAsAdmin,
  subscribeToAdminBookings,
  updateBookingStatusAsAdmin,
  validateExternalImageUrl,
} from '../lib/salonService';
import {
  createDedicatedSheeGlamCalendar,
  deleteBookingCalendarEvent,
  getCalendarAccessToken,
  GoogleCalendarSummary,
  listUserCalendars,
  upsertBookingCalendarEvent,
} from '../lib/googleCalendarService';
import {
  addDaysIso,
  computeEndTime,
  formatDurationLabel,
  formatTimestampNairobi,
  getNairobiNow,
  timeToMinutes,
} from '../lib/timeUtils';
import { normalizeKenyaPhone, whatsappService } from '../lib/whatsappService';
import {
  BookingRecord,
  BookingStatus,
  DayKey,
  GALLERY_CATEGORIES,
  GalleryCategory,
  GalleryItem,
  SALON_TIMEZONE,
  SalonSettings,
  ServiceCategory,
  StaffMember,
} from '../types/salon';

type AdminTab =
  | 'bookings'
  | 'customers'
  | 'services'
  | 'gallery'
  | 'staff'
  | 'schedule'
  | 'integrations';
type BookingPeriod = 'all' | 'daily' | 'weekly' | 'monthly';

interface PendingCalendarSyncAction {
  booking: BookingRecord;
  nextStatus: BookingStatus;
  rescheduleDate: string;
  rescheduleTime: string;
  durationMinutes: number;
  assignedStaffId: string;
  assignedStaffName: string;
  adminNotes: string;
  calendarAction: 'upsert' | 'delete';
}

const STATUS_BADGE_STYLES: Record<BookingStatus, string> = {
  Pending: 'text-amber-800 border-amber-300 bg-amber-50',
  Confirmed: 'text-emerald-800 border-emerald-300 bg-emerald-50',
  Completed: 'text-sky-800 border-sky-300 bg-sky-50',
  Cancelled: 'text-neutral-700 border-neutral-300 bg-neutral-100',
  Rejected: 'text-[#B80D4F] border-[#FF2D7A]/40 bg-[#FFF3F7]',
};

const DAY_ORDER: { key: DayKey; label: string }[] = [
  { key: 'monday', label: 'Monday' },
  { key: 'tuesday', label: 'Tuesday' },
  { key: 'wednesday', label: 'Wednesday' },
  { key: 'thursday', label: 'Thursday' },
  { key: 'friday', label: 'Friday' },
  { key: 'saturday', label: 'Saturday' },
  { key: 'sunday', label: 'Sunday' },
];

export function AdminDashboardPage() {
  const {
    user,
    authReady,
    isAdmin,
    authError,
    signInAdmin,
    signOutAdmin,
    services,
    staff,
    gallery,
    settings,
    fromDatabase,
    refreshCatalog,
    calendarConnected,
    calendarConnecting,
    connectGoogleCalendar,
    disconnectGoogleCalendar,
    pendingBookingsCount,
    latestNewBooking,
    dismissNewBookingAlert,
    browserNotifyPermission,
    requestBrowserNotifications,
    soundAlertsEnabled,
    toggleSoundAlerts,
  } = useSalon();

  const [activeTab, setActiveTab] = useState<AdminTab>('bookings');
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Bookings filters & views
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [statusFilter, setStatusFilter] = useState<'All' | BookingStatus>('All');
  const [periodFilter, setPeriodFilter] = useState<BookingPeriod>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [serviceFilter, setServiceFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [editDurationMinutes, setEditDurationMinutes] = useState<number>(60);
  const [assignedStaffId, setAssignedStaffId] = useState('any');
  const [adminNotes, setAdminNotes] = useState('');
  const [savingBooking, setSavingBooking] = useState(false);
  const [latestClientWaUrl, setLatestClientWaUrl] = useState<string | null>(null);

  // Google Calendar admin state
  const [userCalendars, setUserCalendars] = useState<GoogleCalendarSummary[]>([]);
  const [loadingCalendars, setLoadingCalendars] = useState(false);
  const [creatingCalendar, setCreatingCalendar] = useState(false);
  const [newCalendarName, setNewCalendarName] = useState('SheeGlam Appointments');
  const [pendingCalendarDialog, setPendingCalendarDialog] =
    useState<PendingCalendarSyncAction | null>(null);

  const [seedingCatalog, setSeedingCatalog] = useState(false);

  // Services editor state
  const [editingServiceId, setEditingServiceId] = useState<string>('hair');
  const [draftService, setDraftService] = useState<ServiceCategory | null>(null);
  const [newTreatmentName, setNewTreatmentName] = useState('');
  const [newTreatmentPrice, setNewTreatmentPrice] = useState('');
  const [newTreatmentDuration, setNewTreatmentDuration] = useState('60');
  const [savingService, setSavingService] = useState(false);

  // Gallery editor state
  const [editingGalleryId, setEditingGalleryId] = useState<string | null>(null);
  const [galTitle, setGalTitle] = useState('');
  const [galCategory, setGalCategory] = useState<GalleryCategory>('Braids');
  const [galCaption, setGalCaption] = useState('');
  const [galImageUrl, setGalImageUrl] = useState('');
  const [galBeforeUrl, setGalBeforeUrl] = useState('');
  const [galFeatured, setGalFeatured] = useState(true);
  const [galIsPlaceholder, setGalIsPlaceholder] = useState(false);
  const [savingGal, setSavingGal] = useState(false);

  // Staff editor state
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState('');
  const [staffBio, setStaffBio] = useState('');
  const [staffSpecialties, setStaffSpecialties] = useState<string[]>(['hair']);
  const [staffAvatar, setStaffAvatar] = useState(
    '/images/hero_editorial_beauty_1797110652945.jpg'
  );
  const [savingStaff, setSavingStaff] = useState(false);

  // Schedule & settings editor state
  const [draftSettings, setDraftSettings] = useState<SalonSettings>(settings);
  const [newBlockedDate, setNewBlockedDate] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  const [integrationStatus, setIntegrationStatus] = useState<{
    emailConfigured: boolean;
    adminAlertEmailConfigured: boolean;
    whatsappApiConfigured: boolean;
    salonWhatsAppNumber: string;
  } | null>(null);

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  useEffect(() => {
    const found = services.find((s) => s.id === editingServiceId);
    if (found) setDraftService(JSON.parse(JSON.stringify(found)) as ServiceCategory);
  }, [editingServiceId, services]);

  const loadBookings = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingBookings(true);
    setBookingsError(null);
    try {
      const list = await fetchAllBookingsForAdmin();
      setBookings(list);
    } catch (err) {
      setBookingsError(err instanceof Error ? err.message : 'Unable to load bookings.');
    } finally {
      setLoadingBookings(false);
    }
  }, [isAdmin]);

  const loadIntegrationStatus = useCallback(async () => {
    if (!isAdmin || !auth.currentUser) return;
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/notifications/status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        setIntegrationStatus(await res.json());
      }
    } catch {
      // Ignore transient status fetch error
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!authReady || !isAdmin) return;
    setLoadingBookings(true);
    setBookingsError(null);
    const unsubscribe = subscribeToAdminBookings(
      (list) => {
        setBookings(list);
        setLoadingBookings(false);
        setBookingsError(null);
      },
      (err) => {
        setBookingsError(err.message || 'Unable to sync bookings in real time.');
        setLoadingBookings(false);
      }
    );
    void loadIntegrationStatus();
    return () => {
      unsubscribe();
    };
  }, [authReady, isAdmin, loadIntegrationStatus]);

  // Keep open Booking Inspector synchronized with real-time updates
  useEffect(() => {
    if (!selectedBooking) return;
    const latest = bookings.find((b) => b.id === selectedBooking.id);
    if (latest && latest !== selectedBooking) {
      setSelectedBooking(latest);
    }
  }, [bookings, selectedBooking]);

  const todayIso = useMemo(() => getNairobiNow().dateIso, []);

  // Dashboard Overview Metrics
  const overviewMetrics = useMemo(() => {
    const todaysCount = bookings.filter(
      (b) => b.appointmentDate === todayIso && b.status !== 'Cancelled' && b.status !== 'Rejected'
    ).length;
    const pendingCount = bookings.filter((b) => b.status === 'Pending').length;
    const confirmedCount = bookings.filter((b) => b.status === 'Confirmed').length;
    const uniqueCustomers = new Set(
      bookings.map((b) => b.customerPhone.replace(/\D/g, '') || b.customerName.toLowerCase())
    ).size;

    return { todaysCount, pendingCount, confirmedCount, uniqueCustomers };
  }, [bookings, todayIso]);

  // Derived Customer Records from Firestore Bookings
  const customerRecords = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        phone: string;
        email: string;
        totalBookings: number;
        lastDate: string;
        lastService: string;
        lastStatus: BookingStatus;
      }
    >();

    for (const b of bookings) {
      const key = b.customerPhone.replace(/\D/g, '') || b.customerName.toLowerCase();
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          name: b.customerName,
          phone: b.customerPhone,
          email: b.customerEmail || '',
          totalBookings: 1,
          lastDate: b.appointmentDate,
          lastService: b.serviceName,
          lastStatus: b.status,
        });
      } else {
        existing.totalBookings += 1;
        if (b.appointmentDate > existing.lastDate) {
          existing.lastDate = b.appointmentDate;
          existing.lastService = b.serviceName;
          existing.lastStatus = b.status;
        }
        if (!existing.email && b.customerEmail) existing.email = b.customerEmail;
      }
    }

    return Array.from(map.values()).sort((a, b) => b.lastDate.localeCompare(a.lastDate));
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    const todayStr = todayIso;
    const weekLater = addDaysIso(todayStr, 7);
    const monthPrefix = todayStr.slice(0, 7);
    const q = searchQuery.trim().toLowerCase();

    return bookings.filter((b) => {
      if (statusFilter !== 'All' && b.status !== statusFilter) return false;
      if (serviceFilter !== 'All' && b.serviceId !== serviceFilter) return false;
      if (dateFilter && b.appointmentDate !== dateFilter) return false;
      if (!dateFilter) {
        if (periodFilter === 'daily' && b.appointmentDate !== todayStr) return false;
        if (
          periodFilter === 'weekly' &&
          (b.appointmentDate < todayStr || b.appointmentDate > weekLater)
        ) {
          return false;
        }
        if (periodFilter === 'monthly' && !b.appointmentDate.startsWith(monthPrefix)) return false;
      }
      if (
        q &&
        !b.customerName.toLowerCase().includes(q) &&
        !b.customerPhone.toLowerCase().includes(q) &&
        !b.referenceCode.toLowerCase().includes(q) &&
        !b.serviceName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [bookings, statusFilter, serviceFilter, dateFilter, periodFilter, searchQuery, todayIso]);

  const calendarGrouped = useMemo(() => {
    const map: Record<string, BookingRecord[]> = {};
    for (const b of filteredBookings) {
      if (!map[b.appointmentDate]) map[b.appointmentDate] = [];
      map[b.appointmentDate].push(b);
    }
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredBookings]);

  const openBookingInspector = (booking: BookingRecord) => {
    setSelectedBooking(booking);
    setRescheduleDate(booking.appointmentDate);
    setRescheduleTime(booking.appointmentTime);
    setEditDurationMinutes(
      booking.durationMinutes || settings.defaultAppointmentDurationMinutes || 60
    );
    setAssignedStaffId(booking.assignedStaffId || booking.preferredStaffId || 'any');
    setAdminNotes(booking.adminNotes || '');
    setLatestClientWaUrl(
      whatsappService.prepareCustomerUpdateMessage({
        booking,
        status: booking.status,
        settings,
      }).url
    );
  };

  const handleLoadUserCalendars = useCallback(async (tokenOverride?: string) => {
    const token = tokenOverride || getCalendarAccessToken();
    if (!token) return;
    setLoadingCalendars(true);
    try {
      const list = await listUserCalendars(token);
      setUserCalendars(list);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Unable to load Google Calendars.');
    } finally {
      setLoadingCalendars(false);
    }
  }, []);

  useEffect(() => {
    if (calendarConnected && activeTab === 'integrations') {
      void handleLoadUserCalendars();
    }
  }, [calendarConnected, activeTab, handleLoadUserCalendars]);

  const commitBookingAndOptionalCalendar = async (
    action: PendingCalendarSyncAction,
    syncCalendar: boolean
  ) => {
    setSavingBooking(true);
    setActionMessage(null);
    try {
      const qualified = staff.filter(
        (m) => m.isActive && m.specialties.includes(action.booking.serviceId)
      );
      const { clientWhatsAppUrl, updatedBooking } = await updateBookingStatusAsAdmin({
        booking: action.booking,
        nextStatus: action.nextStatus,
        newDate: action.rescheduleDate,
        newTime: action.rescheduleTime,
        durationMinutes: action.durationMinutes,
        assignedStaffId: action.assignedStaffId,
        assignedStaffName: action.assignedStaffName,
        candidateStaffIds: (qualified.length > 0 ? qualified : staff.filter((m) => m.isActive)).map(
          (m) => m.id
        ),
        adminNotes: action.adminNotes,
        salonSettings: settings,
      });

      let calendarNote = '';
      if (syncCalendar) {
        const accessToken = getCalendarAccessToken();
        const targetCalId =
          action.booking.googleCalendarId || settings.googleCalendarId || '';
        if (!accessToken || !targetCalId) {
          calendarNote =
            ' Google Calendar not synced (connect Google Calendar and select a SheeGlam calendar in Notifications & Calendar Setup).';
        } else if (action.calendarAction === 'upsert') {
          try {
            const synced = await upsertBookingCalendarEvent({
              accessToken,
              calendarId: targetCalId,
              booking: updatedBooking,
              settings,
            });
            const syncedAt = new Date().toISOString();
            await saveBookingCalendarSyncMetadata(updatedBooking.id, {
              googleCalendarEventId: synced.eventId,
              googleCalendarId: targetCalId,
              googleCalendarSyncedAt: syncedAt,
              googleCalendarSyncError: '',
            });
            updatedBooking.googleCalendarEventId = synced.eventId;
            updatedBooking.googleCalendarId = targetCalId;
            updatedBooking.googleCalendarSyncedAt = syncedAt;
            calendarNote = ' Synced to Google Calendar.';
          } catch (calErr) {
            const errMsg =
              calErr instanceof Error ? calErr.message : 'Calendar sync failed.';
            await saveBookingCalendarSyncMetadata(updatedBooking.id, {
              googleCalendarSyncError: errMsg,
            });
            updatedBooking.googleCalendarSyncError = errMsg;
            calendarNote = ` Saved to Firestore, but Google Calendar sync failed: ${errMsg}`;
          }
        } else if (
          action.calendarAction === 'delete' &&
          action.booking.googleCalendarEventId
        ) {
          try {
            await deleteBookingCalendarEvent({
              accessToken,
              calendarId: targetCalId,
              eventId: action.booking.googleCalendarEventId,
            });
            const syncedAt = new Date().toISOString();
            await saveBookingCalendarSyncMetadata(updatedBooking.id, {
              googleCalendarEventId: '',
              googleCalendarSyncedAt: syncedAt,
              googleCalendarSyncError: '',
            });
            updatedBooking.googleCalendarEventId = '';
            updatedBooking.googleCalendarSyncedAt = syncedAt;
            calendarNote = ' Removed from Google Calendar.';
          } catch (calErr) {
            const errMsg =
              calErr instanceof Error ? calErr.message : 'Calendar removal failed.';
            await saveBookingCalendarSyncMetadata(updatedBooking.id, {
              googleCalendarSyncError: errMsg,
            });
            calendarNote = ` Saved to Firestore, but Google Calendar event removal failed: ${errMsg}`;
          }
        }
      }

      setLatestClientWaUrl(clientWhatsAppUrl);
      setActionMessage(
        `Booking ${action.booking.referenceCode} updated to ${action.nextStatus}.${calendarNote}`
      );
      await loadBookings();
      setSelectedBooking(updatedBooking);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to update booking.');
    } finally {
      setSavingBooking(false);
      setPendingCalendarDialog(null);
    }
  };

  const handleBookingUpdate = async (nextStatus: BookingStatus) => {
    if (!selectedBooking || savingBooking) return;
    const assignedMember = staff.find((s) => s.id === assignedStaffId);
    const assignedName =
      assignedStaffId === 'any'
        ? 'Any Available Stylist'
        : assignedMember?.name || selectedBooking.preferredStaffName;
    const targetDate = rescheduleDate || selectedBooking.appointmentDate;
    const targetTime = rescheduleTime || selectedBooking.appointmentTime;
    const durationMins =
      editDurationMinutes ||
      selectedBooking.durationMinutes ||
      settings.defaultAppointmentDurationMinutes ||
      60;

    const shouldUpsertCalendar =
      (nextStatus === 'Confirmed' ||
        (nextStatus === 'Completed' && Boolean(selectedBooking.googleCalendarEventId))) &&
      Boolean(settings.autoSyncGoogleCalendar !== false);
    const shouldDeleteCalendar =
      (nextStatus === 'Cancelled' || nextStatus === 'Rejected') &&
      Boolean(selectedBooking.googleCalendarEventId);

    const actionPayload: PendingCalendarSyncAction = {
      booking: selectedBooking,
      nextStatus,
      rescheduleDate: targetDate,
      rescheduleTime: targetTime,
      durationMinutes: durationMins,
      assignedStaffId,
      assignedStaffName: assignedName,
      adminNotes,
      calendarAction: shouldDeleteCalendar ? 'delete' : 'upsert',
    };

    const targetCalendarId =
      selectedBooking.googleCalendarId || settings.googleCalendarId || '';
    if (
      (shouldUpsertCalendar || shouldDeleteCalendar) &&
      calendarConnected &&
      Boolean(getCalendarAccessToken()) &&
      Boolean(targetCalendarId)
    ) {
      // Mandatory user confirmation dialog before mutating Google Calendar data
      setPendingCalendarDialog(actionPayload);
      return;
    }

    await commitBookingAndOptionalCalendar(actionPayload, false);
  };

  const handleInitCatalog = async () => {
    setSeedingCatalog(true);
    setActionMessage(null);
    try {
      await initializeDefaultCatalogInFirestore();
      await refreshCatalog();
      setActionMessage('Salon catalog initialized in Cloud Firestore.');
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to initialize catalog.');
    } finally {
      setSeedingCatalog(false);
    }
  };

  const handleSaveService = async () => {
    if (!draftService) return;
    setSavingService(true);
    setActionMessage(null);
    try {
      await saveServiceAsAdmin(draftService);
      await refreshCatalog();
      setActionMessage(`${draftService.name} saved to Firestore.`);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to save service.');
    } finally {
      setSavingService(false);
    }
  };

  const resetGalleryForm = () => {
    setEditingGalleryId(null);
    setGalTitle('');
    setGalCategory('Braids');
    setGalCaption('');
    setGalImageUrl('');
    setGalBeforeUrl('');
    setGalFeatured(true);
    setGalIsPlaceholder(false);
  };

  const startEditGalleryItem = (item: GalleryItem) => {
    setEditingGalleryId(item.id);
    setGalTitle(item.title);
    setGalCategory(item.category);
    setGalCaption(item.caption || '');
    setGalImageUrl(item.imageUrl);
    setGalBeforeUrl(item.beforeImageUrl || '');
    setGalFeatured(item.featured);
    setGalIsPlaceholder(item.isPlaceholder);
  };

  const handleSaveGalleryItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!galTitle.trim() || !galImageUrl.trim()) return;
    setSavingGal(true);
    setActionMessage(null);
    try {
      const safeImageUrl = validateExternalImageUrl(galImageUrl, 1000);
      const safeBeforeUrl = galBeforeUrl.trim()
        ? validateExternalImageUrl(galBeforeUrl, 1000)
        : '';
      const existing = editingGalleryId
        ? gallery.find((g) => g.id === editingGalleryId)
        : undefined;

      const itemToSave: GalleryItem = {
        id: editingGalleryId || makeSafeId('gal'),
        title: galTitle.trim().slice(0, 120),
        category: galCategory,
        imageUrl: safeImageUrl,
        ...(safeBeforeUrl ? { beforeImageUrl: safeBeforeUrl } : {}),
        ...(galCaption.trim() ? { caption: galCaption.trim().slice(0, 300) } : {}),
        isPlaceholder: galIsPlaceholder,
        featured: galFeatured,
        ...(existing?.createdAt ? { createdAt: existing.createdAt } : {}),
      };
      await saveGalleryItemAsAdmin(itemToSave);
      await refreshCatalog();
      setActionMessage(
        editingGalleryId
          ? `Updated gallery entry "${itemToSave.title}".`
          : `Added "${itemToSave.title}" to Gallery.`
      );
      resetGalleryForm();
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to save gallery photo.');
    } finally {
      setSavingGal(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim() || !staffRole.trim()) return;
    setSavingStaff(true);
    try {
      const member: StaffMember = {
        id: makeSafeId('staff'),
        name: staffName.trim().slice(0, 80),
        role: staffRole.trim().slice(0, 80),
        bio: staffBio.trim().slice(0, 400),
        specialties: staffSpecialties.length > 0 ? staffSpecialties : ['hair'],
        avatarUrl:
          staffAvatar.trim() || '/images/hero_editorial_beauty_1797110652945.jpg',
        isActive: true,
      };
      await saveStaffAsAdmin(member);
      await refreshCatalog();
      setStaffName('');
      setStaffRole('');
      setStaffBio('');
      setActionMessage(`Added ${member.name} to SheeGlam staff.`);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to add staff member.');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const { key, label } of DAY_ORDER) {
      const hours = draftSettings.workingHours[key];
      if (!hours.closed && timeToMinutes(hours.open) >= timeToMinutes(hours.close)) {
        setActionMessage(`${label}: Opening time must be earlier than closing time.`);
        return;
      }
    }
    const waDigits = draftSettings.whatsappNumber.replace(/\D/g, '');
    if (waDigits.length < 9) {
      setActionMessage('Please enter a valid business WhatsApp number (e.g. 254712020151).');
      return;
    }
    setSavingSettings(true);
    setActionMessage(null);
    try {
      await saveSalonSettingsAsAdmin({
        ...draftSettings,
        whatsappNumber: normalizeKenyaPhone(draftSettings.whatsappNumber),
      });
      await refreshCatalog();
      setActionMessage('Salon working hours, blocked dates, and settings updated.');
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to save salon settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  // --- Auth Gate ---
  if (!authReady) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-6">
        <Loader2 className="w-7 h-7 text-[#FF2D7A] animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#FFF3F7] py-20 px-4 flex items-center justify-center">
        <PageMeta
          title="Admin Sign In | SheeGlam Hair & Beauty Parlour"
          description="Protected salon administration portal for SheeGlam Hair & Beauty Parlour."
        />
        <div className="max-w-md w-full bg-white border border-black/12 p-10 text-center">
          <ShieldCheck className="w-10 h-10 text-[#D4AF37] mx-auto mb-4" />
          <h1 className="font-display text-4xl font-semibold text-[#080808] mb-2">
            SheeGlam Admin Portal
          </h1>
          <p className="text-sm text-neutral-600 mb-8 leading-relaxed">
            Sign in with your authorized salon administrator Google account to manage appointments,
            client records, pricing, gallery entries, staff, and salon hours.
          </p>
          {authError && (
            <p className="mb-5 text-xs text-[#B80D4F] bg-[#FFF3F7] border border-[#FF2D7A] p-3">
              {authError}
            </p>
          )}
          <button
            type="button"
            onClick={signInAdmin}
            className="w-full h-12 px-6 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold uppercase tracking-[0.16em] transition-colors"
          >
            Sign In with Google
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#FFF3F7] py-20 px-4 flex items-center justify-center">
        <PageMeta
          title="Access Restricted | SheeGlam Admin"
          description="Administrator access required."
        />
        <div className="max-w-md w-full bg-white border border-[#FF2D7A] p-10 text-center">
          <h1 className="font-display text-3xl font-semibold text-[#080808] mb-2">
            Administrator Access Required
          </h1>
          <p className="text-sm text-neutral-700 mb-2">
            Signed in as <span className="font-mono text-[#080808]">{user.email}</span>.
          </p>
          <p className="text-xs text-neutral-500 mb-6">
            Only authorized SheeGlam administrators ({BOOTSTRAPPED_ADMIN_EMAIL}) can access studio
            operations.
          </p>
          <button
            type="button"
            onClick={signOutAdmin}
            className="px-6 py-3 border border-black/15 hover:border-[#080808] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white min-h-screen">
      <PageMeta
        title="Salon Admin Dashboard | SheeGlam Hair & Beauty Parlour"
        description="Manage SheeGlam appointments, customer records, services, pricing, staff, gallery, and salon hours."
      />

      {/* Obsidian Studio Operations Header */}
      <section className="bg-[#080808] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.22em] text-[#D4AF37] font-semibold mb-1">
              SheeGlam Studio Operations
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-white">
              Admin Dashboard
            </h1>
            <p className="text-xs text-neutral-400 mt-1">
              Authenticated as <span className="text-white font-mono">{user.email}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {browserNotifyPermission !== 'unsupported' && (
              <button
                type="button"
                onClick={() => {
                  void requestBrowserNotifications();
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2.5 border text-xs font-semibold uppercase tracking-wider transition-colors ${
                  browserNotifyPermission === 'granted'
                    ? 'border-emerald-400/50 bg-emerald-950/60 text-emerald-200'
                    : 'border-white/20 hover:border-[#FF2D7A] text-white'
                }`}
              >
                {browserNotifyPermission === 'granted' ? (
                  <BellRing className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                ) : (
                  <Bell className="w-3.5 h-3.5 text-[#FF2D7A]" aria-hidden="true" />
                )}
                <span>
                  {browserNotifyPermission === 'granted'
                    ? 'Browser Alerts On'
                    : browserNotifyPermission === 'denied'
                    ? 'Alerts Blocked in Browser'
                    : 'Enable Browser Alerts'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleSoundAlerts}
              aria-label={soundAlertsEnabled ? 'Mute booking chime' : 'Enable booking chime'}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 border border-white/20 hover:border-[#D4AF37] text-white text-xs font-semibold uppercase tracking-wider transition-colors"
            >
              {soundAlertsEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-neutral-400" aria-hidden="true" />
              )}
              <span>{soundAlertsEnabled ? 'Chime On' : 'Muted'}</span>
            </button>
            {!fromDatabase && (
              <button
                type="button"
                disabled={seedingCatalog}
                onClick={handleInitCatalog}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#D4AF37] text-[#080808] text-xs font-semibold uppercase tracking-wider hover:bg-white transition-colors"
              >
                {seedingCatalog && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Initialize Catalog in Firestore</span>
              </button>
            )}
            <button
              type="button"
              onClick={signOutAdmin}
              className="inline-flex items-center gap-2 px-4 py-2.5 border border-white/20 hover:border-[#FF2D7A] text-white text-xs font-semibold uppercase tracking-wider transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </section>

      {/* Dashboard Overview KPI Strip */}
      <section className="bg-[#FFF3F7] border-b border-black/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-black/10 p-5">
            <p className="text-xs uppercase tracking-wider text-neutral-500 mb-1">
              Today&rsquo;s Appointments
            </p>
            <p className="font-mono text-3xl font-semibold tabular-nums text-[#080808]">
              {overviewMetrics.todaysCount}
            </p>
          </div>
          <div className="bg-white border border-black/10 p-5">
            <p className="text-xs uppercase tracking-wider text-neutral-500 mb-1">
              Pending Requests
            </p>
            <p className="font-mono text-3xl font-semibold tabular-nums text-[#FF2D7A]">
              {overviewMetrics.pendingCount}
            </p>
          </div>
          <div className="bg-white border border-black/10 p-5">
            <p className="text-xs uppercase tracking-wider text-neutral-500 mb-1">
              Confirmed Bookings
            </p>
            <p className="font-mono text-3xl font-semibold tabular-nums text-emerald-700">
              {overviewMetrics.confirmedCount}
            </p>
          </div>
          <div className="bg-white border border-black/10 p-5">
            <p className="text-xs uppercase tracking-wider text-neutral-500 mb-1">
              Customer Records
            </p>
            <p className="font-mono text-3xl font-semibold tabular-nums text-[#080808]">
              {overviewMetrics.uniqueCustomers}
            </p>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {latestNewBooking && (
          <div
            role="status"
            aria-live="polite"
            className="mb-6 p-5 bg-[#080808] text-white border-2 border-[#FF2D7A] flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <p className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] font-semibold text-[#FF2D7A]">
                <BellRing className="w-4 h-4" aria-hidden="true" />
                <span>New Booking Request Received · {latestNewBooking.referenceCode}</span>
              </p>
              <p className="text-sm sm:text-base font-medium text-white">
                {latestNewBooking.customerName} ({latestNewBooking.customerPhone}) requested{' '}
                <span className="text-[#D4AF37]">{latestNewBooking.serviceName}</span> on{' '}
                <span className="font-mono">
                  {latestNewBooking.appointmentDate} at {latestNewBooking.appointmentTime}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('bookings');
                  setStatusFilter('Pending');
                  openBookingInspector(latestNewBooking);
                  dismissNewBookingAlert();
                }}
                className="px-4 py-2.5 bg-[#FF2D7A] hover:bg-white hover:text-[#080808] text-white text-xs font-semibold uppercase tracking-wider transition-colors"
              >
                Inspect &amp; Confirm
              </button>
              <a
                href={
                  whatsappService.prepareCustomerUpdateMessage({
                    booking: latestNewBooking,
                    status: latestNewBooking.status,
                    settings,
                  }).url
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-white/25 hover:border-[#D4AF37] text-white text-xs font-semibold uppercase tracking-wider transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>WhatsApp Client</span>
              </a>
              <button
                type="button"
                onClick={dismissNewBookingAlert}
                className="px-3 py-2.5 text-xs uppercase tracking-wider text-neutral-400 hover:text-white transition-colors"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {actionMessage && (
          <div className="mb-6 p-4 bg-[#FFF3F7] border border-[#FF2D7A] text-sm text-[#080808] flex items-center justify-between gap-4">
            <span>{actionMessage}</span>
            <button
              type="button"
              onClick={() => setActionMessage(null)}
              className="text-xs font-semibold uppercase tracking-wider text-[#FF2D7A] hover:text-[#080808]"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 pb-6 border-b border-black/10 mb-8">
          {(
            [
              { id: 'bookings', label: `Appointments (${bookings.length})` },
              { id: 'customers', label: `Customer Records (${customerRecords.length})` },
              { id: 'services', label: 'Services & Durations' },
              { id: 'gallery', label: 'Our Work / Gallery' },
              { id: 'staff', label: 'Staff & Stylists' },
              { id: 'schedule', label: 'Salon Settings & Hours' },
              { id: 'integrations', label: 'Google Calendar & Notifications' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-4 py-2.5 text-xs font-semibold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                activeTab === t.id
                  ? 'bg-[#080808] text-white'
                  : 'bg-[#FFF3F7] text-[#080808] border border-black/10 hover:border-[#FF2D7A]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: APPOINTMENTS */}
        {activeTab === 'bookings' && (
          <div className="space-y-6">
            {/* Quick Status Tabs */}
            <div className="flex flex-wrap items-center gap-2">
              {(['All', 'Pending', 'Confirmed', 'Cancelled', 'Completed', 'Rejected'] as const).map(
                (st) => {
                  const count =
                    st === 'All'
                      ? bookings.length
                      : bookings.filter((b) => b.status === st).length;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-3.5 py-2 text-xs font-semibold border transition-colors ${
                        statusFilter === st
                          ? 'bg-[#FF2D7A] border-[#FF2D7A] text-white'
                          : 'bg-white border-black/15 text-[#080808] hover:border-[#FF2D7A]'
                      }`}
                    >
                      {st} ({count})
                    </button>
                  );
                }
              )}
            </div>

            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-[#FFF3F7] border border-black/10 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search client name, phone, or ref..."
                  className="h-9 px-3 bg-white border border-black/15 text-xs text-[#080808] w-56 focus:outline-none focus:border-[#FF2D7A]"
                />
                <div className="flex items-center gap-1">
                  <input
                    type="date"
                    aria-label="Filter appointments by date"
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    className="h-9 px-2.5 bg-white border border-black/15 text-xs font-mono text-[#080808]"
                  />
                  {dateFilter && (
                    <button
                      type="button"
                      onClick={() => setDateFilter('')}
                      className="h-9 px-2.5 bg-white border border-black/15 text-[11px] font-semibold text-[#FF2D7A]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <select
                  aria-label="Filter bookings by service category"
                  value={serviceFilter}
                  onChange={(e) => setServiceFilter(e.target.value)}
                  className="h-9 px-3 bg-white border border-black/15 text-xs text-[#080808]"
                >
                  <option value="All">All Services</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                {(['all', 'daily', 'weekly', 'monthly'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={Boolean(dateFilter)}
                    onClick={() => setPeriodFilter(p)}
                    className={`px-3 py-1.5 text-xs font-semibold capitalize transition-colors disabled:opacity-40 ${
                      periodFilter === p && !dateFilter
                        ? 'bg-[#080808] text-white'
                        : 'bg-white text-[#080808] border border-black/15'
                    }`}
                  >
                    {p === 'all' ? 'All Dates' : p}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold ${
                    viewMode === 'list'
                      ? 'bg-[#FF2D7A] text-white'
                      : 'bg-white text-[#080808] border border-black/15'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('calendar')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold ${
                    viewMode === 'calendar'
                      ? 'bg-[#FF2D7A] text-white'
                      : 'bg-white text-[#080808] border border-black/15'
                  }`}
                >
                  <CalendarIcon className="w-3.5 h-3.5" />
                  Calendar
                </button>
                <button
                  type="button"
                  onClick={loadBookings}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-black/15 text-xs font-semibold text-[#080808] hover:border-[#080808]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh
                </button>
              </div>
            </div>

            {loadingBookings ? (
              <div className="p-12 text-center bg-white border border-black/10">
                <Loader2 className="w-6 h-6 text-[#FF2D7A] animate-spin mx-auto mb-2" />
                <p className="text-sm text-neutral-600">Loading appointment requests...</p>
              </div>
            ) : bookingsError ? (
              <div className="p-6 bg-[#FFF3F7] border border-[#FF2D7A] text-sm text-[#080808]">
                {bookingsError}
              </div>
            ) : filteredBookings.length === 0 ? (
              <div className="p-12 text-center bg-white border border-black/10">
                <p className="font-display text-2xl text-[#080808] mb-2">No appointments found</p>
                <p className="text-sm text-neutral-600">
                  Real customer booking requests will appear here as soon as they are submitted.
                </p>
              </div>
            ) : viewMode === 'list' ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 overflow-x-auto border border-black/12 bg-white">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#FFF3F7] border-b border-black/10 text-[11px] uppercase tracking-wider text-neutral-600">
                        <th className="py-3 px-4 font-semibold">Ref / Client</th>
                        <th className="py-3 px-4 font-semibold">Service</th>
                        <th className="py-3 px-4 font-semibold">Date &amp; Time</th>
                        <th className="py-3 px-4 font-semibold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/10 text-xs sm:text-sm">
                      {filteredBookings.map((b) => {
                        const isSelected = selectedBooking?.id === b.id;
                        return (
                          <tr
                            key={b.id}
                            onClick={() => openBookingInspector(b)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-[#FFF3F7]' : 'hover:bg-neutral-50'
                            }`}
                          >
                            <td className="py-3.5 px-4">
                              <span className="block font-mono text-[11px] text-[#D4AF37] font-semibold">
                                {b.referenceCode}
                              </span>
                              <span className="font-semibold text-[#080808]">{b.customerName}</span>
                              <span className="block font-mono text-xs text-neutral-500">
                                {b.customerPhone}
                              </span>
                            </td>
                            <td className="py-3.5 px-4">
                              <span className="font-medium text-[#080808]">{b.serviceName}</span>
                              <span className="block text-xs text-neutral-500 truncate max-w-[200px]">
                                {b.treatmentSummary}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-[#080808] whitespace-nowrap">
                              {b.appointmentDate}
                              <span className="block text-neutral-500">{b.appointmentTime}</span>
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <span
                                className={`inline-block px-2.5 py-1 text-[11px] font-semibold border ${
                                  STATUS_BADGE_STYLES[b.status]
                                }`}
                              >
                                {b.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Inspector Panel */}
                <div className="lg:col-span-5 bg-[#FFF3F7] border border-black/12 p-6 lg:sticky lg:top-24">
                  {selectedBooking ? (
                    <div className="space-y-5">
                      <div className="flex items-start justify-between gap-3 pb-4 border-b border-black/10">
                        <div>
                          <p className="font-mono text-xs text-[#FF2D7A] font-semibold">
                            {selectedBooking.referenceCode}
                          </p>
                          <h2 className="font-display text-3xl font-semibold text-[#080808]">
                            {selectedBooking.customerName}
                          </h2>
                          <p className="text-xs font-mono text-neutral-600 mt-0.5">
                            {selectedBooking.customerPhone}
                            {selectedBooking.customerEmail
                              ? ` · ${selectedBooking.customerEmail}`
                              : ''}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 text-xs font-semibold border ${
                            STATUS_BADGE_STYLES[selectedBooking.status]
                          }`}
                        >
                          {selectedBooking.status}
                        </span>
                      </div>

                      <div className="text-xs space-y-2 bg-white p-4 border border-black/10">
                        <p className="text-neutral-500">
                          Service:{' '}
                          <span className="text-[#080808] font-semibold">
                            {selectedBooking.serviceName} ({selectedBooking.priceDisplay})
                          </span>
                        </p>
                        <p className="text-neutral-500">
                          Details:{' '}
                          <span className="text-[#080808]">{selectedBooking.treatmentSummary}</span>
                        </p>
                        <p className="text-neutral-500">
                          Scheduled Window:{' '}
                          <span className="font-mono text-[#080808]">
                            {selectedBooking.appointmentDate} · {selectedBooking.appointmentTime} –{' '}
                            {selectedBooking.endTime ||
                              computeEndTime(
                                selectedBooking.appointmentTime,
                                selectedBooking.durationMinutes || 60
                              )}{' '}
                            EAT ({formatDurationLabel(selectedBooking.durationMinutes)})
                          </span>
                        </p>
                        <p className="text-neutral-500">
                          Google Calendar:{' '}
                          {selectedBooking.googleCalendarEventId ? (
                            <span className="text-emerald-700 font-semibold">
                              Synced (Event {selectedBooking.googleCalendarEventId.slice(0, 12)}…)
                            </span>
                          ) : selectedBooking.googleCalendarSyncError ? (
                            <span className="text-[#B80D4F]">
                              Sync Error: {selectedBooking.googleCalendarSyncError}
                            </span>
                          ) : (
                            <span className="text-neutral-600">Not synced to Google Calendar</span>
                          )}
                        </p>
                        {Boolean(selectedBooking.confirmedAt) && (
                          <p className="text-neutral-500">
                            Confirmed At:{' '}
                            <span className="font-mono text-emerald-700 font-semibold">
                              {formatTimestampNairobi(selectedBooking.confirmedAt)}
                            </span>
                          </p>
                        )}
                        {Boolean(selectedBooking.cancelledAt) && (
                          <p className="text-neutral-500">
                            Cancelled At:{' '}
                            <span className="font-mono text-neutral-700 font-semibold">
                              {formatTimestampNairobi(selectedBooking.cancelledAt)}
                            </span>
                          </p>
                        )}
                        {Object.entries(selectedBooking.serviceDetails || {}).map(([k, v]) =>
                          v && (Array.isArray(v) ? v.length > 0 : true) ? (
                            <p key={k} className="text-neutral-500">
                              <span className="capitalize">{k.replace(/([A-Z])/g, ' $1')}: </span>
                              <span className="text-[#080808]">
                                {Array.isArray(v) ? v.join(', ') : String(v)}
                              </span>
                            </p>
                          ) : null
                        )}
                        {selectedBooking.notes && (
                          <p className="text-neutral-500">
                            Client Instructions:{' '}
                            <span className="text-[#080808]">{selectedBooking.notes}</span>
                          </p>
                        )}
                      </div>

                      {selectedBooking.referenceImageUrl && (
                        <div>
                          <p className="text-xs text-neutral-600 mb-2">
                            Client Inspiration Photo
                          </p>
                          <a
                            href={selectedBooking.referenceImageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block aspect-[4/3] overflow-hidden border border-black/10 bg-white"
                          >
                            <SafeImage
                              src={selectedBooking.referenceImageUrl}
                              alt="Client reference"
                              className="w-full h-full object-contain"
                            />
                          </a>
                        </div>
                      )}

                      <div className="space-y-3 pt-2 border-t border-black/10">
                        <div className="grid grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                              Date
                            </label>
                            <input
                              type="date"
                              value={rescheduleDate}
                              onChange={(e) => setRescheduleDate(e.target.value)}
                              className="w-full h-10 px-2.5 bg-white border border-black/15 text-xs font-mono text-[#080808]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                              Time (EAT)
                            </label>
                            <input
                              type="time"
                              value={rescheduleTime}
                              onChange={(e) => setRescheduleTime(e.target.value)}
                              className="w-full h-10 px-2.5 bg-white border border-black/15 text-xs font-mono text-[#080808]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                              Duration (min)
                            </label>
                            <input
                              type="number"
                              min={15}
                              max={480}
                              step={15}
                              value={editDurationMinutes}
                              onChange={(e) =>
                                setEditDurationMinutes(Math.max(15, Number(e.target.value) || 60))
                              }
                              className="w-full h-10 px-2.5 bg-white border border-black/15 text-xs font-mono text-[#080808]"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                            Assign Stylist / Technician
                          </label>
                          <select
                            value={assignedStaffId}
                            onChange={(e) => setAssignedStaffId(e.target.value)}
                            className="w-full h-10 px-3 bg-white border border-black/15 text-xs text-[#080808]"
                          >
                            <option value="any">Any Available Stylist</option>
                            {staff.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                            Internal Admin Notes (Hidden from Customers)
                          </label>
                          <textarea
                            rows={2}
                            value={adminNotes}
                            onChange={(e) => setAdminNotes(e.target.value)}
                            placeholder="Private coordination notes, custom quote notes, or stylist prep..."
                            className="w-full px-3 py-2 bg-white border border-black/15 text-xs text-[#080808]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          disabled={savingBooking || selectedBooking.status === 'Confirmed'}
                          onClick={() => handleBookingUpdate('Confirmed')}
                          className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {selectedBooking.status === 'Confirmed'
                            ? 'Confirmed'
                            : 'Confirm Appointment'}
                        </button>
                        <button
                          type="button"
                          disabled={savingBooking}
                          onClick={() => handleBookingUpdate(selectedBooking.status)}
                          className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-white border border-[#080808] hover:bg-[#080808] hover:text-white disabled:opacity-45 text-[#080808] text-xs font-semibold"
                        >
                          <CalendarIcon className="w-3.5 h-3.5" />
                          Save / Reschedule
                        </button>
                        <button
                          type="button"
                          disabled={savingBooking || selectedBooking.status === 'Completed'}
                          onClick={() => handleBookingUpdate('Completed')}
                          className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-[#080808] hover:bg-neutral-800 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          {selectedBooking.status === 'Completed'
                            ? 'Completed'
                            : 'Mark Completed'}
                        </button>
                        <button
                          type="button"
                          disabled={savingBooking || selectedBooking.status === 'Rejected'}
                          onClick={() => handleBookingUpdate('Rejected')}
                          className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-white border border-[#FF2D7A] hover:bg-[#FF2D7A] hover:text-white disabled:opacity-45 disabled:cursor-not-allowed text-[#B80D4F] text-xs font-semibold"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          {selectedBooking.status === 'Rejected' ? 'Rejected' : 'Reject'}
                        </button>
                        <button
                          type="button"
                          disabled={savingBooking || selectedBooking.status === 'Cancelled'}
                          onClick={() => handleBookingUpdate('Cancelled')}
                          className="col-span-2 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-white border border-black/15 hover:border-[#080808] disabled:opacity-45 disabled:cursor-not-allowed text-neutral-700 text-xs font-semibold"
                        >
                          {selectedBooking.status === 'Cancelled'
                            ? 'Appointment Cancelled'
                            : 'Cancel Appointment & Release Slot'}
                        </button>
                      </div>

                      {!calendarConnected && (
                        <p className="text-[11px] text-neutral-600 bg-white border border-black/10 p-2.5">
                          Google Calendar is not connected in this browser session.{' '}
                          <button
                            type="button"
                            onClick={() => setActiveTab('integrations')}
                            className="text-[#FF2D7A] font-semibold underline"
                          >
                            Connect Calendar
                          </button>{' '}
                          to sync confirmed bookings automatically on approval.
                        </p>
                      )}

                      {latestClientWaUrl && (
                        <div className="space-y-1.5">
                          <a
                            href={latestClientWaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold uppercase tracking-wider transition-colors"
                          >
                            <MessageCircle className="w-4 h-4" />
                            Contact {selectedBooking.customerName} on WhatsApp
                          </a>
                          <p className="text-[11px] text-neutral-500 text-center">
                            Opens a pre-filled WhatsApp message to {selectedBooking.customerPhone} for
                            manual sending (not sent automatically).
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-neutral-600 text-center py-12">
                      Select any appointment row on the left to inspect treatment details,
                      reschedule, assign a stylist, or confirm.
                    </p>
                  )}
                </div>
              </div>
            ) : (
              /* Calendar View */
              <div className="space-y-4">
                {calendarGrouped.map(([dateKey, items]) => (
                  <div key={dateKey} className="bg-white border border-black/12 p-5">
                    <h3 className="font-mono text-sm font-semibold text-[#FF2D7A] mb-3">
                      {dateKey} ({items.length} booking{items.length > 1 ? 's' : ''})
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {items.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            setViewMode('list');
                            openBookingInspector(b);
                          }}
                          className="text-left p-4 bg-[#FFF3F7] border border-black/10 hover:border-[#FF2D7A] transition-colors"
                        >
                          <div className="flex justify-between items-center mb-1">
                            <span className="font-mono text-xs text-[#080808]">
                              {b.appointmentTime}
                            </span>
                            <span
                              className={`px-2 py-0.5 text-[10px] font-semibold border ${
                                STATUS_BADGE_STYLES[b.status]
                              }`}
                            >
                              {b.status}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-[#080808]">{b.customerName}</p>
                          <p className="text-xs text-neutral-600 truncate">
                            {b.serviceName} · {b.treatmentSummary}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: CUSTOMER RECORDS */}
        {activeTab === 'customers' && (
          <div className="bg-white border border-black/12 overflow-x-auto">
            <div className="p-6 border-b border-black/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Users className="w-5 h-5 text-[#FF2D7A]" aria-hidden="true" />
                <h2 className="font-display text-3xl font-semibold text-[#080808]">
                  Customer Directory
                </h2>
              </div>
              <span className="font-mono text-xs text-neutral-500">
                Derived from verified booking records
              </span>
            </div>

            {customerRecords.length === 0 ? (
              <p className="p-10 text-center text-sm text-neutral-600">
                Customer records will populate automatically as appointments are booked.
              </p>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#FFF3F7] border-b border-black/10 text-[11px] uppercase tracking-wider text-neutral-600">
                    <th className="py-3.5 px-5 font-semibold">Client Name</th>
                    <th className="py-3.5 px-5 font-semibold">Phone</th>
                    <th className="py-3.5 px-5 font-semibold">Email</th>
                    <th className="py-3.5 px-5 font-semibold">Latest Service</th>
                    <th className="py-3.5 px-5 font-semibold">Last Date</th>
                    <th className="py-3.5 px-5 font-semibold text-right">Bookings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/10 text-sm">
                  {customerRecords.map((c) => (
                    <tr key={c.key} className="hover:bg-neutral-50">
                      <td className="py-3.5 px-5 font-semibold text-[#080808]">{c.name}</td>
                      <td className="py-3.5 px-5 font-mono text-xs text-neutral-700">{c.phone}</td>
                      <td className="py-3.5 px-5 text-xs text-neutral-600">
                        {c.email || '—'}
                      </td>
                      <td className="py-3.5 px-5 text-neutral-800">{c.lastService}</td>
                      <td className="py-3.5 px-5 font-mono text-xs text-neutral-700">
                        {c.lastDate}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono font-semibold tabular-nums text-[#FF2D7A]">
                        {c.totalBookings}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* TAB 3: SERVICES & PRICING */}
        {activeTab === 'services' && draftService && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-4 space-y-2">
              {services.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setEditingServiceId(s.id)}
                  className={`w-full text-left px-4 py-3 border text-sm font-medium transition-colors ${
                    editingServiceId === s.id
                      ? 'bg-[#080808] border-[#080808] text-white'
                      : 'bg-white border-black/12 text-[#080808] hover:border-[#FF2D7A]'
                  }`}
                >
                  {s.code}. {s.name} ({s.treatments.length} treatments)
                </button>
              ))}
            </div>

            <div className="lg:col-span-8 bg-[#FFF3F7] border border-black/12 p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-3xl font-semibold text-[#080808]">
                  Edit {draftService.name}
                </h2>
                <label className="flex items-center gap-2 text-xs font-medium text-[#080808]">
                  <input
                    type="checkbox"
                    checked={draftService.isActive}
                    onChange={(e) =>
                      setDraftService({ ...draftService, isActive: e.target.checked })
                    }
                    className="accent-[#FF2D7A]"
                  />
                  Visible on Website
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-neutral-600 mb-1">
                    Tagline
                  </label>
                  <input
                    type="text"
                    value={draftService.tagline}
                    onChange={(e) => setDraftService({ ...draftService, tagline: e.target.value })}
                    className="w-full h-11 px-4 bg-white border border-black/15 text-sm text-[#080808]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 mb-1">
                    Default Duration (min)
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={480}
                    step={15}
                    value={draftService.defaultDurationMinutes ?? 60}
                    onChange={(e) =>
                      setDraftService({
                        ...draftService,
                        defaultDurationMinutes: Math.max(15, Math.min(480, Number(e.target.value) || 60)),
                      })
                    }
                    className="w-full h-11 px-4 bg-white border border-black/15 text-sm font-mono text-[#080808]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-600 mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={draftService.description}
                  onChange={(e) =>
                    setDraftService({ ...draftService, description: e.target.value })
                  }
                  className="w-full px-4 py-2.5 bg-white border border-black/15 text-sm text-[#080808]"
                />
              </div>

              <div>
                <h3 className="text-xs uppercase tracking-wider text-[#FF2D7A] font-semibold mb-3">
                  Treatments, KES Prices &amp; Durations (Minutes)
                </h3>
                <div className="space-y-2.5">
                  {draftService.treatments.map((t, idx) => (
                    <div
                      key={t.id}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-3 border border-black/10"
                    >
                      <input
                        type="text"
                        value={t.name}
                        onChange={(e) => {
                          const next = [...draftService.treatments];
                          next[idx] = { ...t, name: e.target.value };
                          setDraftService({ ...draftService, treatments: next });
                        }}
                        className="sm:col-span-5 h-9 px-3 bg-white border border-black/15 text-xs text-[#080808]"
                      />
                      <input
                        type="number"
                        placeholder="KES (blank = consult)"
                        value={typeof t.priceKes === 'number' ? t.priceKes : ''}
                        onChange={(e) => {
                          const val = e.target.value ? Number(e.target.value) : null;
                          const next = [...draftService.treatments];
                          next[idx] = {
                            ...t,
                            priceKes: val,
                            priceLabel:
                              val !== null
                                ? `KES ${val.toLocaleString()}`
                                : 'Price upon consultation',
                          };
                          setDraftService({ ...draftService, treatments: next });
                        }}
                        className="sm:col-span-3 h-9 px-3 bg-white border border-black/15 text-xs font-mono text-[#080808]"
                      />
                      <input
                        type="number"
                        min={15}
                        max={480}
                        step={15}
                        title="Duration in minutes"
                        placeholder="Min"
                        value={t.durationMinutes ?? draftService.defaultDurationMinutes ?? 60}
                        onChange={(e) => {
                          const dur = Math.max(15, Math.min(480, Number(e.target.value) || 60));
                          const next = [...draftService.treatments];
                          next[idx] = { ...t, durationMinutes: dur };
                          setDraftService({ ...draftService, treatments: next });
                        }}
                        className="sm:col-span-2 h-9 px-3 bg-white border border-black/15 text-xs font-mono text-[#080808]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setDraftService({
                            ...draftService,
                            treatments: draftService.treatments.filter((item) => item.id !== t.id),
                          });
                        }}
                        className="sm:col-span-2 inline-flex items-center justify-center py-1.5 text-xs text-neutral-500 hover:text-[#FF2D7A]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newTreatmentName}
                    onChange={(e) => setNewTreatmentName(e.target.value)}
                    placeholder="New treatment name"
                    className="flex-1 min-w-[160px] h-10 px-3 bg-white border border-black/15 text-xs text-[#080808]"
                  />
                  <input
                    type="number"
                    value={newTreatmentPrice}
                    onChange={(e) => setNewTreatmentPrice(e.target.value)}
                    placeholder="KES (optional)"
                    className="w-32 h-10 px-3 bg-white border border-black/15 text-xs font-mono text-[#080808]"
                  />
                  <input
                    type="number"
                    min={15}
                    max={480}
                    step={15}
                    value={newTreatmentDuration}
                    onChange={(e) => setNewTreatmentDuration(e.target.value)}
                    placeholder="Min"
                    className="w-24 h-10 px-3 bg-white border border-black/15 text-xs font-mono text-[#080808]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newTreatmentName.trim()) return;
                      const priceNum = newTreatmentPrice ? Number(newTreatmentPrice) : null;
                      const durNum = Math.max(
                        15,
                        Math.min(480, Number(newTreatmentDuration) || draftService.defaultDurationMinutes || 60)
                      );
                      setDraftService({
                        ...draftService,
                        treatments: [
                          ...draftService.treatments,
                          {
                            id: makeSafeId('tr'),
                            name: newTreatmentName.trim(),
                            durationMinutes: durNum,
                            priceKes: priceNum,
                            priceLabel:
                              priceNum !== null
                                ? `KES ${priceNum.toLocaleString()}`
                                : 'Price upon consultation',
                          },
                        ],
                      });
                      setNewTreatmentName('');
                      setNewTreatmentPrice('');
                    }}
                    className="inline-flex items-center gap-1 px-4 h-10 bg-white border border-black/20 text-xs font-semibold text-[#080808] hover:border-[#FF2D7A]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Treatment
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={savingService}
                onClick={handleSaveService}
                className="px-7 py-3.5 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
              >
                {savingService ? 'Saving...' : 'Save Service Changes'}
              </button>
            </div>
          </div>
        )}

        {/* TAB 4: GALLERY MANAGER */}
        {activeTab === 'gallery' && (
          <div className="space-y-8">
            <form
              onSubmit={handleSaveGalleryItem}
              className="bg-[#FFF3F7] border border-black/12 p-6 sm:p-8 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-3xl font-semibold text-[#080808]">
                    {editingGalleryId
                      ? 'Edit Gallery Entry'
                      : 'Add New Work Entry (Local Path or External URL)'}
                  </h2>
                  <p className="text-xs text-neutral-600 mt-0.5">
                    Works on Firebase Spark free plan—metadata is saved directly to Cloud Firestore
                    using local static image paths or external HTTPS image URLs.
                  </p>
                </div>
                {editingGalleryId && (
                  <button
                    type="button"
                    onClick={resetGalleryForm}
                    className="px-3 py-1.5 border border-black/20 bg-white text-xs text-[#080808]"
                  >
                    Cancel Editing
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={galTitle}
                  onChange={(e) => setGalTitle(e.target.value)}
                  placeholder="Title (e.g., Boho Knotless Braids)"
                  className="h-11 px-4 bg-white border border-black/15 text-sm text-[#080808]"
                />
                <select
                  value={galCategory}
                  onChange={(e) => setGalCategory(e.target.value as GalleryCategory)}
                  className="h-11 px-4 bg-white border border-black/15 text-sm text-[#080808]"
                >
                  {GALLERY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  maxLength={300}
                  value={galCaption}
                  onChange={(e) => setGalCaption(e.target.value)}
                  placeholder="Optional caption"
                  className="h-11 px-4 bg-white border border-black/15 text-sm text-[#080808]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#080808] mb-1.5">
                    Main / After Image URL <span className="text-[#FF2D7A]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={1000}
                    value={galImageUrl}
                    onChange={(e) => setGalImageUrl(e.target.value)}
                    placeholder="https://... or /images/..."
                    className="w-full h-11 px-3.5 bg-white border border-black/15 text-xs text-[#080808]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#080808] mb-1.5">
                    Optional Before Image URL
                  </label>
                  <input
                    type="text"
                    maxLength={1000}
                    value={galBeforeUrl}
                    onChange={(e) => setGalBeforeUrl(e.target.value)}
                    placeholder="https://... (optional)"
                    className="w-full h-11 px-3.5 bg-white border border-black/15 text-xs text-[#080808]"
                  />
                </div>
              </div>

              {galImageUrl.trim() && (
                <div className="flex items-center gap-4 p-3 bg-white border border-black/10">
                  <div className="w-16 h-16 overflow-hidden shrink-0">
                    <SafeImage
                      src={galImageUrl.trim()}
                      alt="Gallery preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <p className="text-xs text-neutral-600">Live image preview</p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <div className="flex flex-wrap items-center gap-6">
                  <label className="flex items-center gap-2 text-xs text-[#080808]">
                    <input
                      type="checkbox"
                      checked={galFeatured}
                      onChange={(e) => setGalFeatured(e.target.checked)}
                      className="accent-[#FF2D7A]"
                    />
                    Feature on Homepage &ldquo;Our Work&rdquo;
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[#080808]">
                    <input
                      type="checkbox"
                      checked={galIsPlaceholder}
                      onChange={(e) => setGalIsPlaceholder(e.target.checked)}
                      className="accent-[#D4AF37]"
                    />
                    Mark as Studio Preview Placeholder
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={savingGal}
                  className="px-7 py-3 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                >
                  {savingGal
                    ? 'Saving...'
                    : editingGalleryId
                    ? 'Update Gallery Entry'
                    : 'Publish to Gallery'}
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {gallery.map((item) => (
                <div
                  key={item.id}
                  className="bg-white border border-black/12 overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3] bg-[#FFF3F7]">
                    <SafeImage
                      src={item.imageUrl}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#FF2D7A] font-medium">
                        {item.category} ·{' '}
                        {item.isPlaceholder ? 'Studio Preview' : 'SheeGlam Finish'}
                      </p>
                      <h3 className="font-display text-2xl text-[#080808]">{item.title}</h3>
                      {item.caption && (
                        <p className="text-xs text-neutral-600 mt-1 line-clamp-2">{item.caption}</p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-black/10">
                      <button
                        type="button"
                        onClick={() => {
                          startEditGalleryItem(item);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#080808] px-3 py-1.5 border border-black/15 hover:border-[#FF2D7A]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit Entry</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deleteGalleryItemAsAdmin(item.id);
                            if (editingGalleryId === item.id) resetGalleryForm();
                            await refreshCatalog();
                            setActionMessage(`Removed "${item.title}" from Gallery.`);
                          } catch (err) {
                            setActionMessage(
                              err instanceof Error ? err.message : 'Failed to remove gallery item.'
                            );
                          }
                        }}
                        className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-[#FF2D7A]"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: STAFF MANAGEMENT */}
        {activeTab === 'staff' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handleAddStaff}
              className="lg:col-span-5 bg-[#FFF3F7] border border-black/12 p-6 space-y-4"
            >
              <h2 className="font-display text-3xl font-semibold text-[#080808]">
                Add Stylist / Technician
              </h2>
              <input
                type="text"
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="Full Name"
                className="w-full h-11 px-4 bg-white border border-black/15 text-sm text-[#080808]"
              />
              <input
                type="text"
                required
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value)}
                placeholder="Role (e.g., Senior Nail Artist)"
                className="w-full h-11 px-4 bg-white border border-black/15 text-sm text-[#080808]"
              />
              <textarea
                rows={3}
                value={staffBio}
                onChange={(e) => setStaffBio(e.target.value)}
                placeholder="Short bio & specialties"
                className="w-full px-4 py-2.5 bg-white border border-black/15 text-sm text-[#080808]"
              />
              <div>
                <p className="text-xs font-semibold text-neutral-600 mb-2">Specialties</p>
                <div className="flex flex-wrap gap-2">
                  {services.map((s) => {
                    const active = staffSpecialties.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          setStaffSpecialties((prev) =>
                            prev.includes(s.id)
                              ? prev.filter((x) => x !== s.id)
                              : [...prev, s.id]
                          )
                        }
                        className={`px-3 py-1.5 text-xs font-semibold border ${
                          active
                            ? 'bg-[#FF2D7A] border-[#FF2D7A] text-white'
                            : 'bg-white border-black/15 text-neutral-700'
                        }`}
                      >
                        {s.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <input
                type="text"
                value={staffAvatar}
                onChange={(e) => setStaffAvatar(e.target.value)}
                placeholder="Portrait image path or URL"
                className="w-full h-11 px-4 bg-white border border-black/15 text-xs text-[#080808]"
              />
              <button
                type="submit"
                disabled={savingStaff}
                className="w-full h-12 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
              >
                {savingStaff ? 'Saving...' : 'Add Staff Member'}
              </button>
            </form>

            <div className="lg:col-span-7 space-y-4">
              {staff.map((member) => (
                <div
                  key={member.id}
                  className="bg-white border border-black/12 p-5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 overflow-hidden bg-[#FFF3F7] shrink-0">
                      <SafeImage
                        src={member.avatarUrl}
                        alt={member.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-[#080808]">{member.name}</h3>
                      <p className="text-xs text-[#FF2D7A] font-medium">{member.role}</p>
                      <p className="text-xs text-neutral-500 mt-1">
                        Specialties: {member.specialties.join(', ')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await saveStaffAsAdmin({ ...member, isActive: !member.isActive });
                          await refreshCatalog();
                        } catch (err) {
                          setActionMessage(
                            err instanceof Error ? err.message : 'Failed to update staff status.'
                          );
                        }
                      }}
                      className="px-3 py-1.5 border border-black/15 text-xs font-semibold text-[#080808]"
                    >
                      {member.isActive ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await deleteStaffAsAdmin(member.id);
                          await refreshCatalog();
                        } catch (err) {
                          setActionMessage(
                            err instanceof Error ? err.message : 'Failed to remove staff member.'
                          );
                        }
                      }}
                      className="text-neutral-500 hover:text-[#FF2D7A]"
                      aria-label={`Remove ${member.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 6: SALON SETTINGS, HOURS & BLOCKED DATES */}
        {activeTab === 'schedule' && (
          <form onSubmit={handleSaveSettings} className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 space-y-6">
                <div className="bg-[#FFF3F7] border border-black/12 p-6 space-y-4">
                  <h2 className="font-display text-3xl font-semibold text-[#080808]">
                    Opening Hours &amp; Available Booking Days ({SALON_TIMEZONE})
                  </h2>
                  <div className="space-y-2.5">
                    {DAY_ORDER.map(({ key, label }) => {
                      const day = draftSettings.workingHours[key];
                      return (
                        <div
                          key={key}
                          className="grid grid-cols-12 gap-3 items-center bg-white p-3 border border-black/10 text-xs"
                        >
                          <span className="col-span-4 text-[#080808] font-semibold">{label}</span>
                          <input
                            type="time"
                            disabled={day.closed}
                            value={day.open}
                            onChange={(e) =>
                              setDraftSettings({
                                ...draftSettings,
                                workingHours: {
                                  ...draftSettings.workingHours,
                                  [key]: { ...day, open: e.target.value },
                                },
                              })
                            }
                            className="col-span-3 px-2 py-1.5 bg-white border border-black/15 text-[#080808] font-mono"
                          />
                          <input
                            type="time"
                            disabled={day.closed}
                            value={day.close}
                            onChange={(e) =>
                              setDraftSettings({
                                ...draftSettings,
                                workingHours: {
                                  ...draftSettings.workingHours,
                                  [key]: { ...day, close: e.target.value },
                                },
                              })
                            }
                            className="col-span-3 px-2 py-1.5 bg-white border border-black/15 text-[#080808] font-mono"
                          />
                          <label className="col-span-2 flex items-center gap-1.5 text-neutral-700">
                            <input
                              type="checkbox"
                              checked={day.closed}
                              onChange={(e) =>
                                setDraftSettings({
                                  ...draftSettings,
                                  workingHours: {
                                    ...draftSettings.workingHours,
                                    [key]: { ...day, closed: e.target.checked },
                                  },
                                })
                              }
                              className="accent-[#FF2D7A]"
                            />
                            Closed
                          </label>
                        </div>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-600 mb-1.5">
                        Appointment Start Interval
                      </label>
                      <select
                        value={draftSettings.slotIntervalMinutes}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            slotIntervalMinutes: Number(e.target.value),
                          })
                        }
                        className="w-full h-11 px-4 bg-white border border-black/15 text-sm text-[#080808]"
                      >
                        <option value={15}>Every 15 minutes</option>
                        <option value={30}>Every 30 minutes</option>
                        <option value={45}>Every 45 minutes</option>
                        <option value={60}>Every 60 minutes</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-600 mb-1.5">
                        Fallback Default Duration (Minutes)
                      </label>
                      <select
                        value={draftSettings.defaultAppointmentDurationMinutes ?? 60}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            defaultAppointmentDurationMinutes: Number(e.target.value),
                          })
                        }
                        className="w-full h-11 px-4 bg-white border border-black/15 text-sm text-[#080808]"
                      >
                        <option value={30}>30 minutes</option>
                        <option value={45}>45 minutes</option>
                        <option value={60}>60 minutes</option>
                        <option value={90}>90 minutes</option>
                        <option value={120}>120 minutes</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Salon Contact & WhatsApp Settings */}
                <div className="bg-white border border-black/12 p-6 space-y-4">
                  <h2 className="font-display text-3xl font-semibold text-[#080808]">
                    WhatsApp Business Number &amp; Salon Contact Details
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-600 mb-1">
                        Business WhatsApp Number (International Digits)
                      </label>
                      <input
                        type="text"
                        value={draftSettings.whatsappNumber}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, whatsappNumber: e.target.value })
                        }
                        placeholder="254712020151"
                        className="w-full h-10 px-3 bg-white border border-black/15 text-xs font-mono text-[#080808]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-600 mb-1">
                        Public Phone Display
                      </label>
                      <input
                        type="text"
                        value={draftSettings.phoneDisplay}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, phoneDisplay: e.target.value })
                        }
                        placeholder="0712 020 151"
                        className="w-full h-10 px-3 bg-white border border-black/15 text-xs font-mono text-[#080808]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-600 mb-1">
                      Salon Location Address
                    </label>
                    <input
                      type="text"
                      value={draftSettings.address}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, address: e.target.value })
                      }
                      className="w-full h-10 px-3 bg-white border border-black/15 text-xs text-[#080808]"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 pt-2 border-t border-black/10">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-600 mb-1">
                        Instagram URL
                      </label>
                      <input
                        type="url"
                        maxLength={300}
                        value={draftSettings.instagramUrl}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, instagramUrl: e.target.value })
                        }
                        className="w-full h-10 px-3 bg-white border border-black/15 text-xs text-[#080808]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-600 mb-1">
                        TikTok URL
                      </label>
                      <input
                        type="url"
                        maxLength={300}
                        value={draftSettings.tiktokUrl}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, tiktokUrl: e.target.value })
                        }
                        className="w-full h-10 px-3 bg-white border border-black/15 text-xs text-[#080808]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-600 mb-1">
                        Facebook URL
                      </label>
                      <input
                        type="url"
                        maxLength={300}
                        value={draftSettings.facebookUrl || ''}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, facebookUrl: e.target.value })
                        }
                        className="w-full h-10 px-3 bg-white border border-black/15 text-xs text-[#080808]"
                      />
                    </div>
                  </div>
                </div>

                {/* Booking Approval Preferences */}
                <div className="bg-white border border-black/12 p-6 space-y-4">
                  <h2 className="font-display text-3xl font-semibold text-[#080808]">
                    Booking Approval Preferences
                  </h2>
                  <label className="flex items-start gap-2.5 text-xs text-[#080808]">
                    <input
                      type="checkbox"
                      checked={draftSettings.requireManualApproval ?? true}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          requireManualApproval: e.target.checked,
                        })
                      }
                      className="mt-0.5 accent-[#FF2D7A]"
                    />
                    <span>
                      <strong>Require Manual Salon Approval:</strong> All online customer requests
                      start as <strong>PENDING</strong> and require coordinator approval before
                      confirmation or calendar sync.
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5 text-xs text-[#080808]">
                    <input
                      type="checkbox"
                      checked={draftSettings.autoSyncGoogleCalendar ?? true}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          autoSyncGoogleCalendar: e.target.checked,
                        })
                      }
                      className="mt-0.5 accent-[#FF2D7A]"
                    />
                    <span>
                      <strong>Prompt Google Calendar Sync on Approval/Changes:</strong> Prompt
                      to create, reschedule, or remove events in the configured SheeGlam Google
                      Calendar when connected.
                    </span>
                  </label>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-600 mb-1">
                      Pending Confirmation Notice Shown to Customers
                    </label>
                    <textarea
                      rows={2}
                      value={draftSettings.bookingConfirmationNotice ?? ''}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          bookingConfirmationNotice: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 bg-white border border-black/15 text-xs text-[#080808]"
                    />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 space-y-6">
                <div className="bg-white border border-black/12 p-6 space-y-4">
                  <h2 className="font-display text-3xl font-semibold text-[#080808]">
                    Blocked Unavailable Dates
                  </h2>
                  <div className="flex gap-2">
                    <input
                      type="date"
                      value={newBlockedDate}
                      onChange={(e) => setNewBlockedDate(e.target.value)}
                      className="flex-1 h-10 px-3 bg-white border border-black/15 text-xs font-mono text-[#080808]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          newBlockedDate &&
                          !draftSettings.blockedDates.includes(newBlockedDate)
                        ) {
                          setDraftSettings({
                            ...draftSettings,
                            blockedDates: [...draftSettings.blockedDates, newBlockedDate].sort(),
                          });
                          setNewBlockedDate('');
                        }
                      }}
                      className="px-4 h-10 bg-[#080808] text-white text-xs font-semibold"
                    >
                      Block Date
                    </button>
                  </div>

                  {draftSettings.blockedDates.length === 0 ? (
                    <p className="text-xs text-neutral-500">No dates currently blocked.</p>
                  ) : (
                    <ul className="space-y-2">
                      {draftSettings.blockedDates.map((d) => (
                        <li
                          key={d}
                          className="flex items-center justify-between px-3 py-2 bg-[#FFF3F7] border border-black/10 text-xs font-mono text-[#080808]"
                        >
                          <span>{d}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftSettings({
                                ...draftSettings,
                                blockedDates: draftSettings.blockedDates.filter((x) => x !== d),
                              })
                            }
                            className="text-neutral-600 hover:text-[#FF2D7A]"
                          >
                            Unblock
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="bg-white border border-black/12 p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-3xl font-semibold text-[#080808]">
                      Studio Spotlight Banner
                    </h2>
                    <label className="flex items-center gap-2 text-xs text-[#080808]">
                      <input
                        type="checkbox"
                        checked={draftSettings.promoActive}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, promoActive: e.target.checked })
                        }
                        className="accent-[#FF2D7A]"
                      />
                      Active
                    </label>
                  </div>
                  <input
                    type="text"
                    value={draftSettings.promoTitle}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, promoTitle: e.target.value })
                    }
                    placeholder="Promo Title"
                    className="w-full h-10 px-3 bg-white border border-black/15 text-xs text-[#080808]"
                  />
                  <textarea
                    rows={3}
                    value={draftSettings.promoText}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, promoText: e.target.value })
                    }
                    placeholder="Promo message"
                    className="w-full px-3 py-2 bg-white border border-black/15 text-xs text-[#080808]"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="px-8 py-4 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold uppercase tracking-[0.16em] transition-colors"
            >
              {savingSettings ? 'Saving Settings...' : 'Save Salon Settings'}
            </button>
          </form>
        )}

        {/* TAB 7: GOOGLE CALENDAR, WHATSAPP & SPARK INTEGRATIONS */}
        {activeTab === 'integrations' && (
          <div className="space-y-8">
            {/* Google Calendar Connection & Dedicated Calendar Setup */}
            <div className="bg-white border border-black/12 p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/10 pb-5">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-[#FF2D7A] font-semibold mb-1">
                    Google Calendar Integration ({SALON_TIMEZONE})
                  </p>
                  <h2 className="font-display text-3xl font-semibold text-[#080808]">
                    Dedicated SheeGlam Appointment Calendar
                  </h2>
                </div>
                <span
                  className={`px-3 py-1.5 text-xs font-semibold border ${
                    calendarConnected
                      ? 'text-emerald-800 border-emerald-300 bg-emerald-50'
                      : 'text-amber-800 border-amber-300 bg-amber-50'
                  }`}
                >
                  {calendarConnected
                    ? 'Connected (Session Authorized)'
                    : 'Not Connected — Authorization Required'}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 space-y-4">
                  <p className="text-sm text-neutral-700 leading-relaxed">
                    Connect your Google account to create or choose a dedicated{' '}
                    <strong>SheeGlam Appointments</strong> calendar. When you approve, reschedule,
                    or cancel a booking in the Appointments tab, you can sync the event with
                    start/end times in Nairobi time (EAT).
                  </p>

                  <div className="flex flex-wrap items-center gap-3">
                    {!calendarConnected ? (
                      <button
                        type="button"
                        disabled={calendarConnecting}
                        onClick={async () => {
                          setActionMessage(null);
                          try {
                            const token = await connectGoogleCalendar();
                            if (token) {
                              await handleLoadUserCalendars(token);
                              setActionMessage(
                                'Google Calendar authorized for this session. Select or create a dedicated SheeGlam calendar below.'
                              );
                            }
                          } catch (err) {
                            setActionMessage(
                              err instanceof Error
                                ? err.message
                                : 'Could not authorize Google Calendar.'
                            );
                          }
                        }}
                        className="inline-flex items-center gap-3 px-5 py-3 bg-white border border-black/25 hover:border-[#080808] text-[#080808] text-xs font-semibold transition-colors"
                      >
                        <svg
                          className="w-4 h-4 shrink-0"
                          viewBox="0 0 48 48"
                          aria-hidden="true"
                        >
                          <path
                            fill="#EA4335"
                            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                          />
                          <path
                            fill="#4285F4"
                            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                          />
                          <path
                            fill="#34A853"
                            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                          />
                        </svg>
                        <span>
                          {calendarConnecting
                            ? 'Connecting Google Calendar...'
                            : 'Sign in with Google to Connect Calendar'}
                        </span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleLoadUserCalendars()}
                          disabled={loadingCalendars}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#080808] text-white text-xs font-semibold"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          {loadingCalendars ? 'Loading Calendars...' : 'Refresh Calendar List'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            disconnectGoogleCalendar();
                            setUserCalendars([]);
                          }}
                          className="px-4 py-2.5 border border-black/15 text-xs font-semibold text-neutral-700 hover:border-[#FF2D7A]"
                        >
                          Disconnect Session
                        </button>
                      </>
                    )}
                  </div>

                  <p className="text-[11px] text-neutral-500 leading-relaxed">
                    Security note: Google Calendar OAuth tokens are held strictly in memory for your
                    current admin session and are cleared automatically on sign-out or page reload.
                  </p>
                </div>

                <div className="lg:col-span-6 bg-[#FFF3F7] border border-black/10 p-5 space-y-4">
                  <p className="text-xs font-semibold text-[#080808]">
                    Active Target Calendar:{' '}
                    <span className="font-mono text-[#FF2D7A]">
                      {settings.googleCalendarId
                        ? `${settings.googleCalendarName || settings.googleCalendarId}`
                        : 'Not selected yet'}
                    </span>
                  </p>

                  {calendarConnected && (
                    <>
                      {userCalendars.length > 0 && (
                        <div>
                          <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                            Select Existing Google Calendar
                          </label>
                          <div className="flex gap-2">
                            <select
                              value={settings.googleCalendarId || ''}
                              onChange={async (e) => {
                                const chosenId = e.target.value;
                                const calObj = userCalendars.find((c) => c.id === chosenId);
                                if (!calObj) return;
                                const nextSettings: SalonSettings = {
                                  ...settings,
                                  googleCalendarId: calObj.id,
                                  googleCalendarName: calObj.summary,
                                };
                                await saveSalonSettingsAsAdmin(nextSettings);
                                await refreshCatalog();
                                setActionMessage(`Selected Google Calendar "${calObj.summary}".`);
                              }}
                              className="flex-1 h-10 px-3 bg-white border border-black/15 text-xs text-[#080808]"
                            >
                              <option value="">— Choose a Calendar —</option>
                              {userCalendars.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.summary} {c.primary ? '(Primary)' : ''}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}

                      <div className="pt-2 border-t border-black/10 space-y-2">
                        <label className="block text-[11px] font-semibold text-neutral-600">
                          Or Create a Dedicated SheeGlam Secondary Calendar
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={newCalendarName}
                            onChange={(e) => setNewCalendarName(e.target.value)}
                            placeholder="SheeGlam Appointments"
                            className="flex-1 h-10 px-3 bg-white border border-black/15 text-xs text-[#080808]"
                          />
                          <button
                            type="button"
                            disabled={creatingCalendar}
                            onClick={async () => {
                              const token = getCalendarAccessToken();
                              if (!token) return;
                              setCreatingCalendar(true);
                              try {
                                const created = await createDedicatedSheeGlamCalendar(
                                  token,
                                  newCalendarName
                                );
                                await saveSalonSettingsAsAdmin({
                                  ...settings,
                                  googleCalendarId: created.id,
                                  googleCalendarName: created.summary,
                                });
                                await refreshCatalog();
                                await handleLoadUserCalendars(token);
                                setActionMessage(
                                  `Created dedicated Google Calendar "${created.summary}" (${SALON_TIMEZONE}).`
                                );
                              } catch (err) {
                                setActionMessage(
                                  err instanceof Error
                                    ? err.message
                                    : 'Failed to create Google Calendar.'
                                );
                              } finally {
                                setCreatingCalendar(false);
                              }
                            }}
                            className="px-4 h-10 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold transition-colors"
                          >
                            {creatingCalendar ? 'Creating...' : 'Create Calendar'}
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Zero-API Built-In Notifications & Optional Channels */}
            <div className="bg-[#FFF3F7] border border-black/12 p-6 sm:p-10 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-3xl font-semibold text-[#080808] mb-2">
                    Zero-API Live Booking Notifications
                  </h2>
                  <p className="text-sm text-neutral-700">
                    Get notified the instant a client books—no paid messaging APIs, third-party
                    platforms, or API keys needed. Currently monitoring{' '}
                    <strong className="font-mono text-[#FF2D7A]">{pendingBookingsCount}</strong>{' '}
                    pending request{pendingBookingsCount === 1 ? '' : 's'} live.
                  </p>
                </div>
                {browserNotifyPermission !== 'unsupported' &&
                  browserNotifyPermission !== 'granted' && (
                    <button
                      type="button"
                      onClick={() => {
                        void requestBrowserNotifications();
                      }}
                      className="inline-flex items-center gap-2 px-5 py-3 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold uppercase tracking-wider transition-colors shrink-0"
                    >
                      <Bell className="w-4 h-4" aria-hidden="true" />
                      <span>Enable Browser Push Alerts</span>
                    </button>
                  )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-5 bg-white border border-black/10">
                  <p className="text-xs text-neutral-500 mb-1">Live Dashboard &amp; Sound Alerts</p>
                  <p className="text-sm font-semibold text-emerald-700">
                    Active Automatically (Zero Setup)
                  </p>
                  <p className="text-[11px] text-neutral-600 mt-1">
                    Keep this dashboard open to receive instant pop-up banners, pending badge
                    counts, and a sound chime ({soundAlertsEnabled ? 'Chime On' : 'Muted'}).
                  </p>
                </div>
                <div className="p-5 bg-white border border-black/10">
                  <p className="text-xs text-neutral-500 mb-1">Desktop / Mobile Browser Push</p>
                  <p className="text-sm font-semibold text-[#080808]">
                    {browserNotifyPermission === 'granted'
                      ? 'Enabled & Active'
                      : browserNotifyPermission === 'denied'
                      ? 'Blocked in Browser Settings'
                      : browserNotifyPermission === 'unsupported'
                      ? 'Not Supported on This Browser'
                      : 'Ready — Click "Enable Browser Alerts"'}
                  </p>
                  <p className="text-[11px] text-neutral-600 mt-1">
                    Uses built-in browser notifications—no API keys or accounts required.
                  </p>
                </div>
                <div className="p-5 bg-white border border-black/10">
                  <p className="text-xs text-neutral-500 mb-1">WhatsApp One-Tap Handoff</p>
                  <p className="text-sm font-semibold text-emerald-700">
                    Click-to-Chat (wa.me) Active
                  </p>
                  <p className="text-[11px] text-neutral-500 mt-1 font-mono">
                    Business: {settings.whatsappNumber}
                    {integrationStatus?.emailConfigured ? ' · Server Email Active' : ''}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Explicit Confirmation Modal Before Modifying Google Calendar */}
      {pendingCalendarDialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="calendar-confirm-title"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-black/15 max-w-md w-full p-6 sm:p-8 space-y-5">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-[#FF2D7A] font-semibold mb-1">
                Google Calendar Confirmation
              </p>
              <h3 id="calendar-confirm-title" className="font-display text-2xl font-semibold text-[#080808]">
                {pendingCalendarDialog.calendarAction === 'delete'
                  ? 'Remove Event from Google Calendar?'
                  : pendingCalendarDialog.booking.googleCalendarEventId
                  ? 'Update Event in Google Calendar?'
                  : 'Create Event in Google Calendar?'}
              </h3>
            </div>

            <div className="bg-[#FFF3F7] border border-black/10 p-4 text-xs space-y-1.5 text-[#080808]">
              <p>
                <strong>Booking:</strong> {pendingCalendarDialog.booking.referenceCode} —{' '}
                {pendingCalendarDialog.booking.customerName}
              </p>
              <p>
                <strong>Action:</strong> Update status to{' '}
                <span className="font-semibold">{pendingCalendarDialog.nextStatus}</span>
              </p>
              <p>
                <strong>Calendar:</strong>{' '}
                {settings.googleCalendarName ||
                  pendingCalendarDialog.booking.googleCalendarId ||
                  settings.googleCalendarId}
              </p>
              <p>
                <strong>Time ({SALON_TIMEZONE}):</strong> {pendingCalendarDialog.rescheduleDate} ·{' '}
                {pendingCalendarDialog.rescheduleTime} –{' '}
                {computeEndTime(
                  pendingCalendarDialog.rescheduleTime,
                  pendingCalendarDialog.durationMinutes
                )}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={savingBooking}
                onClick={() => void commitBookingAndOptionalCalendar(pendingCalendarDialog, true)}
                className="flex-1 py-3 px-4 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold uppercase tracking-wider transition-colors"
              >
                {savingBooking ? 'Syncing...' : 'Confirm & Sync Calendar'}
              </button>
              <button
                type="button"
                disabled={savingBooking}
                onClick={() => void commitBookingAndOptionalCalendar(pendingCalendarDialog, false)}
                className="py-3 px-4 border border-black/20 text-[#080808] hover:border-[#080808] text-xs font-semibold"
              >
                Firestore Only
              </button>
              <button
                type="button"
                disabled={savingBooking}
                onClick={() => setPendingCalendarDialog(null)}
                className="py-3 px-4 text-xs text-neutral-500 hover:text-[#080808]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
