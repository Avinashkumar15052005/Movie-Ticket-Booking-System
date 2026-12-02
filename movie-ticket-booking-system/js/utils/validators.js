/**
 * Input validation, HTML escaping, currency formatting, and IST date/time helpers.
 * Implements SRS security (3.3.6) and Indian Rupee / IST assumptions (3.6).
 */

/**
 * Escapes HTML special characters to prevent XSS in template rendering.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Validates standard email format.
 * @param {string} email
 * @returns {boolean}
 */
export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim());
}

/**
 * Normalizes an Indian mobile number (strips spaces, dashes, optional +91 / 0).
 * @param {string} mobile
 * @returns {string}
 */
export function normalizeMobile(mobile) {
  let digits = String(mobile || '').replace(/[\s\-()]/g, '');
  if (digits.startsWith('+91')) digits = digits.slice(3);
  else if (digits.startsWith('91') && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);
  return digits;
}

/**
 * Validates a 10-digit mobile number.
 * @param {string} mobile
 * @returns {boolean}
 */
export function isValidMobile(mobile) {
  return /^[6-9]\d{9}$/.test(normalizeMobile(mobile));
}

/**
 * Formats an amount in Indian Rupees (INR).
 * @param {number} amount
 * @returns {string}
 */
export function formatINR(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num);
}

/**
 * Returns YYYY-MM-DD in Asia/Kolkata (IST) for a given timestamp.
 * @param {number|Date} [dateInput]
 * @returns {string}
 */
export function toISTDateString(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const get = (type) => parts.find((p) => p.type === type)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/**
 * Returns current HH:MM (24h) in Asia/Kolkata (IST).
 * @param {number|Date} [dateInput]
 * @returns {string}
 */
export function toISTTimeString(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (type) => parts.find((p) => p.type === type)?.value || '';
  return `${get('hour')}:${get('minute')}`;
}

/**
 * Adds N days to a YYYY-MM-DD string and returns YYYY-MM-DD.
 * @param {string} dateStr
 * @param {number} days
 * @returns {string}
 */
export function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Parses a show date (YYYY-MM-DD) and time (HH:MM) as an IST (+05:30) epoch ms timestamp.
 * @param {string} dateStr
 * @param {string} timeStr
 * @returns {number}
 */
export function parseShowTimestamp(dateStr, timeStr) {
  return Date.parse(`${dateStr}T${timeStr}:00+05:30`);
}

/**
 * Formats YYYY-MM-DD into a human-friendly Indian date label.
 * @param {string} dateStr
 * @returns {string}
 */
export function formatDateDisplay(dateStr) {
  if (!dateStr) return '';
  const ts = Date.parse(`${dateStr}T00:00:00+05:30`);
  if (Number.isNaN(ts)) return dateStr;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ts));
}

/**
 * Formats 24h HH:MM into 12-hour AM/PM display.
 * @param {string} timeStr
 * @returns {string}
 */
export function formatTime12h(timeStr) {
  if (!timeStr || !timeStr.includes(':')) return timeStr || '';
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${period}`;
}

/**
 * Formats an epoch timestamp into IST readable date & time.
 * @param {number} ts
 * @returns {string}
 */
export function formatTimestampIST(ts) {
  if (!ts) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(ts));
}
