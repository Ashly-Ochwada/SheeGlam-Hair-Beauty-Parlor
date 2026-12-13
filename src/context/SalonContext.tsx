import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {
  DEFAULT_GALLERY,
  DEFAULT_SALON_SETTINGS,
  DEFAULT_SERVICES,
  DEFAULT_STAFF,
} from '../data/defaultSalonData';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, db, googleProvider } from '../lib/firebase';
import {
  authorizeGoogleCalendar,
  clearCalendarAccessToken,
  hasCalendarAccessToken,
} from '../lib/googleCalendarService';
import { fetchPublicCatalog } from '../lib/salonService';
import { GalleryItem, SalonSettings, ServiceCategory, StaffMember } from '../types/salon';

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
