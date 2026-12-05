/**
 * VYLO Time Restriction Utilities (Modules 3 & 6)
 * Uses Asia/Kolkata (IST) timezone strictly on the backend.
 * - Module 3: Payment processing window strictly between 5:00 AM and 11:45 AM IST.
 * - Module 6: Mobile-device login window strictly between 10:00 AM and 1:00 PM IST.
 */

const TIMEZONE = 'Asia/Kolkata';

// Module 3 Payment Window Boundaries in Seconds from Midnight IST
// 5:00:00 AM IST = 5 * 3600 = 18,000 seconds
// 11:45:00 AM IST = 11 * 3600 + 45 * 60 = 42,300 seconds
const WINDOW_START_SECONDS = 5 * 3600;
const WINDOW_END_SECONDS = 11 * 3600 + 45 * 60;

// Module 6 Mobile Login Window Boundaries in Seconds from Midnight IST
// 10:00:00 AM IST = 10 * 3600 = 36,000 seconds
// 1:00:00 PM IST  = 13 * 3600 = 46,800 seconds
const MOBILE_LOGIN_START_SECONDS = 10 * 3600;
const MOBILE_LOGIN_END_SECONDS = 13 * 3600;

/**
 * Extracts date and time components in Asia/Kolkata timezone
 * @param {Date|number|string} inputDate
 * @returns {{ year: number, month: number, day: number, hour: number, minute: number, second: number }}
 */
function getISTDateTime(inputDate = new Date()) {
  const date = inputDate instanceof Date ? inputDate : new Date(inputDate);
  if (isNaN(date.getTime())) {
    throw new Error('Invalid Date provided to getISTDateTime');
  }

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  const parts = formatter.formatToParts(date);
  const getPart = (type) => parts.find((p) => p.type === type)?.value;

  const year = parseInt(getPart('year'), 10);
  const month = parseInt(getPart('month'), 10);
  const day = parseInt(getPart('day'), 10);
  let hour = parseInt(getPart('hour'), 10);
  if (hour === 24) hour = 0; // Normalize ICU midnight '24' to '00'
  const minute = parseInt(getPart('minute'), 10);
  const second = parseInt(getPart('second'), 10);

  return { year, month, day, hour, minute, second };
}

/**
 * Returns current calendar month string in IST (e.g. "2026-11")
 * Used for calendar month quota resets in IST
 */
function getISTCurrentMonthString(date = new Date()) {
  const { year, month } = getISTDateTime(date);
  return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * Calculates start of next calendar month in IST (resetsAt timestamp)
 */
function getISTNextMonthResetDate(date = new Date()) {
  const { year, month } = getISTDateTime(date);
  let nextYear = year;
  let nextMonth = month + 1;
  if (nextMonth > 12) {
    nextMonth = 1;
    nextYear += 1;
  }
  const dateStr = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01T00:00:00+05:30`;
  return new Date(dateStr);
}

/**
 * Validates whether a given timestamp is within the 5:00 AM - 11:45 AM IST payment window
 * @param {Date|number|string} date
 */
function checkPaymentWindow(date = new Date()) {
  const { hour, minute, second } = getISTDateTime(date);
  const totalSeconds = hour * 3600 + minute * 60 + second;

  const isAllowed = totalSeconds >= WINDOW_START_SECONDS && totalSeconds <= WINDOW_END_SECONDS;
  const timeFormatted = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')} IST`;

  return {
    isAllowed,
    currentISTTime: timeFormatted,
    permittedWindow: '05:00 AM to 11:45 AM IST',
    message: isAllowed
      ? 'Payment request is within the permitted payment window.'
      : `Payments are permitted only between 5:00 AM and 11:45 AM IST. Current time in Asia/Kolkata is ${timeFormatted}. Please retry during the permitted window.`
  };
}

/**
 * Validates whether a given timestamp is within the 10:00 AM - 1:00 PM IST mobile login window
 * @param {Date|number|string} date
 */
function checkMobileLoginWindow(date = new Date()) {
  const { hour, minute, second } = getISTDateTime(date);
  const totalSeconds = hour * 3600 + minute * 60 + second;

  const isAllowed = totalSeconds >= MOBILE_LOGIN_START_SECONDS && totalSeconds <= MOBILE_LOGIN_END_SECONDS;
  const timeFormatted = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')} IST`;

  return {
    isAllowed,
    timezone: TIMEZONE,
    currentISTTime: timeFormatted,
    permittedWindow: '10:00 AM to 01:00 PM IST',
    message: isAllowed
      ? 'Mobile login request is within the permitted IST window.'
      : `Mobile device logins are permitted only between 10:00 AM and 1:00 PM IST (Asia/Kolkata). Current server IST time is ${timeFormatted}.`
  };
}

/**
 * Resolves authoritative server time for window checks.
 * Test header injection is strictly disabled outside NODE_ENV === 'test' so frontend clocks
 * or spoofed headers can never bypass production/development time restrictions.
 */
function resolveRequestCheckDate(req) {
  if (process.env.NODE_ENV === 'test' && req?.headers) {
    const testHeader = req.headers['x-test-timestamp'] || req.headers['x-test-ist-time'];
    if (testHeader) {
      const parsed = new Date(testHeader);
      if (!isNaN(parsed.getTime())) {
        return parsed;
      }
    }
  }
  return new Date();
}

module.exports = {
  TIMEZONE,
  WINDOW_START_SECONDS,
  WINDOW_END_SECONDS,
  MOBILE_LOGIN_START_SECONDS,
  MOBILE_LOGIN_END_SECONDS,
  getISTDateTime,
  getISTCurrentMonthString,
  getISTNextMonthResetDate,
  checkPaymentWindow,
  checkMobileLoginWindow,
  resolveRequestCheckDate
};
