// Sun position and rise/set.
// Position and clock times follow the SunCalc formulas (Vladimir Agafonkin, BSD),
// which are the standard compact form of Meeus. Rise and set use the conventional
// -0.833 degree center altitude so the clock matches published sunrise and sunset.
// Apparent altitude adds Bennett refraction on top of the geometric altitude.

const PI = Math.PI;
const RAD = PI / 180;
const DAY_MS = 86400000;
const J1970 = 2440588;
const J2000 = 2451545;
const OBLIQUITY = RAD * 23.4397;
const SUN_RADIUS = 0.266;
const RISE_SET_ALT = -0.833 * RAD;

export const SUN_RADIUS_DEG = SUN_RADIUS;

function toJulian(date) {
  return date.valueOf() / DAY_MS - 0.5 + J1970;
}

function fromJulian(j) {
  return new Date((j + 0.5 - J1970) * DAY_MS);
}

function toDays(date) {
  return toJulian(date) - J2000;
}

function rightAscension(l, b) {
  return Math.atan2(Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY), Math.cos(l));
}

function declination(l, b) {
  return Math.asin(Math.sin(b) * Math.cos(OBLIQUITY) + Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l));
}

function azimuthFromSouth(h, phi, dec) {
  return Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
}

function altitude(h, phi, dec) {
  return Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(h));
}

function siderealTime(d, lw) {
  return RAD * (280.16 + 360.9856235 * d) - lw;
}

function solarMeanAnomaly(d) {
  return RAD * (357.5291 + 0.98560028 * d);
}

function eclipticLongitude(m) {
  const c = RAD * (1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 0.0003 * Math.sin(3 * m));
  const p = RAD * 102.9372;
  return m + c + p + PI;
}

function sunCoords(d) {
  const m = solarMeanAnomaly(d);
  const l = eclipticLongitude(m);
  return { dec: declination(l, 0), ra: rightAscension(l, 0), m, l };
}

function observerAngles(date, lat, lon) {
  const lw = RAD * -lon;
  const phi = RAD * lat;
  const d = toDays(date);
  const c = sunCoords(d);
  const h = siderealTime(d, lw) - c.ra;
  return { h, phi, dec: c.dec };
}

// Bennett 1982, degrees. Clamped so the tangent stays sane below the horizon.
export function refractionDeg(geometricAltDeg) {
  const h = Math.max(geometricAltDeg, -1);
  const arcmin = 1.02 / Math.tan((h + 10.3 / (h + 5.11)) * RAD);
  return arcmin / 60;
}

export function getPosition(date, lat, lon) {
  const { h, phi, dec } = observerAngles(date, lat, lon);
  const geometric = altitude(h, phi, dec) / RAD;
  const azimuthSouth = azimuthFromSouth(h, phi, dec) / RAD;
  const compass = (azimuthSouth + 180 + 360) % 360;
  const apparent = geometric + refractionDeg(geometric);
  return {
    geometric,
    apparent,
    top: apparent + SUN_RADIUS,
    compass,
  };
}

function julianCycle(d, lw) {
  return Math.round(d - 0.0009 - lw / (2 * PI));
}

function approxTransit(ht, lw, n) {
  return 0.0009 + (ht + lw) / (2 * PI) + n;
}

function solarTransitJ(ds, m, l) {
  return J2000 + ds + 0.0053 * Math.sin(m) - 0.0069 * Math.sin(2 * l);
}

function hourAngle(h, phi, dec) {
  return Math.acos((Math.sin(h) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec)));
}

function getSetJ(h0, lw, phi, dec, n, m, l) {
  const w = hourAngle(h0, phi, dec);
  const a = approxTransit(w, lw, n);
  return solarTransitJ(a, m, l);
}

export function getTimes(date, lat, lon) {
  const lw = RAD * -lon;
  const phi = RAD * lat;
  const d = toDays(date);
  const n = julianCycle(d, lw);
  const ds = approxTransit(0, lw, n);
  const m = solarMeanAnomaly(ds);
  const l = eclipticLongitude(m);
  const dec = declination(l, 0);
  const jNoon = solarTransitJ(ds, m, l);
  let jSet = getSetJ(RISE_SET_ALT, lw, phi, dec, n, m, l);
  if (jSet < jNoon) {
    jSet = getSetJ(RISE_SET_ALT, lw, phi, dec, n + 1, m, l);
  }
  const jRise = jNoon - (jSet - jNoon);
  return {
    sunrise: fromJulian(jRise),
    sunset: fromJulian(jSet),
    solarNoon: fromJulian(jNoon),
  };
}

export const COMPASS_LONG = [
  "north",
  "north-northeast",
  "northeast",
  "east-northeast",
  "east",
  "east-southeast",
  "southeast",
  "south-southeast",
  "south",
  "south-southwest",
  "southwest",
  "west-southwest",
  "west",
  "west-northwest",
  "northwest",
  "north-northwest",
];

export function compassName(bearing) {
  const index = Math.round(bearing / 22.5) % 16;
  return COMPASS_LONG[index];
}
