/**
 * VYLO Module 3: Payment Time Restriction Utility
 * Enforces payment processing window strictly between 5:00 AM and 11:45 AM IST (Asia/Kolkata).
 */

const TIMEZONE = 'Asia/Kolkata';

// Window Boundaries in Seconds from Midnight IST
// 5:00:00 AM IST = 5 * 3600 = 18,000 seconds
// 11:45:00 AM IST = 11 * 3600 + 45 * 60 = 42,300 seconds
const WINDOW_START_SECONDS = 5 * 3600;
const WINDOW_END_SECONDS = 11 * 3600 + 45 * 60;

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
  const hour = parseInt(getPart('hour'), 10);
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
  // Next month calculation
  let nextYear = year;
  let nextMonth = month + 1;
  if (nextMonth > 12) {
    nextMonth = 1;
    nextYear += 1;
  }
  // Construct UTC equivalent of 00:00:00 IST on 1st of next month
  // IST is UTC+05:30, so 00:00:00 IST is 18:30:00 UTC on previous day
  const dateStr = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01T00:00:00+05:30`;
  return new Date(dateStr);
}

/**
 * Validates whether a given timestamp is within the 5:00 AM - 11:45 AM IST window
 * @param {Date|number|string} date
 * @returns {{ isAllowed: boolean, currentISTTime: string, permittedWindow: string, message: string }}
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

module.exports = {
  TIMEZONE,
  WINDOW_START_SECONDS,
  WINDOW_END_SECONDS,
  getISTDateTime,
  getISTCurrentMonthString,
  getISTNextMonthResetDate,
  checkPaymentWindow
};
