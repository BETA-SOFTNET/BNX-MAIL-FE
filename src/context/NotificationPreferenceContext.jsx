import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { userAPI } from '../services/api';
import { useAuth } from './AuthContext';
import { getSessionGeneration, getActiveEmail, normalizeEmailKey, isAuthRoute } from '../utils/tokenStorage';

const DEFAULT_PREFERENCES = {
  inboxNotifications: true,
  sentNotifications: false,
  starredNotifications: true,
  snoozedNotifications: true,
  desktopNotifications: false,
};

const NotificationPreferenceContext = createContext();

export const NotificationPreferenceProvider = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [loading, setLoading] = useState(false);
  const isFetchingRef = useRef(false);

  // Fetch preferences from existing backend API (no localStorage/sessionStorage)
  const fetchPreferences = useCallback(async () => {
    if (!isAuthenticated || isAuthRoute() || isFetchingRef.current) return;
    const startedGen = getSessionGeneration();
    const startedEmail = normalizeEmailKey(user?.email || getActiveEmail());
    try {
      isFetchingRef.current = true;
      setLoading(true);
      const res = await userAPI.getSettings();
      if (getSessionGeneration() !== startedGen || normalizeEmailKey(getActiveEmail()) !== startedEmail) {
        return;
      }
      const d = res.data?.data || res.data || {};
      setPreferences({
        inboxNotifications: d.inboxNotifications ?? true,
        sentNotifications: d.sentNotifications ?? false,
        starredNotifications: d.starredNotifications ?? true,
        snoozedNotifications: d.snoozedNotifications ?? true,
        desktopNotifications: d.desktopNotifications ?? false,
      });
    } catch (err) {
      console.warn("Failed to fetch notification preferences from backend:", err);
    } finally {
      setLoading(false);
      isFetchingRef.current = false;
    }
  }, [isAuthenticated, user?.email]);

  useEffect(() => {
    if (isAuthenticated && user?.email && !isAuthRoute()) {
      setPreferences(DEFAULT_PREFERENCES);
      fetchPreferences();
    } else {
      setPreferences(DEFAULT_PREFERENCES);
    }
  }, [isAuthenticated, user?.email, fetchPreferences]);

  // Listen to window events for preference changes
  useEffect(() => {
    const handleSettingsChanged = (e) => {
      const { key, value } = e.detail || {};
      if (key && value !== undefined) {
        setPreferences(prev => ({
          ...prev,
          [key]: value
        }));
      }
    };

    window.addEventListener('bnx_notification_settings_changed', handleSettingsChanged);
    return () => window.removeEventListener('bnx_notification_settings_changed', handleSettingsChanged);
  }, []);

  const updatePreference = useCallback((key, value) => {
    setPreferences(prev => ({
      ...prev,
      [key]: value
    }));
  }, []);

  const value = {
    ...preferences,
    loading,
    fetchPreferences,
    updatePreference,
  };

  return (
    <NotificationPreferenceContext.Provider value={value}>
      {children}
    </NotificationPreferenceContext.Provider>
  );
};

export const useNotificationPreferences = () => {
  const context = useContext(NotificationPreferenceContext);
  if (!context) {
    return {
      inboxNotifications: true,
      sentNotifications: false,
      starredNotifications: true,
      snoozedNotifications: true,
      desktopNotifications: false,
      loading: false,
      fetchPreferences: () => {},
      updatePreference: () => {},
    };
  }
  return context;
};

