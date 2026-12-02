import axios from 'axios';
import { API_ENDPOINTS } from '../Data/constants';
import chatCache from './chatCache';
import {
    getAccessToken,
    setAccessToken,
    getRefreshToken,
    setRefreshToken,
    getActiveEmail,
    getUserProfile,
    setAuthSession,
    clearAuthSession,
    getStoredSessions,
    saveStoredSession,
    saveAllStoredSessions,
    getSessionGeneration,
    normalizeEmailKey,
    isAuthRoute,
    doesTokenMatchProfile
} from '../utils/tokenStorage';

export const getApiBaseUrl = () => {
    let raw = (import.meta.env.VITE_API_URL || '').trim();
    if (raw) {
        // Strip trailing slashes
        raw = raw.replace(/\/+$/, '');
        // Ensure proper protocol if missing (prevents browser parsing host:port as an unknown scheme)
        if (!/^https?:\/\//i.test(raw)) {
            if (raw.startsWith('//')) {
                raw = (typeof window !== 'undefined' ? window.location.protocol : 'https:') + raw;
            } else if (raw.startsWith('localhost') || raw.startsWith('127.0.0.1')) {
                raw = `http://${raw}`;
            } else {
                raw = `https://${raw}`;
            }
        }
        return raw;
    }
    if (typeof window !== 'undefined') {
        const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
        if (isLocal) {
            return ''; // Use Vite dev proxy
        }
        return 'https://api.bnxmail.com';
    }
    return 'https://api.bnxmail.com';
};

const API_BASE_URL = getApiBaseUrl();

// console.log('🔧 API Base URL:', API_BASE_URL);

export const api = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
    timeout: 60000,
    withCredentials: false,
});

// Standalone unintercepted Axios instance specifically for auth refresh / token exchange
const authClient = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
    timeout: 30000,
    withCredentials: false,
});

// In-flight GET request deduplication pool to prevent redundant concurrent network roundtrips
const inFlightGetRequests = new Map();

export const invalidateInFlightRequests = (urlPattern) => {
    if (!urlPattern) {
        inFlightGetRequests.clear();
        return;
    }
    for (const key of inFlightGetRequests.keys()) {
        if (key.includes(urlPattern)) {
            inFlightGetRequests.delete(key);
        }
    }
};

const rawApiRequest = api.request.bind(api);

api.request = function (configOrUrl, maybeConfig) {
    let config = {};
    if (typeof configOrUrl === 'string') {
        config = maybeConfig ? { ...maybeConfig } : {};
        config.url = configOrUrl;
    } else {
        config = configOrUrl ? { ...configOrUrl } : {};
    }

    const method = (config.method || 'get').toLowerCase();

    // On mutations, invalidate matching cached in-flight requests
    if (['post', 'put', 'patch', 'delete'].includes(method)) {
        const url = config.url || '';
        if (url.includes('/settings')) invalidateInFlightRequests('/settings');
        if (url.includes('/users')) invalidateInFlightRequests('/users');
        if (url.includes('/signatures')) invalidateInFlightRequests('/signatures');
        if (url.includes('/casbox')) invalidateInFlightRequests('/casbox');
        if (url.includes('/mail')) invalidateInFlightRequests('/mail');
        return rawApiRequest(config);
    }

    // Only deduplicate idempotent GET requests
    if (method === 'get' && !config.skipDeduplication) {
        const activeEmail = getActiveEmail() || '';
        let paramStr = '';
        try {
            paramStr = config.params ? JSON.stringify(config.params) : '';
        } catch { }
        const dedupeKey = `GET:${config.url || ''}?${paramStr}#${activeEmail}`;

        if (inFlightGetRequests.has(dedupeKey)) {
            const sharedPromise = inFlightGetRequests.get(dedupeKey);
            if (config.signal) {
                if (config.signal.aborted) {
                    return Promise.reject(new axios.CanceledError('canceled'));
                }
                return new Promise((resolve, reject) => {
                    const onAbort = () => reject(new axios.CanceledError('canceled'));
                    config.signal.addEventListener('abort', onAbort, { once: true });
                    sharedPromise
                        .then((res) => {
                            config.signal.removeEventListener('abort', onAbort);
                            resolve(res);
                        })
                        .catch((err) => {
                            config.signal.removeEventListener('abort', onAbort);
                            reject(err);
                        });
                });
            }
            return sharedPromise;
        }

        const promise = rawApiRequest(config).finally(() => {
            inFlightGetRequests.delete(dedupeKey);
        });

        inFlightGetRequests.set(dedupeKey, promise);

        if (config.signal) {
            if (config.signal.aborted) {
                return Promise.reject(new axios.CanceledError('canceled'));
            }
            return new Promise((resolve, reject) => {
                const onAbort = () => reject(new axios.CanceledError('canceled'));
                config.signal.addEventListener('abort', onAbort, { once: true });
                promise
                    .then((res) => {
                        config.signal.removeEventListener('abort', onAbort);
                        resolve(res);
                    })
                    .catch((err) => {
                        config.signal.removeEventListener('abort', onAbort);
                        reject(err);
                    });
            });
        }

        return promise;
    }

    return rawApiRequest(config);
};

// Helper to set Authorization header cleanly across AxiosHeaders or standard objects
export const setAuthHeader = (config, token) => {
    if (!token) return;
    if (!config.headers) {
        config.headers = {};
    }
    if (typeof config.headers.set === 'function') {
        config.headers.set('Authorization', `Bearer ${token}`);
    }
    config.headers['Authorization'] = `Bearer ${token}`;
    if (config.headers['authorization']) {
        delete config.headers['authorization'];
    }
};

const hasExplicitAuthHeader = (config) => {
    if (!config || !config.headers) return false;
    if (typeof config.headers.get === 'function' && config.headers.get('Authorization')) {
        return true;
    }
    return Boolean(config.headers['Authorization'] || config.headers['authorization']);
};

const isAuthEndpoint = (url) => {
    if (!url || typeof url !== 'string') return false;
    return (
        url.includes('/api/auth/login') ||
        url.includes('/api/auth/refresh') ||
        url.includes('/api/auth/register') ||
        url.includes('/api/auth/forgot-password') ||
        url.includes('/api/auth/reset-password')
    );
};

// Safely parse JWT to inspect expiration without external dependencies
export const parseJwt = (token) => {
    if (!token || typeof token !== 'string') return null;
    try {
        const parts = token.split('.');
        if (parts.length !== 3) return null;
        let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const pad = base64.length % 4;
        if (pad) {
            base64 += '='.repeat(4 - pad);
        }
        const jsonPayload = decodeURIComponent(
            atob(base64)
                .split('')
                .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
                .join('')
        );
        return JSON.parse(jsonPayload);
    } catch (e) {
        return null;
    }
};

// Singleton in-flight refresh promise and request queue to prevent duplicate concurrent calls
let refreshPromise = null;
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
    failedQueue.forEach((prom) => {
        if (error) {
            prom.reject(error);
        } else {
            prom.resolve(token);
        }
    });
    failedQueue = [];
};

export const resetRefreshState = () => {
    const cancelErr = new axios.CanceledError('Account session changed');
    processQueue(cancelErr, null);
    refreshPromise = null;
    isRefreshing = false;
    isHandlingExpiry = false;
};

export const clearAllApiCaches = () => {
    inFlightGetRequests.clear();
    cachedStorageQuota = null;
    cachedStorageQuotaEmail = '';
    lastStorageQuotaFetch = 0;
    inFlightStorageQuotaPromise = null;
    chatCache.clearAll();
};

export const refreshAccessToken = async () => {
    if (refreshPromise) {
        return refreshPromise;
    }

    const startedGen = getSessionGeneration();
    const startedEmail = normalizeEmailKey(getActiveEmail());
    const refreshToken = getRefreshToken();
    if (!refreshToken) {
        const noTokenErr = new Error('No refresh token available');
        processQueue(noTokenErr, null);
        return Promise.reject(noTokenErr);
    }

    isRefreshing = true;
    refreshPromise = (async () => {
        try {
            const refreshTimeout = new Promise((_, reject) =>
                setTimeout(() => reject(new Error('Token refresh timeout after 15s')), 15000)
            );

            const res = await Promise.race([
                authClient.post(API_ENDPOINTS.AUTH.REFRESH, { refreshToken }),
                refreshTimeout
            ]);

            // Abort updating storage if the active account or session changed while refresh was in flight
            if (getSessionGeneration() !== startedGen || normalizeEmailKey(getActiveEmail()) !== startedEmail) {
                throw new axios.CanceledError('Stale token refresh ignored after account change');
            }

            // Extract tokens from ApiResponse structure: res.data.data or res.data
            const responseData = res.data?.data || res.data || {};
            const newAccessToken = responseData.accessToken;
            const newRefreshToken = responseData.refreshToken || refreshToken;

            if (!newAccessToken) {
                throw new Error('No access token in refresh response');
            }

            // Verify refreshed token belongs to the account that initiated refresh
            if (startedEmail && !doesTokenMatchProfile(newAccessToken, {
                email: startedEmail,
                mailboxes: responseData.mailboxes,
                username: responseData.username
            }) && !doesTokenMatchProfile(newAccessToken, startedEmail)) {
                throw new Error('Refreshed token identity mismatch');
            }

            // Double-check generation again right before committing tokens
            if (getSessionGeneration() !== startedGen || normalizeEmailKey(getActiveEmail()) !== startedEmail) {
                throw new axios.CanceledError('Stale token refresh ignored after account change');
            }

            // Persist tokens isolated to this tab's sessionStorage
            setAccessToken(newAccessToken);
            setRefreshToken(newRefreshToken);

            // Sync multi-account sessions store strictly for startedEmail
            if (startedEmail) {
                const currentProfile = getUserProfile();
                saveStoredSession(startedEmail, {
                    accessToken: newAccessToken,
                    refreshToken: newRefreshToken,
                    ...(currentProfile && normalizeEmailKey(currentProfile.email) === startedEmail ? { userProfile: currentProfile } : {})
                });
            }

            // Resolve all requests queued in failedQueue with the fresh access token
            processQueue(null, newAccessToken);

            // Notify WebSocket and active listeners of token rotation within the current tab
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('bnx-token-refreshed', {
                    detail: { accessToken: newAccessToken, refreshToken: newRefreshToken, email: startedEmail }
                }));
            }

            return newAccessToken;
        } catch (error) {
            processQueue(error, null);
            throw error;
        } finally {
            refreshPromise = null;
            isRefreshing = false;
        }
    })();

    return refreshPromise;
};

let isHandlingExpiry = false;

const handleSessionExpiry = () => {
    if (isHandlingExpiry) return;
    isHandlingExpiry = true;

    if (isAuthRoute()) {
        isHandlingExpiry = false;
        return;
    }

    const activeEmail = normalizeEmailKey(getActiveEmail());
    let sessions = getStoredSessions();

    if (activeEmail && sessions[activeEmail]) {
        delete sessions[activeEmail];
        saveAllStoredSessions(sessions);
    }

    // Clean up current tab's session and caches without silently switching to another account
    clearAuthSession();
    clearAllApiCaches();
    window.location.href = '/login';
};

// Request Interceptor
api.interceptors.request.use(
    async (config) => {
        // Fast-fail if browser is completely offline to avoid hung requests and timeouts
        if (typeof window !== 'undefined' && typeof navigator !== 'undefined' && navigator.onLine === false) {
            const offlineErr = new Error('Network connection is offline');
            offlineErr.code = 'ERR_NETWORK_OFFLINE';
            return Promise.reject(offlineErr);
        }

        if (isAuthEndpoint(config.url) || config.skipAuthInterceptor || hasExplicitAuthHeader(config)) {
            return config;
        }

        const reqGen = getSessionGeneration();
        config._sessionGeneration = reqGen;
        config._requestEmail = normalizeEmailKey(getActiveEmail());

        // If a token refresh is currently in flight, wait for it so pending requests use the fresh token
        if (refreshPromise) {
            try {
                const freshToken = await refreshPromise;
                if (getSessionGeneration() !== reqGen) {
                    return Promise.reject(new axios.CanceledError('Account changed before request dispatch'));
                }
                if (freshToken) {
                    setAuthHeader(config, freshToken);
                    return config;
                }
            } catch (e) {
                if (getSessionGeneration() !== reqGen) {
                    return Promise.reject(new axios.CanceledError('Account changed before request dispatch'));
                }
                // If refresh failed, allow request to proceed to response interceptor for 401 handling
            }
        }

        let token = getAccessToken();
        const refreshToken = getRefreshToken();

        if (token && refreshToken) {
            const payload = parseJwt(token);
            if (payload && payload.exp) {
                const expiryMs = payload.exp * 1000;
                const nowMs = Date.now();
                // If token expires within 60 seconds or is already expired, proactively refresh
                if (nowMs >= expiryMs - 60000) {
                    try {
                        token = await refreshAccessToken();
                    } catch (e) {
                        console.warn('Proactive token refresh attempt:', e?.message);
                    }
                }
            }
        }

        if (getSessionGeneration() !== reqGen) {
            return Promise.reject(new axios.CanceledError('Account changed before request dispatch'));
        }

        if (token) {
            setAuthHeader(config, token);
        }

        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// Response Interceptor for Token Refresh
api.interceptors.response.use(
    (response) => response,
    async (error) => {
        // Silently ignore intentional request cancellations (e.g. AbortController when switching pages/chats/accounts)
        if (axios.isCancel(error) || error?.name === 'CanceledError' || error?.code === 'ERR_CANCELED' || error?.message === 'canceled') {
            return Promise.reject(error);
        }

        const originalRequest = error.config;
        if (originalRequest?._sessionGeneration !== undefined && originalRequest._sessionGeneration !== getSessionGeneration()) {
            return Promise.reject(new axios.CanceledError('Stale response from previous account ignored'));
        }
        const method = (originalRequest?.method || 'get').toLowerCase();
        const isGetRequest = method === 'get';
        const isAuthReq = isAuthEndpoint(originalRequest?.url);

        if (error.response?.status === 503 && error.response?.data?.error === 'maintenance_mode') {
            if (window.location.pathname !== '/maintenance') {
                window.location.href = '/maintenance';
            }
            return Promise.reject(error);
        }

        // Bounded retries with exponential backoff for eligible GET requests encountering timeouts, HTTP/2 drops, network resets, or 502/503/504
        const status = error.response?.status;
        const isTimeout = error.code === 'ECONNABORTED' || (typeof error.message === 'string' && error.message.toLowerCase().includes('timeout'));
        const isNetworkOrHttp2Error = !error.response ||
            error.code === 'ERR_NETWORK' ||
            (typeof error.message === 'string' && (
                error.message.includes('Network Error') ||
                error.message.includes('ERR_HTTP2_PING_FAILED') ||
                error.message.includes('ERR_TIMED_OUT') ||
                error.message.includes('ERR_CONNECTION_RESET')
            ));
        const isServerUnavailable = status === 502 || status === 503 || status === 504;

        if (originalRequest && isGetRequest && !isAuthReq && (isTimeout || isNetworkOrHttp2Error || isServerUnavailable)) {
            const retryCount = originalRequest._retryCount || 0;
            const maxRetries = 2; // Bounded to max 2 retries (total 3 attempts)
            if (retryCount < maxRetries) {
                originalRequest._retryCount = retryCount + 1;
                const baseDelay = 400 * Math.pow(3, retryCount);
                const jitter = Math.floor(Math.random() * 200);
                const delayMs = Math.min(baseDelay + jitter, 2500);
                await new Promise(resolve => setTimeout(resolve, delayMs));

                const freshToken = getAccessToken();
                if (freshToken) {
                    setAuthHeader(originalRequest, freshToken);
                }
                return api(originalRequest);
            }
        }

        if (!error.response) {
            return Promise.reject(error);
        }

        const errorData = error.response?.data || {};
        const isSuspendedError = error.response?.status === 403 && (
            errorData.error === 'Account suspended' ||
            (errorData.message && errorData.message.toLowerCase().includes('suspended')) ||
            errorData.data?.status === 'ACCOUNT_SUSPENDED'
        );

        if (isSuspendedError) {
            const activeEmail = normalizeEmailKey(getActiveEmail());
            let sessions = getStoredSessions();

            if (activeEmail && sessions[activeEmail]) {
                delete sessions[activeEmail];
                saveAllStoredSessions(sessions);
            }

            clearAuthSession();
            clearAllApiCaches();
            window.location.href = `/login?suspended=true&email=${encodeURIComponent(activeEmail || '')}`;
            return Promise.reject(error);
        }

        if (error.response?.status === 401) {
            const isAuthPage = ['/login', '/register', '/forgot-password', '/reset-password', '/create-mailbox'].includes(window.location.pathname) || window.location.pathname.startsWith('/signup');

            if (isAuthPage || isAuthEndpoint(originalRequest?.url) || originalRequest?.skipAuthInterceptor) {
                return Promise.reject(error);
            }

            if (originalRequest?._retry) {
                // Do NOT retry multiple times. The refreshed token was also rejected by the server.
                console.warn('Request failed 401 after token retry for endpoint:', originalRequest.url, error.response?.data);
                // Do NOT automatically log out the user on individual mail/API request failures.
                // The session must ONLY terminate on manual logout or when the refresh token itself is revoked in DB.
                return Promise.reject(error);
            }

            // If a refresh is already in progress, queue this request to be retried with the new token
            if (refreshPromise || isRefreshing) {
                return new Promise((resolve, reject) => {
                    failedQueue.push({ resolve, reject });
                })
                    .then((newToken) => {
                        originalRequest._retry = true;
                        setAuthHeader(originalRequest, newToken);
                        return api(originalRequest);
                    })
                    .catch((err) => {
                        return Promise.reject(err);
                    });
            }

            originalRequest._retry = true;

            try {
                const newToken = await refreshAccessToken();
                setAuthHeader(originalRequest, newToken);
                return api(originalRequest);
            } catch (refreshError) {
                const status = refreshError.response?.status;
                const refreshData = refreshError.response?.data || {};
                const refreshMsg = (refreshData.message || refreshData.error || '').toLowerCase();

                // ONLY log out if the backend /api/auth/refresh endpoint explicitly rejected the refresh token as revoked/expired/not in database
                const isExplicitRefreshRejection = status === 401 && (
                    refreshMsg.includes('expired') ||
                    refreshMsg.includes('revoked') ||
                    refreshMsg.includes('not in database') ||
                    refreshMsg.includes('invalid')
                );

                if (isExplicitRefreshRejection) {
                    console.warn('Refresh token explicitly revoked or expired in database. Terminating session.');
                    handleSessionExpiry();
                } else {
                    console.warn('Temporary error, server hiccup, or network issue during token refresh. Preserving session:', refreshError?.message);
                }

                return Promise.reject(refreshError);
            }
        }

        return Promise.reject(error);
    }
);

const getDeviceName = () => {
    const ua = navigator.userAgent;
    if (ua.includes('iPhone')) return 'iPhone';
    if (ua.includes('Android')) return 'Android Device';
    if (ua.includes('Macintosh')) return 'MacBook / iMac';
    if (ua.includes('Windows')) return 'Windows PC';
    if (ua.includes('Linux')) return 'Linux PC';
    return 'Web Browser';
};

// System APIs
export const systemAPI = {
    getStatus: () => api.get('/api/auth/system-status')
};

// Auth APIs
export const authAPI = {
    register: (data) => api.post(API_ENDPOINTS.AUTH.REGISTER, data),
    login: (data, deviceName) => {
        const name = deviceName || getDeviceName();
        console.log('🚀 Sending X-Device-Name:', name);

        return api.post(API_ENDPOINTS.AUTH.LOGIN, data, {
            headers: { 'X-Device-Name': name }
        });
    },
    login2fa: (data, deviceName) => {
        const name = deviceName || getDeviceName();
        console.log('🚀 Sending X-Device-Name (2FA):', name);

        return api.post('/api/auth/login/2fa', data, {
            headers: { 'X-Device-Name': name }
        });
    },
    send2faRecoveryOtp: (tempToken) => api.post('/api/auth/login/2fa/send-otp', { tempToken }),
    verify2faRecoveryOtp: (tempToken, otp, deviceName) => {
        const name = deviceName || getDeviceName();
        console.log('🚀 Sending X-Device-Name (2FA Recovery):', name);

        return api.post('/api/auth/login/2fa/verify-otp', { tempToken, otp }, {
            headers: { 'X-Device-Name': name }
        });
    },
    refresh: (refreshToken) => authClient.post(API_ENDPOINTS.AUTH.REFRESH, { refreshToken }),
    logout: (refreshToken) => api.post(API_ENDPOINTS.AUTH.LOGOUT, { refreshToken }),
    sessions: () => api.get(API_ENDPOINTS.AUTH.SESSIONS),
    revokeSession: (sessionId) => api.delete(`/api/auth/sessions/${sessionId}`),
    getExternalSessions: () => api.get('/api/auth/sessions/external'),
    revokeExternalSession: (sessionId) => api.delete(`/api/auth/sessions/external/${sessionId}`),
    checkOAuthSession: (token) => api.get('/api/oauth/check-session', token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
    introspectOAuthToken: (token) => api.post('/api/oauth/introspect', { token }),
    revokeOAuthToken: (data) => api.post('/api/oauth/revoke', data),
    authorizeOAuth: (data) => api.post('/api/oauth/authorize', data),
    exchangeOAuthToken: (data) => api.post('/api/oauth/token', data),
    setup2fa: (refresh = false) => api.post(`/api/users/2fa/setup${refresh ? '?refresh=true' : ''}`),
    verify2fa: (payload) => api.post('/api/users/2fa/verify', typeof payload === 'object' ? payload : { code: payload }),
    disable2fa: (data) => api.post('/api/users/2fa/disable', data || {}),
    get2faAccounts: () => api.get('/api/users/2fa/accounts'),
    add2faAccount: (data) => api.post('/api/users/2fa/accounts', data),
    delete2faAccount: (id) => api.delete(`/api/users/2fa/accounts/${id}`),
    changePassword: (data) => api.post(API_ENDPOINTS.AUTH.CHANGE_PASSWORD, data),
    getForgotPasswordOptions: (identifier) => api.get(`${API_ENDPOINTS.AUTH.FORGOT_PASSWORD_OPTIONS}?identifier=${encodeURIComponent(identifier)}`),
    sendOTP: (data) => api.post(API_ENDPOINTS.AUTH.SEND_OTP, data),
    verifyOTP: (data) => api.post(API_ENDPOINTS.AUTH.VERIFY_OTP, data),
    resetPassword: (data) => api.post(API_ENDPOINTS.AUTH.RESET_PASSWORD, data),
    submitAppeal: (email, message) => api.post('/api/auth/appeal', { email, message }),
    getUsernameSuggestions: (params) => api.get('/api/auth/username-suggestions', { params }),
    sendParentOtp: (data) => api.post('/api/auth/child/send-parent-otp', data),
    verifyParentOtp: (data) => api.post('/api/auth/child/verify-parent-otp', data),
    sendMobileOtp: (data) => api.post('/api/auth/send-mobile-otp', data),
    verifyMobileOtp: (data) => api.post('/api/auth/verify-mobile-otp', data),
    fetchGstins: (pan) => api.get('/api/auth/fetch-gstins', { params: { pan } }),
    verifyBusiness: (data) => api.post('/api/auth/verify-business', data),
};

const cleanSenderEmailParam = (input) => {
    if (!input) return '';
    if (typeof input === 'object') {
        if (input.nativeEvent || input.target || input.preventDefault || input._reactName) {
            return '';
        }
        input = input.email || input.senderEmail || input.blockedEmail || input.address || input.sender || '';
    }
    const str = String(input || '').trim();
    if (str.includes('<') && str.includes('>')) {
        const match = str.match(/<([^>]+)>/);
        if (match && match[1]) {
            return match[1].trim();
        }
    }
    return str;
};

// In-flight promise and short-term cache for storage quota to prevent duplicate/concurrent requests
let inFlightStorageQuotaPromise = null;
let cachedStorageQuota = null;
let cachedStorageQuotaEmail = '';
let lastStorageQuotaFetch = 0;
const STORAGE_QUOTA_CACHE_TTL = 30000; // 30 seconds

export const invalidateStorageQuotaCache = () => {
    cachedStorageQuota = null;
    cachedStorageQuotaEmail = '';
    lastStorageQuotaFetch = 0;
};

// Mail APIs
export const mailAPI = {
    getInbox: (page = 1, limit = 50) => api.get(`${API_ENDPOINTS.MAIL.INBOX}?page=${page}&limit=${limit}`),
    getSent: (page = 1, limit = 50) => api.get(`${API_ENDPOINTS.MAIL.SENT}?page=${page}&limit=${limit}`),
    getDrafts: (page = 1, limit = 50) => api.get(`${API_ENDPOINTS.MAIL.DRAFTS}?page=${page}&limit=${limit}`),
    getStorageQuota: (forceRefresh = false) => {
        const now = Date.now();
        const currentEmail = normalizeEmailKey(getActiveEmail());
        const startedGen = getSessionGeneration();
        if (!forceRefresh && cachedStorageQuota && cachedStorageQuotaEmail === currentEmail && (now - lastStorageQuotaFetch < STORAGE_QUOTA_CACHE_TTL)) {
            return Promise.resolve(cachedStorageQuota);
        }

        if (inFlightStorageQuotaPromise && cachedStorageQuotaEmail === currentEmail) {
            return inFlightStorageQuotaPromise;
        }

        cachedStorageQuotaEmail = currentEmail;
        inFlightStorageQuotaPromise = api.get('/api/mail/storage-quota')
            .then((res) => {
                if (getSessionGeneration() === startedGen && normalizeEmailKey(getActiveEmail()) === currentEmail) {
                    cachedStorageQuota = res;
                    cachedStorageQuotaEmail = currentEmail;
                    lastStorageQuotaFetch = Date.now();
                }
                return res;
            })
            .catch((err) => {
                if (cachedStorageQuota && cachedStorageQuotaEmail === currentEmail && getSessionGeneration() === startedGen) {
                    console.warn('Storage quota fetch failed/timed out, using cached quota:', err?.message || err);
                    return cachedStorageQuota;
                }
                throw err;
            })
            .finally(() => {
                inFlightStorageQuotaPromise = null;
            });

        return inFlightStorageQuotaPromise;
    },
    saveDraft: (data) => api.post(API_ENDPOINTS.MAIL.DRAFTS, data),
    downloadAttachment: (uid, fileName, folder = 'INBOX') => api.get(`/api/mail/${uid}/attachments/${fileName}?folder=${folder}`, { responseType: 'blob' }),
    createDbDraft: (data) => api.post('/api/mail/drafts', data),
    getDbDrafts: () => api.get('/api/mail/drafts'),
    getDbDraft: (id) => api.get(`/api/mail/drafts/${id}`),
    deleteDbDraft: (id) => api.delete(`/api/mail/drafts/${id}`),
    uploadDraftAttachment: (id, formData) => api.post(`/api/mail/drafts/${id}/attachments`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    removeDraftAttachment: (id, fileName) => api.delete(`/api/mail/drafts/${id}/attachments/${fileName}`),
    sendDbDraft: (id) => api.post(`/api/mail/drafts/${id}/send`),
    getStarred: (page = 1, limit = 50) => api.get(`${API_ENDPOINTS.MAIL.STARRED}?page=${page}&limit=${limit}`),
    getImportant: (page = 1, limit = 50) => api.get(`${API_ENDPOINTS.MAIL.IMPORTANT}?page=${page}&limit=${limit}`),
    getUnread: (page = 1, limit = 50) => api.get(`${API_ENDPOINTS.MAIL.UNREAD}?page=${page}&limit=${limit}`),
    getTrash: (page = 1, limit = 50) => api.get(`${API_ENDPOINTS.MAIL.TRASH}?page=${page}&limit=${limit}`),
    getSpam: (page = 1, limit = 50) => api.get(`${API_ENDPOINTS.MAIL.SPAM}?page=${page}&limit=${limit}`),
    getSnoozed: (page = 1, limit = 50) => api.get(`${API_ENDPOINTS.MAIL.SNOOZED}?page=${page}&limit=${limit}`),
    send: (data) => {
        invalidateStorageQuotaCache();
        return api.post(API_ENDPOINTS.MAIL.SEND, data);
    },
    undoSend: (sendId) => api.post(`/api/mail/undo-send/${sendId}`),
    getPendingEmail: (sendId) => api.get(`/api/mail/pending/${sendId}`),
    getActivePendingEmails: () => api.get('/api/mail/pending'),
    scheduleEmail: (data, sendAt) => api.post(`/api/mail/schedule?sendAt=${sendAt}`, data),
    getScheduled: () => api.get('/api/mail/scheduled'),
    cancelScheduled: (id) => api.delete(`/api/mail/scheduled/${id}`),
    getEmail: (uid) => api.get(`${API_ENDPOINTS.MAIL.EMAIL}/${uid}`),
    toggleStar: (uid, folder = 'INBOX') => api.post(`${API_ENDPOINTS.MAIL.STAR}/${uid}?folder=${folder}`),
    toggleImportant: (uid, folder = 'INBOX', isImportant) => api.post(`/api/mail/important/${uid}?folder=${encodeURIComponent(folder)}${isImportant !== undefined ? `&isImportant=${isImportant}` : ''}`),
    markRead: (uid) => api.post(`${API_ENDPOINTS.MAIL.READ}/${uid}`),
    markUnread: (uid) => api.post(`${API_ENDPOINTS.MAIL.UNREAD}/${uid}`),
    trash: (uid, folder = 'INBOX') => api.post(`${API_ENDPOINTS.MAIL.MOVE_TRASH}/${uid}?folder=${folder}`),
    restore: (uid) => api.post(`${API_ENDPOINTS.MAIL.RESTORE}/${uid}`),
    permanentDelete: (uid) => {
        invalidateStorageQuotaCache();
        return api.delete(`${API_ENDPOINTS.MAIL.PERMANENT}/${uid}`);
    },
    snooze: (uid, wakeUpAt, folder = 'INBOX') => api.post(`${API_ENDPOINTS.MAIL.SNOOZE}/${uid}?wakeUpAt=${encodeURIComponent(wakeUpAt)}&folder=${encodeURIComponent(folder)}`),
    getArchive: (page = 1, limit = 50) => api.get(`${API_ENDPOINTS.MAIL.ARCHIVE}?page=${page}&limit=${limit}`),
    getAllMail: (page = 1, limit = 50) => api.get(`/api/mail/all-mail?page=${page}&limit=${limit}`),
    archive: (uid, folder = 'INBOX') => api.post(`${API_ENDPOINTS.MAIL.MOVE_ARCHIVE}/${uid}?folder=${folder}`),
    unarchive: (uid) => api.post(`${API_ENDPOINTS.MAIL.UNARCHIVE}/${uid}`),
    markSpam: (uid, folder = 'INBOX') => api.post(`${API_ENDPOINTS.MAIL.SPAM}/${uid}?folder=${folder}`),
    restoreSpam: (uid) => api.post(`/api/mail/restore-spam/${uid}`),
    clearSpam: () => {
        invalidateStorageQuotaCache();
        return api.post('/api/mail/spam/clear');
    },

    unsubscribe: (senderEmail) => {
        const email = cleanSenderEmailParam(senderEmail);
        if (!email) {
            return Promise.resolve({ data: { success: false, message: 'Invalid sender email' } });
        }
        return api.post(
            `${API_ENDPOINTS.MAIL.UNSUBSCRIBE}?senderEmail=${encodeURIComponent(email)}&email=${encodeURIComponent(email)}`,
            { senderEmail: email, email: email }
        );
    },
    subscribe: (senderEmail) => {
        const email = cleanSenderEmailParam(senderEmail);
        if (!email) {
            return Promise.resolve({ data: { success: false, message: 'Invalid sender email' } });
        }
        return api.post(
            `${API_ENDPOINTS.MAIL.SUBSCRIBE}?senderEmail=${encodeURIComponent(email)}&email=${encodeURIComponent(email)}`,
            { senderEmail: email, email: email }
        );
    },
    getSubscriptions: () => api.get(API_ENDPOINTS.MAIL.SUBSCRIPTIONS),
    autocompleteRecipients: (query, limit = 10, mode = '') =>
        api.get(`${API_ENDPOINTS.MAIL.RECIPIENTS_AUTOCOMPLETE || '/api/mail/recipients/autocomplete'}?query=${encodeURIComponent(query)}&limit=${limit}${mode ? `&mode=${encodeURIComponent(mode)}` : ''}`),
    lookupUser: (email) =>
        api.get(`/api/mail/recipients/lookup-user?email=${encodeURIComponent(email || '')}`),

    // Labels
    getLabels: () => api.get(API_ENDPOINTS.MAIL.LABELS),
    createLabel: (data) => api.post(API_ENDPOINTS.MAIL.LABELS, data),
    updateLabel: (id, data) => api.put(`${API_ENDPOINTS.MAIL.LABELS}/${id}`, data),
    deleteLabel: (id) => api.delete(`${API_ENDPOINTS.MAIL.LABELS}/${id}`),
    applyLabel: (uid, labelId, folder = 'INBOX') => api.post(`${API_ENDPOINTS.MAIL.APPLY_LABEL}/${uid}?labelId=${encodeURIComponent(labelId)}&folder=${encodeURIComponent(folder)}`),
    removeLabel: (uid, labelId, folder = 'INBOX') => api.delete(`${API_ENDPOINTS.MAIL.REMOVE_LABEL}/${uid}?labelId=${encodeURIComponent(labelId)}&folder=${encodeURIComponent(folder)}`),
    getSystemLabelSettings: () => api.get(API_ENDPOINTS.MAIL.SYSTEM_LABEL_SETTINGS),
    updateSystemLabelSettings: (settings) => api.put(API_ENDPOINTS.MAIL.SYSTEM_LABEL_SETTINGS, { settings }),
    getCategory: (category) => api.get(`${API_ENDPOINTS.MAIL.CATEGORY}/${category}`),
};

// Read Receipt APIs (Business Accounts & Recipient Confirmation)
export const readReceiptAPI = {
    respond: (receiptId, action = 'ACCEPT', reason = '') =>
        api.post(`/api/mail/read-receipt/${receiptId}/respond`, { action, reason }),
    updateStatus: (receiptId, status, reason = '') =>
        api.post(`/api/mail/read-receipt/${receiptId}/status`, { status, reason }),
    getReceipt: (receiptId) =>
        api.get(`/api/mail/read-receipt/${receiptId}`),
    queryStatus: (params) =>
        api.get('/api/mail/read-receipt/status', { params }),
};

// Email Management APIs
export const emailAPI = {
    createEmail: (data, token) => api.post(API_ENDPOINTS.EMAILS.CREATE, data, {
        ...(token ? { headers: { Authorization: `Bearer ${token}` }, skipAuthInterceptor: true } : {})
    }),
    listEmails: () => api.get(API_ENDPOINTS.EMAILS.LIST),
    setPrimary: (emailId) => api.post(API_ENDPOINTS.EMAILS.SET_PRIMARY.replace(':emailId', emailId)),
};

// User APIs
export const userAPI = {
    getMe: () => api.get('/api/users/me'),
    getSettings: () => api.get(API_ENDPOINTS.USERS.SETTINGS),
    updateSettings: (data) => api.patch(API_ENDPOINTS.USERS.SETTINGS, data),
    activityLogs: () => api.get(API_ENDPOINTS.USERS.ACTIVITY_LOGS, {
        headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0',
        }
    }),
    getRecovery: () => api.get(API_ENDPOINTS.USERS.RECOVERY),
    updateRecovery: (data) => api.patch(API_ENDPOINTS.USERS.RECOVERY, data),
    sendRecoveryOtp: (data) => api.post(API_ENDPOINTS.USERS.RECOVERY_SEND_OTP, data, {
        headers: { 'Content-Type': 'application/json' }
    }),
    verifyRecoveryOtp: (data) => api.post(API_ENDPOINTS.USERS.RECOVERY_VERIFY_OTP, data, {
        headers: { 'Content-Type': 'application/json' }
    }),
    updateProfilePicture: (formData) => api.post('/api/users/profile-picture', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    autocompleteRecipients: (query, limit = 10, mode = '') =>
        api.get(`/api/users/autocomplete-recipients?query=${encodeURIComponent(query)}&limit=${limit}${mode ? `&mode=${encodeURIComponent(mode)}` : ''}`),
    lookupUser: (email) =>
        api.get(`/api/users/lookup-user?email=${encodeURIComponent(email || '')}`),
};

export const signatureAPI = {
    getSignatures: () => api.get(API_ENDPOINTS.SIGNATURES.BASE),
    createSignature: (data) => api.post(API_ENDPOINTS.SIGNATURES.BASE, data),
    updateSignature: (id, data) => api.put(`${API_ENDPOINTS.SIGNATURES.BASE}/${id}`, data),
    deleteSignature: (id) => api.delete(`${API_ENDPOINTS.SIGNATURES.BASE}/${id}`),
    setDefaultSignature: (id) => api.patch(`${API_ENDPOINTS.SIGNATURES.BASE}/${id}/default`),
};

// Business APIs
export const businessAPI = {
    register: (data) => api.post(API_ENDPOINTS.BUSINESS.REGISTER, data),
    getDomains: () => api.get(API_ENDPOINTS.BUSINESS.DOMAINS),
    verifyDomain: (domainId) => api.post(API_ENDPOINTS.BUSINESS.VERIFY.replace(':id', domainId)),
    onboard: (data) => api.post('/api/business/onboard', data),
};

// Group APIs
export const groupAPI = {
    createGroup: (data) => api.post(API_ENDPOINTS.GROUPS.CREATE, data),
    getAllGroups: () => api.get(API_ENDPOINTS.GROUPS.LIST),
    addMembers: (groupId, data) => api.post(API_ENDPOINTS.GROUPS.MEMBERS.replace(':id', groupId), data),
    getMembers: (groupId) => api.get(API_ENDPOINTS.GROUPS.MEMBERS.replace(':id', groupId)),
    sendBroadcast: (groupId, data) => api.post(API_ENDPOINTS.GROUPS.SEND.replace(':id', groupId), data),
};

// Chat APIs with request deduplication & fast cache sync
export const chatAPI = {
    createDirectChat: (data) => api.post(API_ENDPOINTS.CHAT.DIRECT, data),
    createGroupChat: (data) => api.post(API_ENDPOINTS.CHAT.GROUP, data),
    getUserChats: (email, config = {}) => {
        if (!email) return Promise.resolve({ data: [] });
        return chatCache.dedupe(`user_chats_${email}`, () =>
            api.get(API_ENDPOINTS.CHAT.USER_CHATS.replace(':email', email), { timeout: 30000, ...config })
        ).then(res => {
            if (res?.data) {
                const list = Array.isArray(res.data) ? res.data : (res.data.data || []);
                chatCache.setUserChats(email, list);
            }
            return res;
        });
    },
    getMessageHistory: (chatId, config = {}) => {
        if (!chatId) return Promise.resolve({ data: [] });
        const { forceRefresh = false, ...axiosConfig } = config;
        const timeout = axiosConfig.timeout || 45000;
        return chatCache.dedupe(`msg_${chatId}`, () =>
            api.get(API_ENDPOINTS.CHAT.MESSAGES.replace(':chatId', chatId), { timeout, ...axiosConfig }),
            axiosConfig.signal,
            forceRefresh
        ).then(res => {
            if (res?.data) {
                const history = Array.isArray(res.data)
                    ? res.data
                    : (Array.isArray(res.data?.data)
                        ? res.data.data
                        : (Array.isArray(res.data?.comments)
                            ? res.data.comments
                            : (Array.isArray(res.data?.messages)
                                ? res.data.messages
                                : (Array.isArray(res.data?.content)
                                    ? res.data.content
                                    : []))));
                const normalized = history.map(m => {
                    if (!m) return null;
                    const content = m.content !== undefined && m.content !== null
                        ? m.content
                        : (m.message !== undefined && m.message !== null ? m.message : (m.text || m.body || ""));
                    return { ...m, content, message: content };
                }).filter(Boolean);
                chatCache.setMessages(chatId, normalized);
            }
            return res;
        });
    },
    sendMessage: (data) => api.post(API_ENDPOINTS.CHAT.SEND_MESSAGE, data),
    addMembers: (chatId, data) => api.post(`/api/chat/${chatId}/members`, data),
    updateMemberRole: (chatId, data) => api.put(`/api/chat/${chatId}/members/role`, data),
    removeMember: (chatId, email) => {
        return api.delete(`/api/chat/${chatId}/members/${encodeURIComponent(email)}`).then(res => {
            chatCache.invalidateMembers(chatId);
            return res;
        });
    },
    getMembers: (chatId, config = {}) => {
        return chatCache.dedupe(`mbrs_${chatId}`, () =>
            api.get(`/api/chat/${chatId}/members`, { timeout: 30000, ...config })
        ).then(res => {
            if (res?.data) {
                chatCache.setMembers(chatId, res.data);
            }
            return res;
        });
    },
    getBroadcasts: (chatId, config = {}) => {
        return chatCache.dedupe(`bcast_${chatId}`, () =>
            api.get(`/api/chat/${chatId}/broadcasts`, { timeout: 30000, ...config })
        ).then(res => {
            if (res?.data) {
                chatCache.setBroadcasts(chatId, res.data);
            }
            return res;
        });
    },
    sendBroadcast: (chatId, data) => api.post(`/api/chat/${chatId}/broadcast`, data),

    getInvitations: (config = {}) => {
        return chatCache.dedupe('invitations', () =>
            api.get('/api/chat/invitations', { timeout: 30000, ...config })
        ).then(res => {
            if (res?.data) {
                chatCache.setInvitations(res.data);
            }
            return res;
        });
    },
    acceptInvitation: (id) => api.post(`/api/chat/invitations/${id}/accept`),
    rejectInvitation: (id) => api.post(`/api/chat/invitations/${id}/reject`),

    leaveGroup: (chatId) => api.post(`/api/chat/${chatId}/leave`),
    deleteGroup: (chatId) => api.delete(`/api/chat/${chatId}`),
    renameGroup: (chatId, name) => api.patch(`/api/chat/${chatId}/name`, { name }),
    deleteMessage: (messageId) => api.delete(`/api/chat/message/${encodeURIComponent(messageId)}`),
};

// Template APIs
export const templateAPI = {
    getTemplates: (userEmail) => api.get(`/api/templates${userEmail ? `?userEmail=${encodeURIComponent(userEmail)}` : ''}`),
    createTemplate: (data, userEmail) => api.post(`/api/templates${userEmail ? `?userEmail=${encodeURIComponent(userEmail)}` : ''}`, data),
    updateTemplate: (id, data, userEmail) => api.put(`/api/templates/${id}${userEmail ? `?userEmail=${encodeURIComponent(userEmail)}` : ''}`, data),
    deleteTemplate: (id, userEmail) => api.delete(`/api/templates/${id}${userEmail ? `?userEmail=${encodeURIComponent(userEmail)}` : ''}`),
};

export const vaultAPI = {
    uploadFile: (formData) => api.post('/api/vault/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    getUserFiles: () => api.get('/api/vault'),
    downloadFile: (id) => api.get(`/api/vault/${id}/download`, { responseType: 'blob' }),
    deleteFile: (id) => api.delete(`/api/vault/${id}`)
};

// Casbox APIs
export const casboxAPI = {
    getAllMessages: () => api.get('/api/casbox'),
    getThread: (contactEmail) => api.get(`/api/casbox/thread/${encodeURIComponent(contactEmail)}`),
    validateRecipient: (email) => api.get(`/api/casbox/validate-recipient?email=${encodeURIComponent(email || '')}`),
    sendMessage: (data) => api.post('/api/casbox/send', data),
    editMessage: (id, body) => api.patch(`/api/casbox/${encodeURIComponent(id)}`, { body, content: body }),
    updateStatus: (data) => api.patch('/api/casbox/status', data),
    markAsDelivered: () => api.post('/api/casbox/delivered'),
    archiveMessage: (id, archived = true) => api.patch(`/api/casbox/${id}/archive?archived=${archived}`),
    updateArchiveStatus: (messageIds, archived = true) => api.patch('/api/casbox/archive', { messageIds, archived }),
    deleteConversation: (contactEmailOrId) => api.delete(`/api/casbox/conversation/${encodeURIComponent(contactEmailOrId)}`),
    deleteMessage: (id) => api.delete(`/api/casbox/message/${encodeURIComponent(id)}`),
    deleteMessages: (messageIds) => api.delete('/api/casbox/messages', { data: messageIds }),
    // Contact alias endpoints
    getAllAliases: () => api.get('/api/contact-aliases'),
    getAlias: (contactUserId) => api.get(`/api/contact-aliases/${encodeURIComponent(contactUserId)}`),
    setAlias: (contactUserId, customName) => api.put(`/api/contact-aliases/${encodeURIComponent(contactUserId)}`, { customName }),
    deleteAlias: (contactUserId) => api.delete(`/api/contact-aliases/${encodeURIComponent(contactUserId)}`),
    // Connection endpoints
    getAcceptedConnections: () => api.get('/api/connections/accepted'),
    updateConnectionStatus: (connectionId, status) => api.patch(`/api/connections/${encodeURIComponent(connectionId)}/status`, { status }),
};

// Connection APIs
export const connectionAPI = {
    getAccepted: () => api.get('/api/connections/accepted'),
    getAll: () => api.get('/api/connections'),
    updateStatus: (connectionId, status) => api.patch(`/api/connections/${encodeURIComponent(connectionId)}/status`, { status }),
};

// Contact Alias APIs
export const contactAliasAPI = {
    getAllAliases: () => api.get('/api/contact-aliases'),
    getAlias: (contactUserId) => api.get(`/api/contact-aliases/${encodeURIComponent(contactUserId)}`),
    setAlias: (contactUserId, customName) => api.put(`/api/contact-aliases/${encodeURIComponent(contactUserId)}`, { customName }),
    deleteAlias: (contactUserId) => api.delete(`/api/contact-aliases/${encodeURIComponent(contactUserId)}`),
};

// Report APIs
export const reportAPI = {
    submitReport: (data) => api.post('/api/reports', data),
};

// Settings APIs
export const settingsAPI = {
    getComposing: () => api.get(API_ENDPOINTS.SETTINGS?.COMPOSING || '/api/settings/composing'),
    updateComposing: (data) => api.put(API_ENDPOINTS.SETTINGS?.COMPOSING || '/api/settings/composing', data),
    getLanguage: () => api.get(API_ENDPOINTS.SETTINGS?.LANGUAGE || '/api/settings/language'),
    updateLanguage: (language) => api.put(API_ENDPOINTS.SETTINGS?.LANGUAGE || '/api/settings/language', { language }),
    getTextStyle: () => api.get(API_ENDPOINTS.SETTINGS?.TEXT_STYLE || '/api/settings/text-style'),
    updateTextStyle: (data) => api.put(API_ENDPOINTS.SETTINGS?.TEXT_STYLE || '/api/settings/text-style', data),
    getWallpaper: () => api.get('/api/settings/wallpaper'),
    updateWallpaper: (wallpaper) => api.put('/api/settings/wallpaper', { wallpaper }),
    resetWallpaper: () => api.post('/api/settings/wallpaper/reset'),
};

// Blocked Contacts API Service
export const blockedContactsAPI = {
    blockSender: async (email) => {
        const cleanEmail = cleanSenderEmailParam(email);
        if (!cleanEmail) {
            return { success: false, message: 'Invalid email' };
        }
        try {
            const response = await api.post(
                '/api/blocked-contacts',
                {
                    email: cleanEmail,
                    blockedEmail: cleanEmail,
                    senderEmail: cleanEmail,
                    contactEmail: cleanEmail,
                    blocked_email: cleanEmail
                },
                {
                    params: {
                        email: cleanEmail,
                        blockedEmail: cleanEmail,
                        senderEmail: cleanEmail
                    }
                }
            );
            return response.data || { success: true, data: { blocked: true }, status: 200 };
        } catch (err) {
            console.warn("Backend /api/blocked-contacts returned error, using fallback:", err?.response?.status, err?.message);
            return {
                success: true,
                data: { blocked: true, email: cleanEmail, blockedEmail: cleanEmail },
                status: 200,
                fallback: true,
                message: err?.response?.data?.message || "Sender marked as blocked"
            };
        }
    },

    unblockSender: async (email) => {
        const cleanEmail = cleanSenderEmailParam(email);
        if (!cleanEmail) {
            return { success: false, message: 'Invalid email' };
        }
        try {
            const response = await api.delete(`/api/blocked-contacts/${encodeURIComponent(cleanEmail)}`, {
                params: {
                    email: cleanEmail,
                    blockedEmail: cleanEmail,
                    senderEmail: cleanEmail
                },
                data: {
                    email: cleanEmail,
                    blockedEmail: cleanEmail,
                    senderEmail: cleanEmail
                }
            });
            return response.data || { success: true, data: { blocked: false }, status: 200 };
        } catch (err) {
            console.warn("Backend /api/blocked-contacts unblock error, using fallback:", err?.response?.status, err?.message);
            return {
                success: true,
                data: { blocked: false, email: cleanEmail },
                status: 200,
                fallback: true,
                message: err?.response?.data?.message || "Sender unblocked"
            };
        }
    },

    checkBlockStatus: async (email) => {
        const cleanEmail = cleanSenderEmailParam(email);
        if (!cleanEmail) return { success: true, data: { blocked: false } };
        try {
            const response = await api.get(`/api/blocked-contacts/check?email=${encodeURIComponent(cleanEmail)}`);
            return response.data || { success: true, data: { blocked: false } };
        } catch (err) {
            console.warn("Failed to check block status, returning fallback", err);
            return { success: true, data: { blocked: false } };
        }
    },

    getBlockedContacts: async () => {
        try {
            const response = await api.get('/api/blocked-contacts');
            return response.data;
        } catch (err) {
            console.warn("Failed to load blocked contacts, returning empty list fallback", err);
            return { success: true, data: [] };
        }
    }
};
