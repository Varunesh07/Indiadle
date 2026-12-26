import { DAILY_EPOCH_IST } from './constants.js';

// IST is UTC+05:30 with no daylight saving time.
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Return the YYYY-MM-DD calendar date in Indian Standard Time for a given UTC Date/timestamp.
 */
export function getISTDateKey(date = new Date()) {
  const ms = typeof date === 'number' ? date : date.getTime();
  const istDate = new Date(ms + IST_OFFSET_MS);
  const year = istDate.getUTCFullYear();
  const month = String(istDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(istDate.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Convert an IST calendar date string (YYYY-MM-DD) to day index since epoch.
 */
export function dateKeyToDayIndex(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

/**
 * 1-based daily puzzle number aligned to midnight IST.
 */
export function getDailyPuzzleNumber(dateKey = getISTDateKey()) {
  const epochIdx = dateKeyToDayIndex(DAILY_EPOCH_IST);
  const currentIdx = dateKeyToDayIndex(dateKey);
  return Math.max(1, currentIdx - epochIdx + 1);
}

export function formatPuzzleNumber(num) {
  return `#${String(num).padStart(3, '0')}`;
}

/**
 * Milliseconds remaining until next midnight IST from a given UTC Date/timestamp.
 */
export function getMsUntilNextISTMidnight(date = new Date()) {
  const ms = typeof date === 'number' ? date : date.getTime();
  const istMs = ms + IST_OFFSET_MS;
  const elapsedToday = ((istMs % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY;
  return MS_PER_DAY - elapsedToday;
}

export function formatCountdown(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(
    seconds
  ).padStart(2, '0')}`;
}

/**
 * Check if dateKeyB is the exact calendar day immediately after dateKeyA.
 */
export function isConsecutiveDay(dateKeyA, dateKeyB) {
  if (!dateKeyA || !dateKeyB) return false;
  return dateKeyToDayIndex(dateKeyB) - dateKeyToDayIndex(dateKeyA) === 1;
}
