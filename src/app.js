import { bearingsBetween, classify, loadProfile, sliceAt } from "./horizon.js";
import { SPOTS } from "./spots.js";
import { compassName, getPosition, getTimes, SUN_RADIUS_DEG } from "./sun.js";

const TZ = "America/Los_Angeles";
const CLOUD_SOLID = 80;
const HOUR_MS = 60 * 60 * 1000;

const verdictEl = document.querySelector("#verdict");
const detailEl = document.querySelector("#detail");
const cloudEl = document.querySelector("#cloud");
const placeEl = document.querySelector("#place");
const noteEl = document.querySelector("#note");
const clockEl = document.querySelector("#clock");
const readoutEl = document.querySelector("#readout");
const statusEl = document.querySelector("#status");
const skyEl = document.querySelector("#sky");
const skylineEl = document.querySelector("#skyline");
const scrubEl = document.querySelector("#scrub");
const marksEl = document.querySelector("#marks");
const jumpsEl = document.querySelector("#jumps");
const placeQueryEl = document.querySelector("#place-query");
const placeResultsEl = document.querySelector("#place-results");
const dateEl = document.querySelector("#date");
const retryEl = document.querySelector("#retry");

const profileCache = new Map();

const state = {
  spotId: "alviso",
  custom: null,
  profile: null,
  clouds: [],
  day: null,
  minute: 0,
  loading: false,
  error: "",
  request: 0,
};

function laParts(date) {
  const bag = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return {
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
    hour: Number(bag.hour),
    minute: Number(bag.minute),
  };
}

function dateFromLa(year, month, day, hour, minute) {
  let utc = Date.UTC(year, month - 1, day, hour, minute);
  for (let i = 0; i < 4; i += 1) {
    const parts = laParts(new Date(utc));
    const got = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
    const want = Date.UTC(year, month - 1, day, hour, minute);
    if (got === want) break;
    utc += want - got;
  }
  return new Date(utc);
}

function formatTime(date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function selectedDay() {
  const [year, month, day] = dateEl.value.split("-").map(Number);
  return { year, month, day };
}

function atMinute(minute) {
  const day = state.day;
  return dateFromLa(day.year, day.month, day.day, Math.floor(minute / 60), minute % 60);
}

function spot() {
  if (state.custom) return state.custom;
  return SPOTS.find((item) => item.id === state.spotId) ?? SPOTS[0];
}

function sameLaDay(date, day) {
  const parts = laParts(date);
  return parts.year === day.year && parts.month === day.month && parts.day === day.day;
}

async function loadClouds(lat, lon, day) {
  const stamp = `${day.year}-${String(day.month).padStart(2, "0")}-${String(day.day).padStart(2, "0")}`;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&hourly=cloud_cover&timezone=${encodeURIComponent(TZ)}&start_date=${stamp}&end_date=${stamp}`;
  const response = await fetch(url);
  if (!response.ok) return [];
  const data = await response.json();
  return data.hourly?.cloud_cover ?? [];
}

function scanWindow(start, end) {
  const place = spot();
  const steps = [];
  for (let time = start.getTime(); time <= end.getTime(); time += 60000) {
    const date = new Date(time);
    const sun = getPosition(date, place.lat, place.lon);
    const slice = sliceAt(state.profile, sun.compass);
    const kind = classify(sun.top, sun.apparent, slice.horizon);
    steps.push({ date, sun, kind, horizon: slice.horizon });
  }
  const runs = [];
  let run = null;
  steps.forEach((step) => {
    const ok = step.kind !== "gone";
    if (ok) {
      if (!run) run = { start: step, end: step };
      else run.end = step;
    } else if (run) {
      runs.push(run);
      run = null;
    }
  });
  if (run) runs.push(run);
  runs.sort((a, b) => b.end.date - b.start.date - (a.end.date - a.start.date));
  const longest = runs[0] ?? null;
  const gone = steps.filter((step) => step.kind === "gone");
  const onlyTheSunsetEdge =
    gone.length > 0 &&
    gone.length <= 2 &&
    gone.every((step) => end.getTime() - step.date.getTime() <= 2 * 60000);
  return {
    start,
    end,
    steps,
    longest,
    fullyClear: steps.length > 0 && (gone.length === 0 || onlyTheSunsetEdge),
    any: steps.some((step) => step.kind !== "gone"),
  };
}

function cloudFor(start, end) {
  if (!state.clouds.length) return null;
  const hours = new Set();
  for (let time = start.getTime(); time <= end.getTime(); time += 60000) {
    hours.add(laParts(new Date(time)).hour);
  }
  const values = [...hours].map((hour) => state.clouds[hour]).filter((value) => Number.isFinite(value));
  if (!values.length) return null;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.round(mean);
}

function preferredWindow(morning, evening) {
  const now = new Date();
  const today = sameLaDay(now, state.day);
  if (today && now.getTime() <= morning.end.getTime() && morning.any) return morning;
  if (evening.any) return evening;
  if (morning.any) return morning;
  return evening;
}

function runSentence(window, face) {
  const run = window.longest;
  const startsWithHour = run.start.date.getTime() - window.start.getTime() < 60000;
  const endsWithHour = window.end.getTime() - run.end.date.getTime() < 60000;
  if (startsWithHour && !endsWithHour) {
    return `Face them ${face}. The land takes the sun after ${formatTime(run.end.date)}.`;
  }
  if (!startsWithHour && endsWithHour) {
    return `Face them ${face}. The sun clears the land at ${formatTime(run.start.date)}.`;
  }
  return `Face them ${face}. Clear from ${formatTime(run.start.date)} to ${formatTime(run.end.date)}.`;
}

function windowPhrase(window, label) {
  if (!window.any) return `${label} is blocked the whole hour.`;
  if (window.fullyClear) return `${label} stays clear the whole hour.`;
  return `${label} is clear from ${formatTime(window.longest.start.date)} to ${formatTime(window.longest.end.date)}.`;
}

function paintVerdict() {
  const place = spot();
  placeEl.textContent = place.name;
  noteEl.textContent = place.note;

  if (state.loading) {
    verdictEl.textContent = "Reading the land.";
    detailEl.textContent = `Checking the skyline out from ${place.name}.`;
    cloudEl.hidden = true;
    return;
  }
  if (state.error) {
    verdictEl.textContent = "Sun times are in. The land data didn't load.";
    detailEl.textContent = state.error;
    cloudEl.hidden = true;
    return;
  }

  const { morning, evening } = state.report;
  const chosen = preferredWindow(morning, evening);
  const other = chosen === morning ? evening : morning;
  const otherLabel = chosen === morning ? "Evening" : "Morning";
  const sample = chosen.longest?.start.sun ?? chosen.steps[Math.floor(chosen.steps.length / 2)].sun;
  const face = compassName((sample.compass + 180) % 360);
  const shoot = compassName(sample.compass);

  if (!morning.any && !evening.any) {
    verdictEl.textContent = "The land takes the sun for both hours.";
    detailEl.textContent = `From ${place.name}, the disk never clears the skyline in the hour after sunrise or the hour before sunset.`;
  } else if (!chosen.any) {
    verdictEl.textContent = `${otherLabel} is the hour that still works.`;
    detailEl.textContent = `Face them ${compassName((other.longest.start.sun.compass + 180) % 360)}. ${windowPhrase(other, otherLabel)}`;
  } else if (chosen.fullyClear) {
    verdictEl.textContent = `Face them ${face}. Shoot ${shoot} for the whole hour.`;
    detailEl.textContent = windowPhrase(other, otherLabel);
  } else {
    verdictEl.textContent = runSentence(chosen, face);
    detailEl.textContent = `Shoot ${shoot}. ${windowPhrase(other, otherLabel)}`;
  }

  const cloud = cloudFor(chosen.start, chosen.end);
  if (cloud != null && cloud >= CLOUD_SOLID) {
    cloudEl.hidden = false;
    cloudEl.textContent = `Cloud cover averages ${cloud}% in that hour. The land result above still stands, and a deck that thick can hide the disk anyway.`;
  } else if (cloud != null) {
    cloudEl.hidden = false;
    cloudEl.textContent = `Cloud cover averages ${cloud}% in that hour. Thin cloud still counts as a sun.`;
  } else {
    cloudEl.hidden = true;
  }
}

function statusCopy(kind) {
  if (kind === "gone") return "The land has the whole disk.";
  if (kind === "partial") return "Part of the disk is still up.";
  return "The disk is clear of the land.";
}

function skyPoint(azimuth, elevation, cx, cy, radius) {
  const alt = Math.max(-8, Math.min(90, elevation));
  const reach = ((90 - alt) / 90) * radius;
  const rad = (azimuth * Math.PI) / 180;
  return {
    x: cx + reach * Math.sin(rad),
    y: cy - reach * Math.cos(rad),
  };
}

function paintSky() {
  const place = spot();
  const when = atMinute(state.minute);
  const sun = getPosition(when, place.lat, place.lon);
  skyEl.replaceChildren();
  const svgNS = "http://www.w3.org/2000/svg";
  const el = (name, attrs) => {
    const node = document.createElementNS(svgNS, name);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
    return node;
  };
  const size = 400;
  const cx = 200;
  const cy = 200;
  const radius = 150;
  skyEl.setAttribute("viewBox", `0 0 ${size} ${size}`);
  skyEl.setAttribute(
    "aria-label",
    `Flat sky. Sun ${sun.apparent.toFixed(1)} degrees, ${Math.round(sun.compass)} degrees ${compassName(sun.compass)}. Center is overhead.`,
  );
  skyEl.append(el("circle", { cx, cy, r: radius, class: "sky-disk" }));
  [30, 60].forEach((alt) => {
    skyEl.append(el("circle", { cx, cy, r: ((90 - alt) / 90) * radius, class: "sky-ring" }));
  });
  skyEl.append(el("line", { x1: cx, x2: cx, y1: cy - radius, y2: cy + radius, class: "sky-ring" }));
  skyEl.append(el("line", { x1: cx - radius, x2: cx + radius, y1: cy, y2: cy, class: "sky-ring" }));
  [
    ["N", 0],
    ["E", 90],
    ["S", 180],
    ["W", 270],
  ].forEach(([label, bearing]) => {
    const point = skyPoint(bearing, -6, cx, cy, radius);
    const text = el("text", {
      x: point.x,
      y: point.y,
      class: "sky-label",
      "text-anchor": "middle",
      "dominant-baseline": "middle",
      "font-size": "14",
    });
    text.textContent = label;
    skyEl.append(text);
  });

  if (state.report) {
    [state.report.morning, state.report.evening].forEach((window) => {
      const points = [];
      window.steps.forEach((step, index) => {
        if (index % 4 !== 0 && index !== window.steps.length - 1) return;
        points.push(skyPoint(step.sun.compass, step.sun.apparent, cx, cy, radius));
      });
      if (points.length > 1) {
        skyEl.append(
          el("polyline", {
            points: points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" "),
            class: "sky-path",
          }),
        );
      }
    });
  }

  const here = skyPoint(sun.compass, sun.apparent, cx, cy, radius);
  const disk = el("circle", { cx: here.x, cy: here.y, r: sun.apparent < 0 ? 7 : 9, class: sun.apparent < 0 ? "sky-sun below" : "sky-sun" });
  skyEl.append(disk);
}

function paintSkyline() {
  const place = spot();
  const when = atMinute(state.minute);
  const sun = getPosition(when, place.lat, place.lon);
  clockEl.textContent = formatTime(when);
  const up = sun.apparent >= 0 ? `${sun.apparent.toFixed(1)}° up` : `${Math.abs(sun.apparent).toFixed(1)}° down`;
  readoutEl.textContent = `${up}, ${Math.round(sun.compass)}° ${compassName(sun.compass)}`;

  skylineEl.replaceChildren();
  if (!state.profile || state.error) {
    statusEl.textContent = state.loading ? "Waiting on the land." : "No skyline.";
    return;
  }

  const slice = sliceAt(state.profile, sun.compass);
  const kind = classify(sun.top, sun.apparent, slice.horizon);
  statusEl.textContent = slice.outside
    ? "Skyline is loaded for the sunrise hour and the sunset hour."
    : statusCopy(kind);
  statusEl.dataset.kind = slice.outside ? "outside" : kind;

  const width = 1000;
  const height = 460;
  const pad = { l: 64, r: 28, t: 28, b: 46 };
  const angles = slice.samples.map((sample) => sample.angle);
  const yMax = Math.max(6, sun.top + 1.5, slice.horizon + 1.2, ...angles);
  const yMin = Math.min(-1.5, sun.apparent - 1.5, ...angles);
  const xFor = (distance) => {
    const log0 = Math.log(50);
    const log1 = Math.log(30000);
    const t = (Math.log(Math.max(distance, 50)) - log0) / (log1 - log0);
    return pad.l + t * (width - pad.l - pad.r);
  };
  const yFor = (angle) => {
    const t = (angle - yMin) / (yMax - yMin || 1);
    return pad.t + (1 - t) * (height - pad.t - pad.b);
  };

  const svgNS = "http://www.w3.org/2000/svg";
  const el = (name, attrs) => {
    const node = document.createElementNS(svgNS, name);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
    return node;
  };

  skylineEl.setAttribute("viewBox", `0 0 ${width} ${height}`);
  skylineEl.setAttribute(
    "aria-label",
    `${statusCopy(kind)} Sun at ${sun.apparent.toFixed(1)} degrees, skyline at ${slice.horizon.toFixed(1)} degrees.`,
  );

  for (let angle = Math.ceil(yMin); angle <= yMax; angle += 1) {
    const y = yFor(angle);
    skylineEl.append(
      el("line", { x1: pad.l, x2: width - pad.r, y1: y, y2: y, class: angle === 0 ? "axis" : "grid" }),
    );
    if (angle % 2 === 0) {
      const label = el("text", { x: pad.l - 10, y: y + 4, class: "tick", "text-anchor": "end" });
      label.textContent = `${angle}°`;
      skylineEl.append(label);
    }
  }

  const sunY = yFor(sun.apparent);
  skylineEl.append(
    el("line", {
      x1: pad.l,
      x2: width - pad.r,
      y1: sunY,
      y2: sunY,
      class: "sun-line",
    }),
  );

  const blocker = slice.blocker;
  const sunX = kind === "clear" ? xFor(14000) : xFor(blocker.distance);
  const sunR = Math.abs(yFor(sun.apparent) - yFor(sun.apparent + SUN_RADIUS_DEG));
  skylineEl.append(el("circle", { cx: sunX, cy: sunY, r: Math.max(sunR, 6), class: "sun" }));

  const land = [`M ${xFor(40)} ${height - pad.b}`];
  slice.samples.forEach((sample) => {
    land.push(`L ${xFor(sample.distance)} ${yFor(sample.angle)}`);
  });
  land.push(`L ${width - pad.r} ${height - pad.b} Z`);
  skylineEl.append(el("path", { d: land.join(" "), class: "land" }));

  const peak = el("text", {
    x: xFor(blocker.distance),
    y: yFor(blocker.angle) - 10,
    class: "peak",
    "text-anchor": "middle",
  });
  const km = blocker.distance >= 1000 ? `${(blocker.distance / 1000).toFixed(1)} km` : `${blocker.distance} m`;
  peak.textContent = `${Math.round(blocker.elevation)} m, ${km}`;
  skylineEl.append(peak);

  const caption = el("text", { x: pad.l, y: height - 16, class: "tick" });
  caption.textContent = "Distance from where you stand";
  skylineEl.append(caption);
}

function paintMarks() {
  marksEl.replaceChildren();
  if (!state.report) return;
  [state.report.morning, state.report.evening].forEach((window) => {
    if (!window.any) return;
    const run = window.longest;
    const start = laParts(run.start.date);
    const end = laParts(run.end.date);
    const a = start.hour * 60 + start.minute;
    const b = end.hour * 60 + end.minute;
    const mark = document.createElement("span");
    mark.className = "mark";
    mark.style.left = `${(a / 1440) * 100}%`;
    mark.style.width = `${(Math.max(b - a, 1) / 1440) * 100}%`;
    marksEl.append(mark);
  });
}

function paintJumps() {
  jumpsEl.replaceChildren();
  if (!state.report) return;
  [
    ["Morning hour", state.report.morning],
    ["Evening hour", state.report.evening],
  ].forEach(([label, window]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "jump";
    const when = window.longest?.start.date ?? window.start;
    const parts = laParts(when);
    const active = state.minute >= laParts(window.start).hour * 60 + laParts(window.start).minute
      && state.minute <= laParts(window.end).hour * 60 + laParts(window.end).minute;
    button.setAttribute("aria-pressed", active ? "true" : "false");
    const range = window.any
      ? `${formatTime(window.longest.start.date)} to ${formatTime(window.longest.end.date)}`
      : "blocked";
    button.textContent = `${label}, ${range}`;
    button.addEventListener("click", () => {
      state.minute = parts.hour * 60 + parts.minute;
      scrubEl.value = String(state.minute);
      paintLive();
    });
    jumpsEl.append(button);
  });
}

function paintLive() {
  paintSky();
  paintSkyline();
  paintMarks();
  paintJumps();
  scrubEl.setAttribute("aria-valuetext", formatTime(atMinute(state.minute)));
}

function parseCoords(text) {
  const match = text.trim().match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lon = Number(match[2]);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}

function filteredSpots() {
  const query = placeQueryEl.value.trim().toLowerCase();
  if (!query || parseCoords(query)) return [];
  return SPOTS.filter((item) => `${item.name} ${item.area} ${item.note}`.toLowerCase().includes(query)).slice(0, 8);
}

function paintResults() {
  const items = filteredSpots();
  placeResultsEl.replaceChildren();
  placeResultsEl.hidden = items.length === 0;
  items.forEach((item) => {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("role", "option");
    button.innerHTML = "";
    const name = document.createElement("span");
    name.textContent = item.name;
    const meta = document.createElement("small");
    meta.textContent = `${item.area}. ${item.note}`;
    button.append(name, meta);
    button.addEventListener("click", () => chooseSpot(item));
    li.append(button);
    placeResultsEl.append(li);
  });
}

function chooseSpot(item) {
  state.custom = null;
  state.spotId = item.id;
  placeQueryEl.value = item.name;
  placeResultsEl.hidden = true;
  load();
}

async function chooseQuery() {
  const text = placeQueryEl.value.trim();
  const coords = parseCoords(text);
  if (coords) {
    state.custom = {
      id: `pin-${coords.lat.toFixed(4)}-${coords.lon.toFixed(4)}`,
      name: `${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}`,
      area: "Pin",
      note: "Custom coordinate.",
      lat: coords.lat,
      lon: coords.lon,
    };
    placeResultsEl.hidden = true;
    load();
    return;
  }
  const hits = filteredSpots();
  if (hits.length) {
    chooseSpot(hits[0]);
    return;
  }
  if (!text) return;
  placeResultsEl.hidden = true;
  verdictEl.textContent = "Looking up that place.";
  try {
    const response = await fetch(
      `https://photon.komoot.io/api/?limit=5&bbox=-124.6,32.5,-114.1,42.1&q=${encodeURIComponent(text)}`,
    );
    if (!response.ok) throw new Error("The place search didn't answer.");
    const data = await response.json();
    const feature = (data.features || []).find((item) => item.properties?.state === "California");
    if (!feature) throw new Error("No California place matched that.");
    const [lon, lat] = feature.geometry.coordinates;
    const props = feature.properties || {};
    const name = props.name || text;
    state.custom = {
      id: `pin-${lat.toFixed(4)}-${lon.toFixed(4)}`,
      name,
      area: props.city || props.state || "Pin",
      note: "Looked up from the address.",
      lat,
      lon,
    };
    placeQueryEl.value = name;
    load();
  } catch (error) {
    state.loading = false;
    state.error = error.message || "The place search didn't answer.";
    retryEl.hidden = false;
    paintVerdict();
  }
}

async function load() {
  const id = ++state.request;
  const place = spot();
  const day = selectedDay();
  state.day = day;
  state.loading = true;
  state.error = "";
  state.profile = null;
  state.report = null;
  retryEl.hidden = true;
  paintVerdict();
  paintLive();

  try {
    const noon = dateFromLa(day.year, day.month, day.day, 12, 0);
    const times = getTimes(noon, place.lat, place.lon);
    const windows = [
      [times.sunrise, new Date(times.sunrise.getTime() + HOUR_MS)],
      [new Date(times.sunset.getTime() - HOUR_MS), times.sunset],
    ];
    const bearings = [
      ...new Set(
        windows.flatMap(([start, end]) => {
          const a = getPosition(start, place.lat, place.lon).compass;
          const b = getPosition(end, place.lat, place.lon).compass;
          return bearingsBetween(Math.min(a, b), Math.max(a, b), 2);
        }),
      ),
    ].sort((a, b) => a - b);
    const cacheKey = `${place.id}|${day.year}-${day.month}-${day.day}`;
    let profile = profileCache.get(cacheKey);
    const cloudsPromise = loadClouds(place.lat, place.lon, day);
    if (!profile) {
      profile = await loadProfile(place.lat, place.lon, bearings);
      profileCache.set(cacheKey, profile);
    }
    const clouds = await cloudsPromise;
    if (id !== state.request) return;
    state.profile = profile;
    state.clouds = clouds;
    state.report = {
      times,
      morning: scanWindow(times.sunrise, new Date(times.sunrise.getTime() + HOUR_MS)),
      evening: scanWindow(new Date(times.sunset.getTime() - HOUR_MS), times.sunset),
    };
    const chosen = preferredWindow(state.report.morning, state.report.evening);
    const jump = chosen.longest?.start.date ?? chosen.start;
    const parts = laParts(jump);
    state.minute = parts.hour * 60 + parts.minute;
    scrubEl.value = String(state.minute);
    state.loading = false;
  } catch (error) {
    if (id !== state.request) return;
    state.loading = false;
    state.error = error.message || "The land data didn't load.";
    retryEl.hidden = false;
  }
  paintVerdict();
  paintLive();
}

scrubEl.addEventListener("input", () => {
  state.minute = Number(scrubEl.value);
  paintSky();
  paintSkyline();
  paintJumps();
  scrubEl.setAttribute("aria-valuetext", formatTime(atMinute(state.minute)));
});

placeQueryEl.addEventListener("input", paintResults);
placeQueryEl.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    chooseQuery();
  }
});

dateEl.addEventListener("change", load);
retryEl.addEventListener("click", load);

const today = laParts(new Date());
dateEl.value = `${today.year}-${String(today.month).padStart(2, "0")}-${String(today.day).padStart(2, "0")}`;
state.minute = today.hour * 60 + today.minute;
scrubEl.value = String(state.minute);
const opening = spot();
placeQueryEl.value = opening.name;
load();

const splash = document.querySelector("#splash");
const dismissSplash = () => {
  splash.classList.add("splash-hide");
  splash.addEventListener("transitionend", () => splash.remove(), { once: true });
};
document.fonts.ready.then(() => {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) splash.remove();
  else setTimeout(dismissSplash, 700);
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
