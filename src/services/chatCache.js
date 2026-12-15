// High-performance Stale-While-Revalidate Chat & Colab Cache Service
// Provides instant (< 50ms) synchronous loads from L1 (Memory) and L2 (SessionStorage),
// request deduplication, and prefetching on card hover.

import { getActiveEmail, normalizeEmailKey } from '../utils/tokenStorage.js';

const memoryCache = {
  userChats: new Map(),      // scope -> { data, timestamp }
  chatsById: new Map(),      // scope::chatId -> chat
  messages: new Map(),       // scope::chatId -> { data, timestamp }
  broadcasts: new Map(),     // scope::chatId -> { data, timestamp }
  members: new Map(),        // scope::chatId -> { data, timestamp }
  inFlight: new Map(),       // scope::key -> Promise
};

const SS_PREFIX = 'bnx_colab_';
const CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes stale time for background revalidation

const getAccountScope = (explicitEmail = null) => {
  const raw = explicitEmail || getActiveEmail() || 'anon';
  return normalizeEmailKey(raw) || 'anon';
};

const makeScopedKey = (key, explicitEmail = null) => `${getAccountScope(explicitEmail)}::${key}`;

const makeSSKey = (key, explicitEmail = null) => `${getAccountScope(explicitEmail)}_${key}`;

// Safe sessionStorage reader
const readSS = (key, explicitEmail = null) => {
  try {
    const raw = sessionStorage.getItem(SS_PREFIX + makeSSKey(key, explicitEmail));
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
};

// Safe sessionStorage writer with quota protection
const writeSS = (key, data, explicitEmail = null) => {
  const storageKey = SS_PREFIX + makeSSKey(key, explicitEmail);
  try {
    // Sanitize large base64 attachments from storage to keep sessionStorage tiny (< 50KB) and prevent QuotaExceededError
    const serialized = JSON.stringify(data, (k, v) => {
      if (typeof v === 'string' && v.startsWith('data:') && v.length > 1000) {
        return '[data-url-omitted-from-storage]';
      }
      return v;
    });
    sessionStorage.setItem(storageKey, serialized);
  } catch (e) {
    try {
      // If quota exceeded, clean up stale colab keys and retry once
      Object.keys(sessionStorage).forEach(k => {
        if (k.startsWith(SS_PREFIX) && k !== storageKey) {
          sessionStorage.removeItem(k);
        }
      });
      sessionStorage.setItem(storageKey, JSON.stringify(data));
    } catch (e2) {
      // Gracefully ignore storage quota limits
    }
  }
};

// Initialize memory cache from sessionStorage for the active account
const rehydrateFromStorage = () => {
  try {
    const scope = getAccountScope();
    const cachedChats = readSS('chats_list', scope);
    if (Array.isArray(cachedChats)) {
      cachedChats.forEach(c => {
        if (c && c.id) {
          memoryCache.chatsById.set(makeScopedKey(String(c.id), scope), c);
        }
      });
    }
  } catch (e) {
    // Ignore
  }
};

rehydrateFromStorage();

export const chatCache = {
  // Clear any existing in-flight promise for a key
  clearInFlight(key) {
    if (key) {
      memoryCache.inFlight.delete(makeScopedKey(key));
    }
  },

  // Deduplicate inflight requests per account to prevent redundant simultaneous network calls
  dedupe(key, fetcher, signal = null, force = false) {
    if (!key) return typeof fetcher === 'function' ? fetcher() : Promise.resolve(fetcher);
    if (signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));

    const scoped = makeScopedKey(key);

    if (force) {
      memoryCache.inFlight.delete(scoped);
    }

    let promise = memoryCache.inFlight.get(scoped);
    if (!promise) {
      try {
        const result = fetcher();
        promise = Promise.resolve(result)
          .finally(() => {
            memoryCache.inFlight.delete(scoped);
          });
        memoryCache.inFlight.set(scoped, promise);
      } catch (err) {
        memoryCache.inFlight.delete(scoped);
        return Promise.reject(err);
      }
    }

    if (signal) {
      return new Promise((resolve, reject) => {
        const abortHandler = () => {
          // Immediately evict in-flight request when aborted so subsequent attempts / retries don't hang on an aborted promise
          memoryCache.inFlight.delete(scoped);
          reject(new DOMException('Aborted', 'AbortError'));
        };
        signal.addEventListener('abort', abortHandler, { once: true });
        promise.then(
          (val) => {
            signal.removeEventListener('abort', abortHandler);
            resolve(val);
          },
          (err) => {
            signal.removeEventListener('abort', abortHandler);
            reject(err);
          }
        );
      });
    }

    return promise;
  },

  // User Chats (Colab list)
  getUserChats(email) {
    const scope = getAccountScope(email);
    if (!email && scope === 'anon') return null;
    const mem = memoryCache.userChats.get(scope);
    if (mem?.data) return mem.data;

    const stored = readSS(`user_chats`, scope);
    if (stored && Array.isArray(stored)) {
      memoryCache.userChats.set(scope, { data: stored, timestamp: Date.now() });
      stored.forEach(c => {
        if (c?.id) {
          memoryCache.chatsById.set(makeScopedKey(String(c.id), scope), c);
        }
      });
      return stored;
    }
    return null;
  },

  setUserChats(email, chats) {
    const scope = getAccountScope(email);
    if ((!email && scope === 'anon') || !Array.isArray(chats)) return;
    memoryCache.userChats.set(scope, { data: chats, timestamp: Date.now() });
    chats.forEach(c => {
      if (c?.id) {
        memoryCache.chatsById.set(makeScopedKey(String(c.id), scope), c);
      }
    });
    writeSS('user_chats', chats, scope);
    writeSS('chats_list', chats, scope);
  },

  hasUserChats(email) {
    return Boolean(this.getUserChats(email)?.length);
  },

  // Single Chat lookup
  getChat(chatId) {
    if (!chatId) return null;
    const scoped = makeScopedKey(String(chatId));
    const fromMem = memoryCache.chatsById.get(scoped);
    if (fromMem) return fromMem;

    const fromSS = readSS(`chat_${chatId}`);
    if (fromSS) {
      memoryCache.chatsById.set(scoped, fromSS);
      return fromSS;
    }

    // Try finding in cached list
    const chatsList = readSS('chats_list');
    if (Array.isArray(chatsList)) {
      const found = chatsList.find(c => String(c.id) === String(chatId));
      if (found) {
        this.setChat(chatId, found);
        return found;
      }
    }
    return null;
  },

  setChat(chatId, chat) {
    if (!chatId || !chat) return;
    memoryCache.chatsById.set(makeScopedKey(String(chatId)), chat);
    writeSS(`chat_${chatId}`, chat);
  },

  // Messages
  getMessages(chatId) {
    if (!chatId) return null;
    const scoped = makeScopedKey(String(chatId));
    const mem = memoryCache.messages.get(scoped);
    if (mem?.data) return mem.data;

    const stored = readSS(`messages_${chatId}`);
    if (stored && Array.isArray(stored)) {
      memoryCache.messages.set(scoped, { data: stored, timestamp: Date.now() });
      return stored;
    }
    return null;
  },

  setMessages(chatId, messages) {
    if (!chatId || !Array.isArray(messages)) return;
    const confirmedOnly = messages.filter(m => m && !m.isOptimistic && !m.sendFailed);
    memoryCache.messages.set(makeScopedKey(String(chatId)), { data: confirmedOnly, timestamp: Date.now() });
    writeSS(`messages_${chatId}`, confirmedOnly);
  },

  hasMessages(chatId) {
    const list = this.getMessages(chatId);
    return Array.isArray(list);
  },

  // Broadcasts
  getBroadcasts(chatId) {
    if (!chatId) return null;
    const scoped = makeScopedKey(String(chatId));
    const mem = memoryCache.broadcasts.get(scoped);
    if (mem?.data) return mem.data;

    const stored = readSS(`broadcasts_${chatId}`);
    if (stored && Array.isArray(stored)) {
      memoryCache.broadcasts.set(scoped, { data: stored, timestamp: Date.now() });
      return stored;
    }
    return null;
  },

  setBroadcasts(chatId, broadcasts) {
    if (!chatId || !Array.isArray(broadcasts)) return;
    memoryCache.broadcasts.set(makeScopedKey(String(chatId)), { data: broadcasts, timestamp: Date.now() });
    writeSS(`broadcasts_${chatId}`, broadcasts);
  },

  hasBroadcasts(chatId) {
    const list = this.getBroadcasts(chatId);
    return Array.isArray(list);
  },

  invalidateBroadcasts(chatId) {
    if (!chatId) return;
    memoryCache.broadcasts.delete(makeScopedKey(String(chatId)));
    try {
      sessionStorage.removeItem(SS_PREFIX + makeSSKey(`broadcasts_${chatId}`));
    } catch (e) {}
  },

  invalidateChat(chatId) {
    if (!chatId) return;
    memoryCache.chatsById.delete(makeScopedKey(String(chatId)));
    this.invalidateBroadcasts(chatId);
  },

  // Members
  getMembers(chatId) {
    if (!chatId) return null;
    const scoped = makeScopedKey(String(chatId));
    const mem = memoryCache.members.get(scoped);
    if (mem?.data) return mem.data;

    const stored = readSS(`members_${chatId}`);
    if (stored && Array.isArray(stored)) {
      memoryCache.members.set(scoped, { data: stored, timestamp: Date.now() });
      return stored;
    }
    return null;
  },

  setMembers(chatId, members) {
    if (!chatId || !Array.isArray(members)) return;
    memoryCache.members.set(makeScopedKey(String(chatId)), { data: members, timestamp: Date.now() });
    writeSS(`members_${chatId}`, members);
  },

  invalidateMembers(chatId) {
    if (!chatId) return;
    memoryCache.members.delete(makeScopedKey(String(chatId)));
    try {
      sessionStorage.removeItem(SS_PREFIX + makeSSKey(`members_${chatId}`));
    } catch (e) {}
  },

  // Pending Invitations
  getInvitations() {
    const scope = getAccountScope();
    const mem = memoryCache.invitations?.get?.(scope);
    if (mem?.data) return mem.data;
    const stored = readSS('invitations', scope);
    if (stored && Array.isArray(stored)) {
      if (!(memoryCache.invitations instanceof Map)) {
        memoryCache.invitations = new Map();
      }
      memoryCache.invitations.set(scope, { data: stored, timestamp: Date.now() });
      return stored;
    }
    return null;
  },

  setInvitations(invitations) {
    if (!Array.isArray(invitations)) return;
    const scope = getAccountScope();
    if (!(memoryCache.invitations instanceof Map)) {
      memoryCache.invitations = new Map();
    }
    memoryCache.invitations.set(scope, { data: invitations, timestamp: Date.now() });
    writeSS('invitations', invitations, scope);
  },

  // Clear all memory & sessionStorage caches on account switch or login
  clearAll() {
    memoryCache.userChats.clear();
    memoryCache.chatsById.clear();
    memoryCache.messages.clear();
    memoryCache.broadcasts.clear();
    memoryCache.members.clear();
    memoryCache.inFlight.clear();
    if (memoryCache.invitations instanceof Map) {
      memoryCache.invitations.clear();
    } else {
      delete memoryCache.invitations;
    }
    if (this._prefetchTimer) {
      clearTimeout(this._prefetchTimer);
      this._prefetchTimer = null;
    }
    try {
      Object.keys(sessionStorage).forEach(k => {
        if (k.startsWith(SS_PREFIX)) {
          sessionStorage.removeItem(k);
        }
      });
    } catch (e) {}
  },

  // Prefetch Chat Room Data (called on hover over a Colab item)
  _prefetchTimer: null,
  prefetchChat(chatId, chatAPI) {
    if (!chatId || !chatAPI) return;
    const scoped = makeScopedKey(String(chatId));

    // If already in memory and fresh, skip
    const existingMsgs = memoryCache.messages.get(scoped);
    if (existingMsgs && (Date.now() - existingMsgs.timestamp < CACHE_TTL_MS)) {
      return;
    }

    if (this._prefetchTimer) {
      clearTimeout(this._prefetchTimer);
    }
    this._prefetchTimer = setTimeout(() => {
      chatAPI.getMessageHistory(chatId, { timeout: 20000 }).catch(() => {});
    }, 300);
  },
};

export default chatCache;
