import React, { createContext, useState, useContext, useEffect, useRef } from 'react';
import { authAPI, userAPI, refreshAccessToken, parseJwt, resetRefreshState, clearAllApiCaches, isSessionInvalidated } from '../services/api';
import {
    getAccessToken,
    getRefreshToken,
    getUserProfile,
    getActiveEmail,
    setAuthSession,
    setUserProfile,
    clearAuthSession,
    getStoredSessions,
    saveStoredSession,
    removeStoredSession,
    clearAllStoredSessions,
    getSessionGeneration,
    normalizeEmailKey,
    isAuthRoute,
    doesTokenMatchProfile,
    isJwtExpired
} from '../utils/tokenStorage';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;

        const verifyActiveSessionWithServer = async (token, expectedEmail, cachedProfile) => {
            const startedGen = getSessionGeneration();
            try {
                const res = await userAPI.getMe();
                if (cancelled || getSessionGeneration() !== startedGen) return;
                const me = res?.data?.data;
                if (!me || !me.email) return;

                // Ensure /api/users/me matches the JWT subject / userId
                if (!doesTokenMatchProfile(token, me)) {
                    console.error('[AUTH] /api/users/me identity does not match JWT subject. Clearing mismatched tab session.');
                    clearAuthSession();
                    clearAllApiCaches();
                    setIsAuthenticated(false);
                    setUser(null);
                    return;
                }

                const mergedProfile = {
                    ...(cachedProfile || {}),
                    ...me,
                    userId: me.userId ?? me.id ?? cachedProfile?.userId,
                    mailboxes: Array.isArray(me.mailboxes) && me.mailboxes.length > 0
                        ? me.mailboxes
                        : cachedProfile?.mailboxes
                };

                const canonicalEmail = normalizeEmailKey(mergedProfile.email || expectedEmail);
                setUserProfile(mergedProfile);
                if (canonicalEmail) {
                    saveStoredSession(canonicalEmail, { userProfile: mergedProfile });
                }
                setUser(mergedProfile);
            } catch (err) {
                // Keep cached session unless 401 handler already invalidated expired session
                console.debug('[AUTH] /api/users/me verification note:', err?.message);
            }
        };

        // 1. Check if the current browser tab already has an active session in sessionStorage
        const token = getAccessToken();
        const refreshToken = getRefreshToken();
        const profile = getUserProfile();
        const activeEmail = normalizeEmailKey(getActiveEmail());

        const isSessionDead =
            (refreshToken && isJwtExpired(refreshToken)) ||
            (token && isJwtExpired(token) && !refreshToken);

        if (isSessionDead) {
            if (activeEmail) removeStoredSession(activeEmail);
            clearAuthSession();
            clearAllApiCaches();
            setIsAuthenticated(false);
            setUser(null);
            setLoading(false);
            return () => { cancelled = true; };
        }

        if (token && profile && doesTokenMatchProfile(token, profile)) {
            setIsAuthenticated(true);
            setUser(profile);
            setLoading(false);
            if (!isAuthRoute()) {
                verifyActiveSessionWithServer(token, activeEmail, profile);
            }
            return () => { cancelled = true; };
        }

        // If tab has a token whose cached profile was missing or mismatched, recover profile from /api/users/me
        if (token && (!profile || !doesTokenMatchProfile(token, profile))) {
            const payload = parseJwt(token);
            const jwtEmail = normalizeEmailKey(payload?.sub || activeEmail);
            if (jwtEmail) {
                const minimalProfile = { email: jwtEmail, userId: payload?.userId };
                setAuthSession({
                    accessToken: token,
                    refreshToken: refreshToken || '',
                    userProfile: minimalProfile,
                    activeEmail: jwtEmail
                });
                setIsAuthenticated(true);
                setUser(minimalProfile);
                setLoading(false);
                verifyActiveSessionWithServer(token, jwtEmail, minimalProfile);
                return () => { cancelled = true; };
            }
        }

        // 2. Cold-start fallback: only restore stored session automatically on non-auth routes
        if (!isAuthRoute()) {
            const sessions = getStoredSessions();
            const emails = Object.keys(sessions);

            if (emails.length > 0) {
                const targetEmail = normalizeEmailKey((activeEmail && sessions[activeEmail]) ? activeEmail : emails[0]);
                const targetSession = sessions[targetEmail] || sessions[emails[0]];
                const targetRefresh = targetSession?.refreshToken || '';
                const isTargetDead =
                    (targetRefresh && isJwtExpired(targetRefresh)) ||
                    (targetSession?.accessToken && isJwtExpired(targetSession.accessToken) && !targetRefresh);

                if (isTargetDead) {
                    if (targetEmail) removeStoredSession(targetEmail);
                } else if (targetSession?.accessToken && targetSession?.userProfile &&
                    doesTokenMatchProfile(targetSession.accessToken, targetSession.userProfile)) {
                    setAuthSession({
                        accessToken: targetSession.accessToken,
                        refreshToken: targetRefresh,
                        userProfile: targetSession.userProfile,
                        activeEmail: targetEmail
                    });
                    setIsAuthenticated(true);
                    setUser(targetSession.userProfile);
                    setLoading(false);
                    verifyActiveSessionWithServer(targetSession.accessToken, targetEmail, targetSession.userProfile);
                    return () => { cancelled = true; };
                }
            }
        }

        setIsAuthenticated(false);
        setUser(null);
        setLoading(false);
        return () => { cancelled = true; };
    }, []);

    // Automatic Proactive Background Token Renewal:
    // Periodically checks JWT access token expiration and silently refreshes before expiry
    // so active users are never logged out and never experience session interruptions.
    useEffect(() => {
        if (!isAuthenticated) return;

        let lastFocusCheckAt = 0;

        const checkAndRefreshToken = async () => {
            if (isAuthRoute() || isSessionInvalidated()) return;
            if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

            const token = getAccessToken();
            const refreshToken = getRefreshToken();
            if (!token || !refreshToken) return;

            const payload = parseJwt(token);
            if (!payload || !payload.exp) return;

            const expiryMs = payload.exp * 1000;
            const nowMs = Date.now();
            const timeUntilExpiryMs = expiryMs - nowMs;

            // If token expires within 5 minutes (or has already expired), silently refresh in the background
            if (timeUntilExpiryMs <= 5 * 60 * 1000) {
                try {
                    await refreshAccessToken(token);
                } catch (err) {
                    console.debug('[Silent Refresh] Proactive token renewal note:', err?.message);
                }
            }
        };

        // Check on mount or authentication change
        checkAndRefreshToken();

        // Check every 60 seconds
        const timer = setInterval(checkAndRefreshToken, 60 * 1000);

        // Immediate check when user wakes laptop or switches back to tab (throttled)
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                const now = Date.now();
                if (now - lastFocusCheckAt >= 15000) {
                    lastFocusCheckAt = now;
                    checkAndRefreshToken();
                }
            }
        };

        const handleFocusCheck = () => {
            const now = Date.now();
            if (now - lastFocusCheckAt >= 15000) {
                lastFocusCheckAt = now;
                checkAndRefreshToken();
            }
        };

        // Preserve React `user` object identity on routine token refreshes for the SAME user
        // so downstream contexts (MailContext) do not wipe caches or trigger re-fetch loops.
        const handleTokenRefreshed = (e) => {
            const refreshedEmail = normalizeEmailKey(e?.detail?.email || '');
            const activeEmail = normalizeEmailKey(getActiveEmail());
            if (refreshedEmail && activeEmail && refreshedEmail !== activeEmail) {
                return;
            }
            const profile = getUserProfile();
            if (profile) {
                setUser((prev) => {
                    if (!prev) return profile;
                    const prevEmail = normalizeEmailKey(prev.email);
                    const nextEmail = normalizeEmailKey(profile.email);
                    if (prevEmail && nextEmail && prevEmail === nextEmail) {
                        return prev;
                    }
                    return profile;
                });
            }
        };

        const handleSessionEnded = () => {
            setIsAuthenticated(false);
            setUser(null);
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('focus', handleFocusCheck);
        window.addEventListener('bnx-token-refreshed', handleTokenRefreshed);
        window.addEventListener('bnx-session-expired', handleSessionEnded);
        window.addEventListener('bnx-external-logout', handleSessionEnded);

        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('focus', handleFocusCheck);
            window.removeEventListener('bnx-token-refreshed', handleTokenRefreshed);
            window.removeEventListener('bnx-session-expired', handleSessionEnded);
            window.removeEventListener('bnx-external-logout', handleSessionEnded);
        };
    }, [isAuthenticated]);

    const login = (data) => {
        if (!data || !data.accessToken) {
            throw new Error('Authentication failed: missing access token');
        }

        const { accessToken, refreshToken, mailboxes, ...profile } = data;
        const jwtPayload = parseJwt(accessToken);

        // Verify JWT userId matches profile userId when both are present
        const responseUserId = profile.userId ?? profile.id;
        if (jwtPayload?.userId != null && responseUserId != null && String(jwtPayload.userId) !== String(responseUserId)) {
            throw new Error('Authentication failed: token identity mismatch');
        }

        const primaryMailbox = mailboxes?.find(m => m.isPrimary) || mailboxes?.[0];
        const userEmail = normalizeEmailKey(primaryMailbox?.email || jwtPayload?.sub || profile.email || '');
        if (!userEmail) {
            throw new Error('Authentication failed: account email missing');
        }

        const fullProfile = {
            ...profile,
            email: userEmail,
            mailboxes
        };

        // 0. Cancel any in-flight refresh or cached responses belonging to the previous account
        resetRefreshState();
        clearAllApiCaches();
        clearAuthSession();

        // 1. Store tab-isolated session in sessionStorage
        setAuthSession({
            accessToken,
            refreshToken,
            userProfile: fullProfile,
            activeEmail: userEmail
        });

        // 2. Register account in multi-account directory in localStorage for the account switcher
        saveStoredSession(userEmail, {
            accessToken,
            refreshToken,
            userProfile: fullProfile
        });

        // Dispatch local event in current tab so contexts reload strictly for the new account
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('bnx-label-prefs-changed', { detail: { accountChanged: true, email: userEmail } }));
            window.dispatchEvent(new CustomEvent('bnx-account-changed', { detail: { email: userEmail } }));
        }

        setIsAuthenticated(true);
        setUser(fullProfile);
    };

    const switchAccount = (email) => {
        const cleanEmail = normalizeEmailKey(email);
        const sessions = getStoredSessions();
        const targetSession = sessions[cleanEmail] || sessions[email];
        if (!targetSession) return;

        // Clear any pending refreshes and caches from previous account before switching
        resetRefreshState();
        clearAllApiCaches();
        clearAuthSession();

        // Switch only THIS tab's active session
        setAuthSession({
            accessToken: targetSession.accessToken,
            refreshToken: targetSession.refreshToken || '',
            userProfile: targetSession.userProfile,
            activeEmail: cleanEmail || email
        });

        setIsAuthenticated(true);
        setUser(targetSession.userProfile);

        // Reload the app in this tab to re-initialize mailbox state and websockets cleanly
        window.location.href = "/inbox";
    };

    const logout = async () => {
        const activeEmail = normalizeEmailKey(getActiveEmail());
        const refreshToken = getRefreshToken();

        resetRefreshState();
        clearAllApiCaches();

        try {
            if (refreshToken) {
                await authAPI.logout(refreshToken);
            }
        } catch (error) {
            console.error('Backend logout failed:', error);
        } finally {
            // Remove active email from stored sessions
            if (activeEmail) {
                removeStoredSession(activeEmail);
            }

            // Clear THIS tab's session
            clearAuthSession();

            // Find another active account if available
            const sessions = getStoredSessions();
            const remainingEmails = Object.keys(sessions);

            if (remainingEmails.length > 0) {
                const nextEmail = normalizeEmailKey(remainingEmails[0]);
                const nextSession = sessions[nextEmail] || sessions[remainingEmails[0]];

                setAuthSession({
                    accessToken: nextSession.accessToken,
                    refreshToken: nextSession.refreshToken || '',
                    userProfile: nextSession.userProfile,
                    activeEmail: nextEmail
                });

                setIsAuthenticated(true);
                setUser(nextSession.userProfile);
                window.location.href = "/inbox";
            } else {
                if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('bnx-label-prefs-changed', { detail: { accountChanged: true } }));
                }
                setIsAuthenticated(false);
                setUser(null);
                window.location.href = "/login";
            }
        }
    };

    const logoutAll = async () => {
        const sessions = getStoredSessions();

        resetRefreshState();
        clearAllApiCaches();

        // Call backend logout for all active refresh tokens in parallel
        await Promise.allSettled(
            Object.values(sessions).map(async (sess) => {
                if (sess.refreshToken) {
                    try {
                        await authAPI.logout(sess.refreshToken);
                    } catch (e) { }
                }
            })
        );

        clearAuthSession();
        clearAllStoredSessions();

        setIsAuthenticated(false);
        setUser(null);
        window.location.href = "/login";
    };

    const getSessions = () => {
        const sessions = getStoredSessions();
        if (!sessions || typeof sessions !== 'object') return [];
        return Object.keys(sessions)
            .map(email => {
                const s = sessions[email];
                if (!s) return null;
                const profile = s.userProfile || { email };
                if (typeof profile === 'object' && profile !== null) {
                    if (!profile.email) profile.email = email;
                    return profile;
                }
                return { email };
            })
            .filter(profile => Boolean(profile && typeof profile === 'object' && profile.email));
    };

    return (
        <AuthContext.Provider value={{
            isAuthenticated,
            user,
            loading,
            login,
            logout,
            logoutAll,
            switchAccount,
            getSessions
        }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        return {
            isAuthenticated: false,
            user: null,
            loading: false,
            login: async () => { },
            logout: () => { },
            logoutAll: () => { },
            switchAccount: () => { },
            getSessions: () => { }
        };
    }
    return context;
};
