import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  DEFAULT_GALLERY,
  DEFAULT_SALON_SETTINGS,
  DEFAULT_SERVICES,
  DEFAULT_STAFF,
} from '../data/defaultSalonData';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  authorizeGoogleCalendar,
  clearCalendarAccessToken,
  hasCalendarAccessToken,
} from '../lib/googleCalendarService';
import { fetchPublicCatalog } from '../lib/salonService';
import {
  BookingRecord,
  GalleryItem,
  SalonSettings,
  ServiceCategory,
  StaffMember,
} from '../types/salon';

const SOUND_PREF_KEY = 'sheeglam_admin_sound_alerts';

function getBrowserNotificationStatus(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

function playBookingChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [880, 1174.66]; // Crisp A5 -> D6 chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.38);
    });

    setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 1000);
  } catch {
    // Ignore browser autoplay restrictions
  }
}

interface SalonContextValue {
  services: ServiceCategory[];
  staff: StaffMember[];
  gallery: GalleryItem[];
  settings: SalonSettings;
  catalogLoaded: boolean;
  fromDatabase: boolean;
  refreshCatalog: () => Promise<void>;
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  authError: string | null;
  signInAdmin: () => Promise<void>;
  signOutAdmin: () => Promise<void>;
  calendarConnected: boolean;
  calendarConnecting: boolean;
  connectGoogleCalendar: () => Promise<string | null>;
  disconnectGoogleCalendar: () => void;
  pendingBookingsCount: number;
  latestNewBooking: BookingRecord | null;
  dismissNewBookingAlert: () => void;
  browserNotifyPermission: NotificationPermission | 'unsupported';
  requestBrowserNotifications: () => Promise<NotificationPermission | 'unsupported'>;
  soundAlertsEnabled: boolean;
  toggleSoundAlerts: () => void;
}

const SalonContext = createContext<SalonContextValue | null>(null);

export function SalonProvider({ children }: { children: React.ReactNode }) {
  const [services, setServices] = useState<ServiceCategory[]>(DEFAULT_SERVICES);
  const [staff, setStaff] = useState<StaffMember[]>(DEFAULT_STAFF);
  const [gallery, setGallery] = useState<GalleryItem[]>(DEFAULT_GALLERY);
  const [settings, setSettings] = useState<SalonSettings>(DEFAULT_SALON_SETTINGS);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [fromDatabase, setFromDatabase] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [calendarConnected, setCalendarConnected] = useState<boolean>(() =>
    hasCalendarAccessToken()
  );
  const [calendarConnecting, setCalendarConnecting] = useState(false);

  const [pendingBookingsCount, setPendingBookingsCount] = useState(0);
  const [latestNewBooking, setLatestNewBooking] = useState<BookingRecord | null>(null);
  const [browserNotifyPermission, setBrowserNotifyPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getBrowserNotificationStatus());
  const [soundAlertsEnabled, setSoundAlertsEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      return window.localStorage.getItem(SOUND_PREF_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const soundAlertsRef = useRef(soundAlertsEnabled);
  useEffect(() => {
    soundAlertsRef.current = soundAlertsEnabled;
  }, [soundAlertsEnabled]);

  const refreshCatalog = useCallback(async () => {
    const data = await fetchPublicCatalog();
    setServices(data.services);
    setStaff(data.staff);
    setGallery(data.gallery);
    setSettings({
      ...DEFAULT_SALON_SETTINGS,
      ...data.settings,
      workingHours: {
        ...DEFAULT_SALON_SETTINGS.workingHours,
        ...(data.settings?.workingHours || {}),
      },
    });
    setFromDatabase(data.fromDatabase);
    setCatalogLoaded(true);
  }, []);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);
      if (!nextUser) {
        clearCalendarAccessToken();
        setCalendarConnected(false);
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }

      setCalendarConnected(hasCalendarAccessToken());

      const emailMatch =
        nextUser.emailVerified &&
        nextUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

      if (emailMatch) {
        setIsAdmin(true);
        setAuthReady(true);
        return;
      }

      try {
        const adminDoc = await getDoc(doc(db, 'admins', nextUser.uid));
        setIsAdmin(nextUser.emailVerified && adminDoc.exists());
      } catch {
        setIsAdmin(false);
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, []);

  // Zero-API real-time pending booking notifications strictly for authenticated admins
  useEffect(() => {
    if (!authReady || !isAdmin) {
      setPendingBookingsCount(0);
      setLatestNewBooking(null);
      return;
    }

    const knownPendingIds = new Set<string>();
    let initialSnapshotProcessed = false;

    const pendingQuery = query(
      collection(db, 'bookings'),
      where('status', '==', 'Pending'),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      pendingQuery,
      (snap) => {
        const docs = snap.docs.map((d) => d.data() as BookingRecord);
        setPendingBookingsCount(docs.length);

        if (!initialSnapshotProcessed) {
          for (const docItem of docs) {
            knownPendingIds.add(docItem.id);
          }
          initialSnapshotProcessed = true;
          return;
        }

        const newlyAdded = docs.filter((docItem) => !knownPendingIds.has(docItem.id));
        for (const docItem of docs) {
          knownPendingIds.add(docItem.id);
        }

        if (newlyAdded.length > 0) {
          const newest = newlyAdded[0];
          setLatestNewBooking(newest);

          if (soundAlertsRef.current) {
            playBookingChime();
          }

          if (typeof window !== 'undefined' && 'Notification' in window) {
            setBrowserNotifyPermission(Notification.permission);
            if (Notification.permission === 'granted') {
              try {
                const notification = new Notification(
                  `New SheeGlam Booking · ${newest.referenceCode}`,
                  {
                    body: `${newest.customerName} booked ${newest.serviceName} for ${newest.appointmentDate} at ${newest.appointmentTime}.`,
                    tag: `sheeglam-booking-${newest.id}`,
                  }
                );
                notification.onclick = () => {
                  window.focus();
                  notification.close();
                };
              } catch {
                // Fallback gracefully to in-app alert banner if browser blocks Notification constructor
              }
            }
          }
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'bookings');
        } catch {
          // Structured error logged by handleFirestoreError without crashing background listener
        }
      }
    );

    return () => {
      unsubscribe();
    };
  }, [authReady, isAdmin]);

  const dismissNewBookingAlert = useCallback(() => {
    setLatestNewBooking(null);
  }, []);

  const requestBrowserNotifications = useCallback(async (): Promise<
    NotificationPermission | 'unsupported'
  > => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserNotifyPermission('unsupported');
      return 'unsupported';
    }
    try {
      const result = await Notification.requestPermission();
      setBrowserNotifyPermission(result);
      if (result === 'granted') {
        playBookingChime();
      }
      return result;
    } catch {
      const current = getBrowserNotificationStatus();
      setBrowserNotifyPermission(current);
      return current;
    }
  }, []);

  const toggleSoundAlerts = useCallback(() => {
    setSoundAlertsEnabled((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(SOUND_PREF_KEY, String(next));
        } catch {
          // Ignore storage failure
        }
      }
      if (next) {
        playBookingChime();
      }
      return next;
    });
  }, []);

  const signInAdmin = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
    }
  }, []);

  const signOutAdmin = useCallback(async () => {
    clearCalendarAccessToken();
    setCalendarConnected(false);
    await signOut(auth);
  }, []);

  const connectGoogleCalendar = useCallback(async (): Promise<string | null> => {
    setCalendarConnecting(true);
    try {
      const token = await authorizeGoogleCalendar();
      setCalendarConnected(true);
      return token;
    } finally {
      setCalendarConnecting(false);
    }
  }, []);

  const disconnectGoogleCalendar = useCallback(() => {
    clearCalendarAccessToken();
    setCalendarConnected(false);
  }, []);

  return (
    <SalonContext.Provider
      value={{
        services,
        staff,
        gallery,
        settings,
        catalogLoaded,
        fromDatabase,
        refreshCatalog,
        user,
        authReady,
        isAdmin,
        authError,
        signInAdmin,
        signOutAdmin,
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
      }}
    >
      {children}
    </SalonContext.Provider>
  );
}

export function useSalon() {
  const ctx = useContext(SalonContext);
  if (!ctx) {
    throw new Error('useSalon must be used inside SalonProvider');
  }
  return ctx;
}
