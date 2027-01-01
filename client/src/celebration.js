// The Microsoft Store celebration on the home page lasts one month from the day
// the app was published there (Jan 1, 2027). After this moment the page shows
// nothing of it, without a new deploy; StoreCelebration.jsx and this file can
// then be deleted.
export const CELEBRATION_ENDS_AT = Date.parse('2027-02-01T23:59:59+03:00');

export const STORE_URL = 'https://apps.microsoft.com/detail/9N3PSM3BRT0C';

export function isCelebrating(now = Date.now()) {
  return now < CELEBRATION_ENDS_AT;
}

// Browsers fire a timer longer than about 24.8 days at once, so an open page
// looks at the clock again at least every 12 hours.
const MAX_WAIT = 12 * 60 * 60 * 1000;

export function nextCelebrationCheck(now = Date.now()) {
  return Math.min(MAX_WAIT, Math.max(0, CELEBRATION_ENDS_AT - now));
}
