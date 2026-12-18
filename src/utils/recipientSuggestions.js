/**
 * Recipient Autocomplete Suggestions Utility for BNXmail
 * Harvests, caches, and filters recipient suggestions based on the
 * logged-in user's sent and received email history.
 */

import { getCachedAvatar, seedAvatarCache } from './profileAvatarCache.js';

const AVATAR_COLORS = [
  'bg-blue-600',
  'bg-emerald-600',
  'bg-violet-600',
  'bg-amber-600',
  'bg-rose-600',
  'bg-indigo-600',
  'bg-teal-600',
  'bg-cyan-600',
];

export const getAvatarColor = (str) => {
  if (!str) return AVATAR_COLORS[0];
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  const index = Math.abs(hash) % AVATAR_COLORS.length;
  return AVATAR_COLORS[index];
};

export const getInitials = (nameOrEmail) => {
  if (!nameOrEmail) return '?';
  const clean = nameOrEmail.trim();
  if (clean.includes(' ')) {
    const parts = clean.split(/\s+/);
    if (parts.length >= 2 && parts[0] && parts[1]) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
  }
  return clean[0].toUpperCase();
};

export const splitAddresses = (input) => {
  if (!input) return [];
  if (Array.isArray(input)) {
    return input.flatMap((item) => splitAddresses(item));
  }
  if (typeof input === 'object') {
    const addr = input.email || input.address || input.value || input.recipientEmail || input.recipient;
    if (!addr || typeof addr !== 'string') return [];
    const cleanAddr = addr.trim();
    const displayName = typeof input.name === 'string' ? input.name.trim() : '';
    if (displayName && displayName.toLowerCase() !== cleanAddr.toLowerCase() && !cleanAddr.includes('<')) {
      return [`"${displayName.replace(/"/g, '')}" <${cleanAddr}>`];
    }
    return [cleanAddr];
  }
  const str = String(input);
  const items = [];
  let current = '';
  let inQuotes = false;
  let angleDepth = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    if (char === '"' && (i === 0 || str[i - 1] !== '\\')) inQuotes = !inQuotes;
    else if (!inQuotes && char === '<') angleDepth += 1;
    else if (!inQuotes && char === '>' && angleDepth > 0) angleDepth -= 1;
    else if ((char === ',' || char === ';' || char === '\n' || char === '\r') && !inQuotes && angleDepth === 0) {
      if (current.trim()) items.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim()) items.push(current.trim());

  // Recombine unquoted "Last, First <email@domain.com>" fragments split across ','
  const merged = [];
  for (let i = 0; i < items.length; i++) {
    const token = items[i];
    if (
      !token.includes('@') &&
      !token.includes('<') &&
      !token.includes('>') &&
      i + 1 < items.length &&
      /<[^>]*@[^>]*>/.test(items[i + 1])
    ) {
      merged.push(`${token}, ${items[i + 1]}`);
      i += 1;
    } else {
      merged.push(token);
    }
  }
  return merged;
};

export const extractCleanEmail = (raw) => {
  if (!raw) return '';
  if (typeof raw === 'object') {
    return extractCleanEmail(raw.email || raw.address || raw.value || raw.recipientEmail || raw.recipient || '');
  }
  let str = String(raw).trim();
  if (!str) return '';
  const angleMatch = str.match(/<([^<>]+)>\s*$/);
  if (angleMatch && angleMatch[1]) {
    str = angleMatch[1].trim();
  }
  if (/^mailto:/i.test(str)) {
    str = str.slice('mailto:'.length).trim();
  }
  if (str.length >= 2 && ((str.startsWith('"') && str.endsWith('"')) || (str.startsWith("'") && str.endsWith("'")))) {
    str = str.slice(1, -1).trim();
  }
  if (str.startsWith('<') && str.endsWith('>')) {
    str = str.slice(1, -1).trim();
  }
  return str;
};

export const parseAddress = (addr) => {
  if (!addr) return null;
  if (typeof addr === 'object') {
    const email = extractCleanEmail(addr).toLowerCase();
    if (!email || !email.includes('@')) return null;
    const rawName = typeof addr.name === 'string' ? addr.name.trim() : '';
    return {
      name: rawName || email.split('@')[0],
      email
    };
  }
  const str = String(addr).trim();
  if (!str) return null;

  // Pattern: "Display Name" <email@domain.com> or Display Name <email@domain.com>
  const angleMatch = str.match(/^(.*)<([^<>]+)>\s*$/);
  if (angleMatch) {
    const name = (angleMatch[1] || '').replace(/^["'\s]+|["'\s]+$/g, '').trim();
    const email = extractCleanEmail(angleMatch[2]).toLowerCase();
    if (email && email.includes('@')) {
      return {
        name: name || email.split('@')[0],
        email
      };
    }
  }

  // Plain email or raw string
  const cleanEmail = extractCleanEmail(str).toLowerCase();
  if (cleanEmail && cleanEmail.includes('@')) {
    const name = cleanEmail.split('@')[0];
    return { name, email: cleanEmail };
  }

  return null;
};

export const extractEmailAddresses = (field) => {
  if (!field) return [];
  if (Array.isArray(field)) {
    return field.flatMap(extractEmailAddresses);
  }
  if (typeof field === 'object') {
    const addr = field.email || field.address || field.value;
    return addr ? [String(addr).trim().toLowerCase()] : [];
  }
  const str = String(field);
  const matches = str.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g);
  return matches ? matches.map(e => e.trim().toLowerCase()) : [];
};

export const isSelfSentEmail = (email, userEmail) => {
  if (!email || !userEmail) return false;
  const cleanUser = userEmail.trim().toLowerCase();

  const senderRaw = [email.senderEmail, email.from, email.sender].filter(Boolean);
  const senderList = extractEmailAddresses(senderRaw);
  const isSender = senderList.includes(cleanUser);
  if (!isSender) return false;

  const recipientRaw = [email.recipientEmail, email.to, email.cc, email.bcc, email.recipient].filter(Boolean);
  const recipientList = extractEmailAddresses(recipientRaw);
  return recipientList.includes(cleanUser);
};

export const extractContactsFromEmails = (emailList, currentUserEmail = '') => {
  if (!Array.isArray(emailList)) return [];
  const myEmail = (currentUserEmail || '').trim().toLowerCase();
  const contactsMap = new Map();

  emailList.forEach((email) => {
    if (!email) return;

    // Fields to inspect:
    // from / sender (received emails)
    // to / recipient (sent emails)
    // cc, bcc
    const rawFields = [
      email.from,
      email.sender,
      email.senderEmail,
      email.to,
      email.recipient,
      email.recipientEmail,
      email.cc,
      email.bcc
    ];

    rawFields.forEach((fieldVal) => {
      if (!fieldVal) return;
      const addresses = splitAddresses(fieldVal);
      addresses.forEach((addrStr) => {
        const parsed = parseAddress(addrStr);
        if (!parsed || !parsed.email) return;
        if (myEmail && parsed.email === myEmail) return;

        const key = parsed.email;
        if (!contactsMap.has(key)) {
          contactsMap.set(key, {
            email: parsed.email,
            name: parsed.name,
            count: 1,
            lastSeen: email.receivedDate || email.sentDate || email.date || email.createdAt || Date.now()
          });
        } else {
          const existing = contactsMap.get(key);
          existing.count = (existing.count || 1) + 1;
          // Prefer meaningful name over username fallback
          if (parsed.name && parsed.name !== parsed.email.split('@')[0]) {
            existing.name = parsed.name;
          }
        }
      });
    });
  });

  return Array.from(contactsMap.values());
};

const getStorageKey = (userEmail) => {
  const emailKey = (userEmail || 'default').toLowerCase().replace(/[^a-z0-9]/g, '_');
  return `bnx_recipient_history_${emailKey}`;
};

export const getStoredContacts = (userEmail) => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getStorageKey(userEmail));
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
};

export const saveStoredContacts = (userEmail, contacts) => {
  if (typeof window === 'undefined' || !contacts) return;
  try {
    localStorage.setItem(getStorageKey(userEmail), JSON.stringify(contacts));
  } catch (e) {}
};

export const isValidEmailAddress = (email) => {
  if (!email || typeof email !== 'string') return false;
  const clean = email.trim();
  // Standard syntax: username @ domain . tld (tld >= 2 letters, no trailing dots)
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  if (!emailRegex.test(clean)) return false;
  const parts = clean.split('@');
  if (parts.length !== 2) return false;
  const domainParts = parts[1].split('.');
  if (domainParts.length < 2) return false;
  const tld = domainParts[domainParts.length - 1];
  return typeof tld === 'string' && tld.length >= 2;
};

export const isValidRecipientEntry = (entry) => {
  const clean = extractCleanEmail(entry);
  return isValidEmailAddress(clean);
};

/**
 * Splits, extracts, validates, and deduplicates recipient inputs (chips + optional trailing input).
 * Handles plain emails, "Display Name <email>", multiple recipients, whitespace, arrays, and objects.
 */
export const normalizeRecipientList = (chipsInput, trailingInput = '', contacts = []) => {
  const rawTokens = [
    ...splitAddresses(chipsInput || ''),
    ...splitAddresses(trailingInput || ''),
  ];
  const seen = new Set();
  const recipients = [];
  const invalidEntries = [];

  rawTokens.forEach((rawToken) => {
    const trimmedToken = typeof rawToken === 'string' ? rawToken.trim() : '';
    if (!trimmedToken) return;
    if (/^(null|undefined|\[\]|""|<>)$/i.test(trimmedToken)) return;

    const cleanEmail = extractCleanEmail(trimmedToken);
    const isExistingContact = (contacts || []).some(
      (c) => c && c.email && cleanEmail && c.email.toLowerCase() === cleanEmail.toLowerCase()
    );
    if (cleanEmail && (isExistingContact || isValidEmailAddress(cleanEmail))) {
      const key = cleanEmail.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        recipients.push(cleanEmail);
      }
    } else {
      invalidEntries.push(trimmedToken);
    }
  });

  return {
    recipients,
    recipientString: recipients.join(', '),
    invalidEntries,
  };
};

export const getCategoryPriority = (category) => {
  if (!category) return 4;
  switch (String(category).toUpperCase()) {
    case 'INBOX': return 1;
    case 'SENT': return 2;
    case 'BNXMAIL_USER':
    case 'DATABASE_USER': return 3;
    case 'STARRED':
    case 'SAVED_CONTACT':
    case 'CONTACT':
    case 'PREVIOUS_CONTACT':
      return 4;
    case 'NEW_RECIPIENT': return 5;
    default: return 4;
  }
};

export const recordSentRecipient = (userEmail, recipientStr) => {
  if (!recipientStr || typeof window === 'undefined') return;
  const myEmail = (userEmail || '').trim().toLowerCase();
  const existingContacts = getStoredContacts(userEmail);
  const map = new Map(existingContacts.map(c => [c.email, c]));

  const addrs = splitAddresses(recipientStr);
  addrs.forEach(addr => {
    const parsed = parseAddress(addr);
    if (!parsed || !parsed.email) return;
    if (myEmail && parsed.email === myEmail) return;

    if (map.has(parsed.email)) {
      const existing = map.get(parsed.email);
      existing.count = (existing.count || 0) + 1;
      existing.lastSeen = Date.now();
      if (parsed.name && parsed.name !== parsed.email.split('@')[0]) {
        existing.name = parsed.name;
      }
    } else {
      map.set(parsed.email, {
        email: parsed.email,
        name: parsed.name || parsed.email.split('@')[0],
        category: 'SENT',
        source: 'SENT',
        isPreviousContact: true,
        count: 1,
        lastSeen: Date.now()
      });
    }
  });

  const updated = Array.from(map.values());
  saveStoredContacts(userEmail, updated);
};

const contactSyncInFlight = new Map();
const contactSyncLastAt = new Map();
const CONTACT_SYNC_TTL_MS = 60000;

export const fetchAndSyncContacts = async (userEmail, mailAPI, connectionAPI) => {
  if (!userEmail || !mailAPI) return getStoredContacts(userEmail);
  const myEmail = userEmail.trim().toLowerCase();
  const stored = getStoredContacts(myEmail);

  const lastAt = contactSyncLastAt.get(myEmail) || 0;
  if (stored.length > 0 && Date.now() - lastAt < CONTACT_SYNC_TTL_MS) {
    return stored;
  }

  if (contactSyncInFlight.has(myEmail)) {
    return contactSyncInFlight.get(myEmail);
  }

  const runSync = async () => {
    const contactsMap = new Map(stored.map(c => [c.email, c]));

  try {
    const promises = [
      mailAPI.getInbox ? mailAPI.getInbox(1, 50) : Promise.resolve({ data: [] }),
      mailAPI.getSent ? mailAPI.getSent(1, 50) : Promise.resolve({ data: [] }),
      mailAPI.getStarred ? mailAPI.getStarred(1, 50) : Promise.resolve({ data: [] }),
    ];
    if (connectionAPI && connectionAPI.getAccepted) {
      promises.push(connectionAPI.getAccepted());
    }

    const results = await Promise.allSettled(promises);
    const inboxRes = results[0];
    const sentRes = results[1];
    const starredRes = results[2];
    const connRes = results[3];

    const getList = (res) => {
      if (res && res.status === 'fulfilled' && res.value?.data) {
        const d = res.value.data.data !== undefined ? res.value.data.data : res.value.data;
        return Array.isArray(d) ? d : (d?.emails || d?.messages || []);
      }
      return [];
    };

    const inboxEmails = getList(inboxRes);
    const sentEmails = getList(sentRes);
    const starredEmails = getList(starredRes);

    const addContactToMap = (email, name, category, count = 1, lastSeen = Date.now(), avatarUrl = undefined) => {
      if (!email || !email.includes('@')) return;
      const cleanEmail = email.trim().toLowerCase();
      if (myEmail && cleanEmail === myEmail) return;

      const hasAvatarField = avatarUrl !== undefined;
      const normalizedAvatar = typeof avatarUrl === 'string' && avatarUrl.trim() ? avatarUrl.trim() : null;
      if (hasAvatarField) {
        seedAvatarCache(cleanEmail, normalizedAvatar);
      }

      const newPriority = getCategoryPriority(category);
      if (contactsMap.has(cleanEmail)) {
        const existing = contactsMap.get(cleanEmail);
        existing.count = Math.max(existing.count || 1, count);
        existing.lastSeen = Math.max(existing.lastSeen || 0, lastSeen);
        if (name && name !== cleanEmail.split('@')[0]) {
          existing.name = name;
        }
        if (hasAvatarField) {
          existing.avatarUrl = normalizedAvatar;
        }
        const existingPriority = getCategoryPriority(existing.category || existing.source);
        if (newPriority < existingPriority) {
          existing.category = category;
          existing.source = category;
        }
      } else {
        contactsMap.set(cleanEmail, {
          email: cleanEmail,
          name: name || cleanEmail.split('@')[0],
          category,
          source: category,
          ...(hasAvatarField ? { avatarUrl: normalizedAvatar } : {}),
          isPreviousContact: true,
          count,
          lastSeen
        });
      }
    };

    // 1. Inbox: Senders who previously emailed the user
    inboxEmails.forEach((e) => {
      const fromList = [e.from, e.sender, e.senderEmail].filter(Boolean);
      const emailAvatar = e.avatarUrl !== undefined ? e.avatarUrl : undefined;
      fromList.forEach((field) => {
        splitAddresses(field).forEach((addr) => {
          const parsed = parseAddress(addr);
          if (parsed && parsed.email) {
            addContactToMap(parsed.email, parsed.name, 'INBOX', 1, e.receivedDate || e.date || Date.now(), emailAvatar);
          }
        });
      });
    });

    // 2. Sent: Recipients previously emailed by the user
    sentEmails.forEach((e) => {
      const toList = [e.to, e.recipient, e.recipientEmail, e.cc, e.bcc].filter(Boolean);
      toList.forEach((field) => {
        splitAddresses(field).forEach((addr) => {
          const parsed = parseAddress(addr);
          if (parsed && parsed.email) {
            addContactToMap(parsed.email, parsed.name, 'SENT', 1, e.sentDate || e.date || Date.now());
          }
        });
      });
    });

    // 3. Starred: Contacts in starred emails
    starredEmails.forEach((e) => {
      const fromParsed = parseAddress(e.from || e.sender || e.senderEmail);
      const fromEmail = fromParsed?.email || null;
      const addrs = [e.from, e.sender, e.senderEmail, e.to, e.recipient, e.recipientEmail].filter(Boolean);
      addrs.forEach((field) => {
        splitAddresses(field).forEach((addr) => {
          const parsed = parseAddress(addr);
          if (parsed && parsed.email) {
            const matchedFromAvatar =
              fromEmail && parsed.email === fromEmail && e.avatarUrl !== undefined
                ? e.avatarUrl
                : undefined;
            addContactToMap(parsed.email, parsed.name, 'STARRED', 1, e.date || Date.now(), matchedFromAvatar);
          }
        });
      });
    });

    // 4. Saved Contacts & Accepted Connections
    if (connRes && connRes.status === 'fulfilled' && connRes.value?.data) {
      const conns = Array.isArray(connRes.value.data.data) ? connRes.value.data.data : (Array.isArray(connRes.value.data) ? connRes.value.data : []);
      conns.forEach((c) => {
        const email = c.contactEmail || c.email;
        const name = c.contactDisplayName || c.contactUsername || c.name;
        const connAvatar =
          c.contactProfilePictureUrl ||
          c.contactProfilePicture ||
          c.avatarUrl ||
          c.profilePictureUrl ||
          c.profilePicture;
        if (email) {
          addContactToMap(email, name, 'SAVED_CONTACT', 1, Date.now(), connAvatar !== undefined ? connAvatar : undefined);
        }
      });
    }

      const merged = Array.from(contactsMap.values());
      saveStoredContacts(myEmail, merged);
      contactSyncLastAt.set(myEmail, Date.now());
      return merged;
    } catch (err) {
      console.warn("Failed to sync recipient history in background:", err);
      return Array.from(contactsMap.values());
    }
  };

  let syncPromise = null;
  syncPromise = runSync().finally(() => {
    if (syncPromise && contactSyncInFlight.get(myEmail) === syncPromise) {
      contactSyncInFlight.delete(myEmail);
    }
  });
  contactSyncInFlight.set(myEmail, syncPromise);
  return syncPromise;
};

export const getActiveRecipientQuery = (inputValue) => {
  if (!inputValue) return '';
  const tokens = inputValue.split(/[,;]/);
  return tokens[tokens.length - 1].trim();
};

export const getExistingRecipientEmails = (inputValue) => {
  if (!inputValue) return new Set();
  const tokens = inputValue.split(/[,;]/);
  tokens.pop(); // remove last active token
  const set = new Set();
  tokens.forEach(t => {
    const parsed = parseAddress(t);
    if (parsed && parsed.email) {
      set.add(parsed.email.toLowerCase());
    } else {
      const clean = t.trim().toLowerCase();
      if (clean) set.add(clean);
    }
  });
  return set;
};

export const parseRecipientChips = (inputStr) => {
  if (!inputStr) return [];
  const addrs = splitAddresses(inputStr);
  const seen = new Set();
  const list = [];
  addrs.forEach(a => {
    const parsed = parseAddress(a);
    const fallback = typeof a === 'string' ? a.replace(/["'<>]/g, '').trim() : extractCleanEmail(a);
    const clean = parsed?.email || fallback;
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      list.push(clean);
    }
  });
  return list;
};

export const formatRecipientChips = (chips) => {
  if (!Array.isArray(chips)) return '';
  return chips.filter(Boolean).join(', ');
};

export const filterRecipientSuggestions = (contacts, inputValue, limit = 8, existingRecipientSet = null) => {
  const query = getActiveRecipientQuery(inputValue).trim().toLowerCase();
  if (!query || query.length === 0) {
    return { query: '', suggestions: [], isCompleteValidEmail: false, needsDatabaseLookup: false };
  }

  const existingEmails = existingRecipientSet instanceof Set 
    ? existingRecipientSet 
    : getExistingRecipientEmails(inputValue);

  // 1. Stage 1: Filter existing communication contacts by email or name (partial matching)
  const matches = (contacts || []).filter(c => {
    if (!c || !c.email) return false;
    const emailLower = c.email.toLowerCase();
    const nameLower = (c.name || '').toLowerCase();
    // Do not suggest someone already added
    if (existingEmails.has(emailLower)) return false;
    // Match query dynamically against email or name
    return emailLower.includes(query) || nameLower.includes(query);
  }).map(c => {
    const existingAvatar = c.avatarUrl ?? c.profilePictureUrl ?? c.profilePicture ?? c.avatar;
    const cached = existingAvatar === undefined ? getCachedAvatar(c.email) : null;
    const resolvedAvatar = existingAvatar !== undefined
      ? existingAvatar
      : (cached && cached.found ? cached.avatarUrl : undefined);
    return {
      ...c,
      ...(resolvedAvatar !== undefined ? { avatarUrl: resolvedAvatar } : {}),
      category: c.category || c.source || 'INBOX',
      source: c.category || c.source || 'INBOX',
      isPreviousContact: true
    };
  });

  // 2. Sort matches by priority:
  // Priority 1: Inbox -> Priority 2: Sent -> Priority 3: Database User -> Priority 4: Starred / Saved contacts
  matches.sort((a, b) => {
    const aPrio = getCategoryPriority(a.category || a.source);
    const bPrio = getCategoryPriority(b.category || b.source);
    if (aPrio !== bPrio) return aPrio - bPrio;

    const aEmail = a.email.toLowerCase();
    const bEmail = b.email.toLowerCase();
    const aName = (a.name || '').toLowerCase();
    const bName = (b.name || '').toLowerCase();

    const aEmailStarts = aEmail.startsWith(query);
    const bEmailStarts = bEmail.startsWith(query);
    if (aEmailStarts && !bEmailStarts) return -1;
    if (!aEmailStarts && bEmailStarts) return 1;

    const aNameStarts = aName.startsWith(query);
    const bNameStarts = bName.startsWith(query);
    if (aNameStarts && !bNameStarts) return -1;
    if (!aNameStarts && bNameStarts) return 1;

    const aWordStarts = aName.split(/\s+/).some(w => w.startsWith(query));
    const bWordStarts = bName.split(/\s+/).some(w => w.startsWith(query));
    if (aWordStarts && !bWordStarts) return -1;
    if (!aWordStarts && bWordStarts) return 1;

    const aCount = a.count || 1;
    const bCount = b.count || 1;
    if (bCount !== aCount) return bCount - aCount;

    return aEmail.localeCompare(bEmail);
  });

  const slicedMatches = matches.slice(0, limit);
  const isCompleteEmail = isValidEmailAddress(query);
  const alreadyInMatches = slicedMatches.some(m => m.email.toLowerCase() === query);
  const alreadySelected = existingEmails.has(query);
  const needsDatabaseLookup = isCompleteEmail && !alreadyInMatches && !alreadySelected;

  // 3. Fallback Priority 4/5: New recipient option ONLY if query is a complete and valid email address not already present
  if (isCompleteEmail && !alreadyInMatches && !alreadySelected && slicedMatches.length < limit) {
    slicedMatches.push({
      email: query,
      name: query.split('@')[0],
      category: 'NEW_RECIPIENT',
      source: 'NEW_RECIPIENT',
      isPreviousContact: false,
      isNewRecipient: true,
      count: 0
    });
  }

  return {
    query,
    suggestions: slicedMatches,
    isCompleteValidEmail: isCompleteEmail,
    needsDatabaseLookup
  };
};

/**
 * Merge local suggestions with server search/lookup results.
 * Preserves priority order: Inbox (1) -> Sent (2) -> Database User (3) -> Saved/Starred (4) -> New Recipient (5).
 */
export const mergeRecipientSuggestions = (localSuggestions, remoteData, query, limit = 8) => {
  const merged = [];
  const mergedByEmail = new Map();

  // 1. Add local communication contacts (Inbox, Sent, Starred, Saved)
  (localSuggestions || []).forEach((item) => {
    if (!item || !item.email) return;
    const k = item.email.toLowerCase();
    if (item.category !== 'NEW_RECIPIENT' && !mergedByEmail.has(k)) {
      const entry = { ...item };
      mergedByEmail.set(k, entry);
      merged.push(entry);
    }
  });

  // 2. Add or enrich from remote items (authoritative avatarUrl + richer name from server)
  const remoteList = Array.isArray(remoteData) ? remoteData : (remoteData && remoteData.email ? [remoteData] : []);
  remoteList.forEach((item) => {
    if (!item || !item.email) return;
    const k = item.email.toLowerCase();
    const hasRemoteAvatar =
      item.avatarUrl !== undefined ||
      item.profilePictureUrl !== undefined ||
      item.profilePicture !== undefined ||
      item.avatar !== undefined;
    const remoteAvatar =
      item.avatarUrl ??
      item.profilePictureUrl ??
      item.profilePicture ??
      item.avatar ??
      null;

    if (hasRemoteAvatar && item.source !== 'NEW_RECIPIENT' && item.category !== 'NEW_RECIPIENT') {
      seedAvatarCache(k, remoteAvatar);
    }

    if (mergedByEmail.has(k)) {
      const existing = mergedByEmail.get(k);
      if (hasRemoteAvatar) {
        existing.avatarUrl = remoteAvatar;
        existing.avatarResolved = true;
      }
      if (
        item.name &&
        item.name.trim() &&
        (!existing.name || existing.name.toLowerCase() === k.split('@')[0])
      ) {
        existing.name = item.name.trim();
      }
    } else {
      const isDbUser = item.source === 'BNXMAIL_USER' || item.category === 'DATABASE_USER';
      const entry = {
        ...item,
        avatarUrl: remoteAvatar,
        avatarResolved: hasRemoteAvatar,
        category: isDbUser ? 'DATABASE_USER' : (item.category || item.source || 'INBOX'),
        source: item.source || 'INBOX'
      };
      mergedByEmail.set(k, entry);
      merged.push(entry);
    }
  });

  // 3. If query is a complete valid email not found in communication contacts or database users:
  // Provide manual new recipient option
  const cleanQ = (query || '').trim().toLowerCase();
  if (isValidEmailAddress(cleanQ) && !mergedByEmail.has(cleanQ) && merged.length < limit) {
    const newEntry = {
      email: cleanQ,
      name: cleanQ.split('@')[0],
      category: 'NEW_RECIPIENT',
      source: 'NEW_RECIPIENT',
      isPreviousContact: false,
      isNewRecipient: true,
      count: 0
    };
    mergedByEmail.set(cleanQ, newEntry);
    merged.push(newEntry);
  }

  // Sort by category priority
  merged.sort((a, b) => {
    const aPrio = getCategoryPriority(a.category || a.source);
    const bPrio = getCategoryPriority(b.category || b.source);
    if (aPrio !== bPrio) return aPrio - bPrio;
    return (a.email || '').localeCompare(b.email || '');
  });

  return merged.slice(0, limit);
};

export const applyRecipientSuggestion = (currentValue, suggestionEmail) => {
  if (!currentValue) return `${suggestionEmail}, `;
  const parts = currentValue.split(/[,;]/);
  parts.pop(); // Remove the currently typed query part
  const cleaned = parts.map(p => p.trim()).filter(Boolean);
  cleaned.push(suggestionEmail.trim());
  return cleaned.join(', ') + ', ';
};

/**
 * Extracts and normalizes an array of recipient email strings from any input format
 * (comma/semicolon-separated string, array of strings, object, etc.)
 */
export const extractRecipientAddresses = (field) => {
  if (!field) return [];
  if (Array.isArray(field)) {
    return field.flatMap(item => extractRecipientAddresses(item));
  }
  if (typeof field === 'object') {
    if (field.email) return [field.email.trim()];
    if (field.address) return [field.address.trim()];
    if (field.value) return extractRecipientAddresses(field.value);
    return [];
  }
  if (typeof field !== 'string') return [];
  return splitAddresses(field).map(addrStr => {
    const parsed = parseAddress(addrStr);
    return parsed?.email || addrStr.trim();
  }).filter(Boolean);
};

/**
 * Returns distinct recipient groups (to, cc, bcc, all) for an email object.
 */
export const getParsedRecipientGroups = (email) => {
  if (!email) return { to: [], cc: [], bcc: [], all: [] };

  const dedupe = (arr) => {
    const seen = new Set();
    const result = [];
    arr.forEach(item => {
      if (!item) return;
      const k = item.toLowerCase().trim();
      if (!seen.has(k)) {
        seen.add(k);
        result.push(item.trim());
      }
    });
    return result;
  };

  const toList = [
    ...extractRecipientAddresses(email.to),
    ...extractRecipientAddresses(email.recipientEmail),
    ...extractRecipientAddresses(email.recipient),
    ...extractRecipientAddresses(email.recipients),
  ];
  const ccList = extractRecipientAddresses(email.cc);
  const bccList = extractRecipientAddresses(email.bcc);

  const cleanTo = dedupe(toList);
  const cleanCc = dedupe(ccList);
  const cleanBcc = dedupe(bccList);

  const allSeen = new Set();
  const all = [];
  [...cleanTo, ...cleanCc, ...cleanBcc].forEach(addr => {
    const k = addr.toLowerCase();
    if (!allSeen.has(k)) {
      allSeen.add(k);
      all.push(addr);
    }
  });

  return { to: cleanTo, cc: cleanCc, bcc: cleanBcc, all };
};

/**
 * Formats a specific recipient group (e.g. 'to', 'cc', 'bcc') as a comma-separated string.
 */
export const formatRecipientGroupDisplay = (email, group = 'to') => {
  if (!email) return '';
  const groups = getParsedRecipientGroups(email);
  if (groups[group] && groups[group].length > 0) {
    return groups[group].join(', ');
  }
  if (group === 'to') {
    return email.to || email.recipientEmail || email.recipient || '';
  }
  if (group === 'cc') return email.cc || '';
  if (group === 'bcc') return email.bcc || '';
  return '';
};

/**
 * Formats all recipient addresses (To, Cc, Bcc) for display in email rows and summary views.
 * If multiple recipients exist, joins them with commas.
 */
export const formatRecipientsDisplay = (email) => {
  if (!email) return '';
  const { all, to } = getParsedRecipientGroups(email);
  if (all.length > 0) {
    return all.join(', ');
  }
  return email.to || email.recipientEmail || email.recipient || '';
};

/**
 * Formats a complete tooltip with To, Cc, and Bcc breakdown for hovering.
 */
export const getRecipientFullTooltip = (email) => {
  if (!email) return '';
  const { to, cc, bcc } = getParsedRecipientGroups(email);
  const parts = [];
  if (to.length > 0) {
    parts.push(`To: ${to.join(', ')}`);
  }
  if (cc.length > 0) {
    parts.push(`Cc: ${cc.join(', ')}`);
  }
  if (bcc.length > 0) {
    parts.push(`Bcc: ${bcc.join(', ')}`);
  }
  if (parts.length > 0) {
    return parts.join(' | ');
  }
  return email.to || email.recipientEmail || email.recipient || '';
};

/**
 * Expands a single sent email into separate display rows for each recipient (To, Cc, Bcc).
 * Each row retains the original email object, but specifies:
 * - _displayRecipient: the individual recipient address (e.g. "recipient1@gmail.com")
 * - _displayRecipientType: "TO", "CC", or "BCC"
 * - _rowKey: unique string key for this recipient row
 */
export const expandEmailByRecipients = (email) => {
  if (!email) return [];
  const groups = getParsedRecipientGroups(email);
  const rows = [];
  const uid = email.uid ?? email.id ?? Math.random().toString(36).substring(2);

  // 1. Process To recipients
  if (groups.to && groups.to.length > 0) {
    groups.to.forEach((addr, idx) => {
      rows.push({
        ...email,
        _displayRecipient: addr,
        _displayRecipientType: 'TO',
        _rowKey: `${uid}__to__${addr}__${idx}`,
      });
    });
  }

  // 2. Process Cc recipients
  if (groups.cc && groups.cc.length > 0) {
    groups.cc.forEach((addr, idx) => {
      rows.push({
        ...email,
        _displayRecipient: addr,
        _displayRecipientType: 'CC',
        _rowKey: `${uid}__cc__${addr}__${idx}`,
      });
    });
  }

  // 3. Process Bcc recipients
  if (groups.bcc && groups.bcc.length > 0) {
    groups.bcc.forEach((addr, idx) => {
      rows.push({
        ...email,
        _displayRecipient: addr,
        _displayRecipientType: 'BCC',
        _rowKey: `${uid}__bcc__${addr}__${idx}`,
      });
    });
  }

  // Fallback if no recipients parsed
  if (rows.length === 0) {
    const fallbackAddr = email.to || email.recipientEmail || email.recipient || 'Unknown';
    rows.push({
      ...email,
      _displayRecipient: fallbackAddr,
      _displayRecipientType: 'TO',
      _rowKey: `${uid}__fallback__0`,
    });
  }

  return rows;
};

/**
 * Exclude any suggestion whose email already exists in the selected recipients set.
 */
export const filterOutExistingRecipients = (suggestions = [], existingRecipients = new Set()) => {
  const existingSet = existingRecipients instanceof Set
    ? existingRecipients
    : new Set(
        Array.isArray(existingRecipients)
          ? existingRecipients.map((e) => String(e || '').trim().toLowerCase()).filter(Boolean)
          : []
      );
  if (existingSet.size === 0) return Array.isArray(suggestions) ? suggestions : [];
  return (Array.isArray(suggestions) ? suggestions : []).filter(
    (item) => item && item.email && !existingSet.has(String(item.email).trim().toLowerCase())
  );
};

/**
 * Resolves committed recipient chips plus any valid trailing typed email into a normalized list,
 * rejecting incomplete trailing addresses without altering existing selected chips.
 */
export const resolveEffectiveRecipientList = (chipsInput, trailingInput = '', contacts = []) => {
  const baseChips = parseRecipientChips(chipsInput || '');
  const seen = new Set(baseChips.map((c) => c.toLowerCase()));
  const recipients = [...baseChips];
  let invalidTrailing = '';

  const trailing = typeof trailingInput === 'string' ? trailingInput.trim() : '';
  if (trailing) {
    const trailingTokens = splitAddresses(trailing.replace(/[,;]+$/, '').trim());
    for (const rawToken of trailingTokens) {
      const cleanToken = extractCleanEmail(rawToken) || rawToken.trim();
      const isExistingContact = (contacts || []).some(
        (c) => c && c.email && cleanToken && c.email.toLowerCase() === cleanToken.toLowerCase()
      );
      if (cleanToken && (isExistingContact || isValidEmailAddress(cleanToken))) {
        const key = cleanToken.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          recipients.push(cleanToken);
        }
      } else {
        invalidTrailing = rawToken.trim();
        break;
      }
    }
  }

  return {
    recipients,
    recipientString: recipients.join(', '),
    invalidTrailing,
  };
};



