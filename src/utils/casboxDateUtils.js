/**
 * Pure local-calendar date utilities for Casbox conversation date separators.
 */

export const parseTimestamp = (timestamp) => {
  if (!timestamp) return new Date(0);
  try {
    if (timestamp instanceof Date) {
      return isNaN(timestamp.getTime()) ? new Date(0) : timestamp;
    }
    if (typeof timestamp === 'number') {
      const d = new Date(timestamp);
      return isNaN(d.getTime()) ? new Date(0) : d;
    }
    if (Array.isArray(timestamp)) {
      // Jackson array format from UTC server: [year, month, day, hour, minute, second, nano]
      const [year, month = 1, day = 1, hour = 0, minute = 0, second = 0] = timestamp;
      const d = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
      return isNaN(d.getTime()) ? new Date(0) : d;
    }
    if (typeof timestamp === 'string') {
      let str = timestamp.trim();
      if (!str) return new Date(0);

      if (str.includes(' ') && !str.includes('T')) {
        str = str.replace(' ', 'T');
      }

      // Backend stores and sends UTC timestamps formatted with ISO_LOCAL_DATE_TIME (without 'Z').
      // If no timezone offset (Z or +/-HH:mm) is present, treat as UTC by appending 'Z'.
      const hasTimezone = /Z$|[+-]\d{2}(:?\d{2})?$/i.test(str);
      if (!hasTimezone) {
        str = `${str}Z`;
      }

      const d = new Date(str);
      return isNaN(d.getTime()) ? new Date(0) : d;
    }
    const d = new Date(timestamp);
    return isNaN(d.getTime()) ? new Date(0) : d;
  } catch {
    return new Date(0);
  }
};

export const getMessageDateKey = (timestamp) => {
  if (!timestamp) return '';
  const d = parseTimestamp(timestamp);
  if (!d || isNaN(d.getTime()) || d.getTime() === 0) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Returns whole calendar-day difference (referenceDate - targetDate) in local timezone,
 * immune to 23/25-hour DST transitions.
 */
export const getCalendarDayDifference = (targetDate, referenceDate = new Date()) => {
  const targetLocalUtc = Date.UTC(
    targetDate.getFullYear(),
    targetDate.getMonth(),
    targetDate.getDate()
  );
  const refLocalUtc = Date.UTC(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  return Math.round((refLocalUtc - targetLocalUtc) / 86400000);
};

export const formatChatDateSeparator = (timestamp, referenceDate = new Date()) => {
  if (!timestamp) return '';
  const d = parseTimestamp(timestamp);
  if (!d || isNaN(d.getTime()) || d.getTime() === 0) return '';

  const ref = referenceDate instanceof Date && !isNaN(referenceDate.getTime())
    ? referenceDate
    : new Date();

  const diffDays = getCalendarDayDifference(d, ref);

  if (diffDays === 0) {
    return 'Today';
  }
  if (diffDays === 1) {
    return 'Yesterday';
  }

  const weekday = d.toLocaleDateString('en-US', { weekday: 'long' });

  if (diffDays >= 2 && diffDays <= 6) {
    return weekday;
  }

  const day = d.getDate();
  const month = d.toLocaleDateString('en-US', { month: 'short' });
  const year = d.getFullYear();
  return `${weekday}, ${day} ${month} ${year}`;
};

export const getMsUntilNextLocalMidnight = (now = new Date()) => {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    50
  );
  return Math.max(1000, nextMidnight.getTime() - now.getTime());
};
