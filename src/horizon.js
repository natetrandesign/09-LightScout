// Skyline along a compass bearing.
// Each sample's angle is how high that piece of land sits above eye level,
// after the ground drops away with the curve of the earth.
// Buildings are not in this data. A wall will not show up.

const EARTH_M = 6371000;
const EYE_M = 1.6;
const DISTANCES_M = [80, 200, 500, 1200, 2500, 5000, 10000, 18000, 30000];

export function destination(lat, lon, bearingDeg, distanceM) {
  const delta = distanceM / EARTH_M;
  const theta = (bearingDeg * Math.PI) / 180;
  const phi1 = (lat * Math.PI) / 180;
  const lambda1 = (lon * Math.PI) / 180;
  const phi2 = Math.asin(
    Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta),
  );
  const lambda2 =
    lambda1 +
    Math.atan2(
      Math.sin(theta) * Math.sin(delta) * Math.cos(phi1),
      Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2),
    );
  let lon2 = (lambda2 * 180) / Math.PI;
  lon2 = ((lon2 + 540) % 360) - 180;
  return { lat: (phi2 * 180) / Math.PI, lon: lon2 };
}

export function terrainAngleDeg(observerElevM, sampleElevM, distanceM) {
  const drop = (distanceM * distanceM) / (2 * EARTH_M);
  const dh = sampleElevM - (observerElevM + EYE_M) - drop;
  return (Math.atan2(dh, distanceM) * 180) / Math.PI;
}

async function fetchElevations(points) {
  const values = new Array(points.length);
  const chunkSize = 100;
  for (let i = 0; i < points.length; i += chunkSize) {
    const slice = points.slice(i, i + chunkSize);
    const latitude = slice.map((point) => point.lat.toFixed(5)).join(",");
    const longitude = slice.map((point) => point.lon.toFixed(5)).join(",");
    const url = `https://api.open-meteo.com/v1/elevation?latitude=${latitude}&longitude=${longitude}`;
    let response;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      response = await fetch(url);
      if (response.ok) break;
      const retryAfter = Number(response.headers.get("Retry-After"));
      const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 40) * 1000 : 350 * (attempt + 1);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    if (!response.ok) throw new Error("The elevation service didn't answer.");
    const data = await response.json();
    if (!data.elevation || data.elevation.length !== slice.length) {
      throw new Error("The elevation service returned a short reading.");
    }
    data.elevation.forEach((value, index) => {
      values[i + index] = value;
    });
  }
  return values;
}

export function bearingsBetween(minBearing, maxBearing, step = 2) {
  const start = Math.floor(minBearing / step) * step - step;
  const end = Math.ceil(maxBearing / step) * step + step;
  const bearings = [];
  for (let bearing = start; bearing <= end + 0.001; bearing += step) {
    bearings.push(Math.round(bearing * 1000) / 1000);
  }
  return bearings;
}

export async function loadProfile(lat, lon, bearings) {
  const observer = { lat, lon };
  const samples = [];
  bearings.forEach((bearing) => {
    DISTANCES_M.forEach((distance) => {
      samples.push({ bearing, distance, ...destination(lat, lon, bearing, distance) });
    });
  });

  const [observerElev, ...sampleElevs] = await fetchElevations([observer, ...samples]);
  const rows = bearings.map((bearing) => {
    const points = samples
      .map((sample, index) => ({ sample, elevation: sampleElevs[index] }))
      .filter((item) => item.sample.bearing === bearing)
      .map((item) => ({
        distance: item.sample.distance,
        elevation: item.elevation,
        angle: terrainAngleDeg(observerElev, item.elevation, item.sample.distance),
      }));
    const horizon = points.reduce((max, point) => Math.max(max, point.angle), -90);
    const blocker = points.reduce((best, point) => (point.angle > best.angle ? point : best), points[0]);
    return { bearing, samples: points, horizon, blocker };
  });

  return { observerElev, eyeM: EYE_M, rows };
}

function mixSlice(left, right, t) {
  const samples = left.samples.map((sample, sampleIndex) => {
    const other = right.samples[sampleIndex];
    return {
      distance: sample.distance,
      elevation: sample.elevation + (other.elevation - sample.elevation) * t,
      angle: sample.angle + (other.angle - sample.angle) * t,
    };
  });
  const horizon = left.horizon + (right.horizon - left.horizon) * t;
  const blocker = samples.reduce((best, point) => (point.angle > best.angle ? point : best), samples[0]);
  return { samples, horizon, blocker, outside: false };
}

export function sliceAt(profile, bearing) {
  const rows = profile.rows;
  const first = rows[0].bearing;
  const last = rows[rows.length - 1].bearing;
  if (bearing <= first) return { ...mixSlice(rows[0], rows[0], 0), outside: first - bearing > 8 };
  if (bearing >= last) {
    const end = rows[rows.length - 1];
    return { ...mixSlice(end, end, 0), outside: bearing - last > 8 };
  }

  let index = 0;
  while (index < rows.length - 1 && rows[index + 1].bearing < bearing) index += 1;
  const left = rows[index];
  const right = rows[Math.min(index + 1, rows.length - 1)];
  const span = right.bearing - left.bearing;
  if (span > 6) {
    const useLeft = bearing - left.bearing <= right.bearing - bearing;
    const row = useLeft ? left : right;
    return { ...mixSlice(row, row, 0), outside: true };
  }
  const t = span === 0 ? 0 : (bearing - left.bearing) / span;
  return mixSlice(left, right, t);
}

// gone: the whole disk is at or below the skyline.
// partial: the center is down, and some of the disk is still up.
// clear: the center is above the land.
export function classify(sunTop, sunApparent, horizonAngle) {
  if (sunTop <= horizonAngle) return "gone";
  if (sunApparent <= horizonAngle) return "partial";
  return "clear";
}
