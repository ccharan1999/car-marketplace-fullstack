/** Only allow same-site relative paths as ?next= targets (prevents open redirects). */
export function safeNext(next, fallback = '/') {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : fallback;
}
