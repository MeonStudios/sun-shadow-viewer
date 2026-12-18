// Sun position (NOAA algorithm, accurate to well under a degree) and time-zone helpers.
const RAD = Math.PI / 180;

/** Sun position for a UTC timestamp (ms) at lat/lon in degrees.
 *  Returns { altitude, azimuth } in degrees; azimuth measured clockwise from north. */
export function sunPosition(utcMs, lat, lon) {
  const jd = utcMs / 86400000 + 2440587.5;
  const T = (jd - 2451545) / 36525;
  const L0 = mod(280.46646 + T * (36000.76983 + T * 0.0003032), 360);
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const C =
    Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T) +
    Math.sin(3 * M * RAD) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * RAD);
  const decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD));
  const ra = Math.atan2(Math.cos(eps * RAD) * Math.sin(lambda * RAD), Math.cos(lambda * RAD));
  const gmst = 280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * T * T - (T * T * T) / 38710000;
  const H = (gmst + lon) * RAD - ra;
  const phi = lat * RAD;
  const alt = Math.asin(Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi));
  let altitude = alt / RAD;
  // Atmospheric refraction (simple Bennett formula) so sunrise/sunset match published times.
  if (altitude > -1) altitude += 1.02 / Math.tan((altitude + 10.3 / (altitude + 5.11)) * RAD) / 60;
  return { altitude, azimuth: mod(az / RAD + 180, 360) };
}

function mod(a, n) { return ((a % n) + n) % n; }

/** Offset (ms) of a time zone from UTC at a given instant, e.g. +3600000 for CET. */
const formatters = new Map();
export function tzOffset(utcMs, timeZone) {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]));
  const wall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return wall - Math.floor(utcMs / 1000) * 1000;
}

/** Convert a wall-clock time in a time zone to a UTC timestamp (ms). */
export function zonedToUtc(y, mo, d, h, mi, timeZone) {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let utc = guess - tzOffset(guess, timeZone);
  utc = guess - tzOffset(utc, timeZone);
  return utc;
}

/** Minutes after local midnight of sunrise and sunset (sun centre at the horizon, refraction included). */
const timesCache = new Map();
export function sunTimes(y, mo, d, lat, lon, timeZone) {
  const key = [y, mo, d, lat, lon, timeZone].join('|');
  if (!timesCache.has(key)) timesCache.set(key, computeSunTimes(y, mo, d, lat, lon, timeZone));
  return timesCache.get(key);
}

function computeSunTimes(y, mo, d, lat, lon, timeZone) {
  const midnight = zonedToUtc(y, mo, d, 0, 0, timeZone);
  let rise = null, set = null, prev = null;
  for (let m = 0; m <= 1440; m += 2) {
    const alt = sunPosition(midnight + m * 60000, lat, lon).altitude + 0.27;
    if (prev !== null) {
      if (prev < 0 && alt >= 0 && rise === null) rise = m - 2 + (2 * -prev) / (alt - prev);
      if (prev >= 0 && alt < 0) set = m - 2 + (2 * prev) / (prev - alt);
    }
    prev = alt;
  }
  return { rise, set };
}
