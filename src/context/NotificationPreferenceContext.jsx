import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { userAPI } from '../services/api';
import { useAuth } from './AuthContext';
import { getSessionGeneration, getActiveEmail, normalizeEmailKey, isAuthRoute } from '../utils/tokenStorage';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_SETTINGS_EVENT,
  resolveNotificationScopeEmail,
  getNotificationStorageKey,
  getStoredNotificationPreferences,
  saveStoredNotificationPreferences,
  extractNotificationPreferencesFromResponse,
} from '../utils/notificationSettings';

const NotificationPreferenceContext = createContext();

export const NotificationPreferenceProvider = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const activeAccountEmail = resolveNotificationScopeEmail(user?.email);

  const [preferences, setPreferences] = useState(() =>
    isAuthenticated ? getStoredNotificationPreferences(activeAccountEmail) : { ...DEFAULT_NOTIFICATION_PREFERENCES }
  );
  const [loading, setLoading] = useState(false);
  const fetchGenRef = useRef(0);
  const activeEmailRef = useRef(activeAccountEmail);
  activeEmailRef.current = activeAccountEmail;

  const fetchPreferences = useCallback(async () => {
    if (!isAuthenticated || isAuthRoute()) return;
    const reqGen = ++fetchGenRef.current;
    const startedSessionGen = getSessionGeneration();
    const startedEmail = normalizeEmailKey(user?.email || getActiveEmail());

    try {
      setLoading(true);
      const res = await userAPI.getSettings();
      if (
        reqGen !== fetchGenRef.current ||
        getSessionGeneration() !== startedSessionGen ||
        normalizeEmailKey(getActiveEmail()) !== startedEmail
      ) {
        return;
      }

      if (res?.data?.success || res?.status === 200) {
        const extracted = extractNotificationPreferencesFromResponse(res);
        if (extracted) {
          setPreferences((prev) => {
            const next = { ...prev, ...extracted };
            saveStoredNotificationPreferences(startedEmail, next);
            return next;
          });
        }
      }
    } catch (err) {
      // Preserve existing account preference instead of resetting to defaults on temporary errors
      console.warn('Failed to fetch notification preferences from backend:', err);
    } finally {
      if (reqGen === fetchGenRef.current) {
        setLoading(false);
      }
    }
  }, [isAuthenticated, user?.email]);

  useEffect(() => {
    if (isAuthenticated && activeAccountEmail && !isAuthRoute()) {
      // Pre-hydrate immediately with this account's last confirmed preference while server loads
      setPreferences(getStoredNotificationPreferences(activeAccountEmail));
      fetchPreferences();
    } else {
      fetchGenRef.current += 1;
      setPreferences({ ...DEFAULT_NOTIFICATION_PREFERENCES });
    }
  }, [isAuthenticated, activeAccountEmail, fetchPreferences]);

  // Listen to window events and cross-tab storage updates for preference changes
  useEffect(() => {
    const handleSettingsChanged = (e) => {
      const detail = e?.detail || {};
      const eventEmail = detail.email ? normalizeEmailKey(detail.email) : '';
      if (eventEmail && activeEmailRef.current && eventEmail !== activeEmailRef.current) {
        return;
      }

      fetchGenRef.current += 1;
      const targetEmail = activeEmailRef.current;

      if (detail.preferences && typeof detail.preferences === 'object') {
        setPreferences((prev) => {
          const next = { ...prev, ...detail.preferences };
          if (targetEmail) saveStoredNotificationPreferences(targetEmail, next);
          return next;
        });
        return;
      }

      const { key, value } = detail;
      if (key && value !== undefined) {
        setPreferences((prev) => {
          const next = { ...prev, [key]: Boolean(value) };
          if (targetEmail) saveStoredNotificationPreferences(targetEmail, next);
          return next;
        });
      }
    };

    const handleStorageChanged = (e) => {
      if (!e || e.key === null) return;
      const targetEmail = activeEmailRef.current;
      if (targetEmail && e.key === getNotificationStorageKey(targetEmail)) {
        fetchGenRef.current += 1;
        setPreferences(getStoredNotificationPreferences(targetEmail));
      }
    };

    window.addEventListener(NOTIFICATION_SETTINGS_EVENT, handleSettingsChanged);
    window.addEventListener('storage', handleStorageChanged);
    return () => {
      window.removeEventListener(NOTIFICATION_SETTINGS_EVENT, handleSettingsChanged);
      window.removeEventListener('storage', handleStorageChanged);
    };
  }, []);

  const updatePreference = useCallback((key, value, accountEmail = null) => {
    if (!key || value === undefined) return;
    fetchGenRef.current += 1;
    const targetEmail = resolveNotificationScopeEmail(accountEmail || activeEmailRef.current);
    setPreferences((prev) => {
      const next = { ...prev, [key]: Boolean(value) };
      if (targetEmail) {
        saveStoredNotificationPreferences(targetEmail, next);
      }
      return next;
    });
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
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      loading: false,
      fetchPreferences: () => {},
      updatePreference: () => {},
    };
  }
  return context;
};
