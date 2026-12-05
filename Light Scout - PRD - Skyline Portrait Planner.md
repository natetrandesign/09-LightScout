# Light Scout - PRD - Skyline Portrait Planner

> Build handoff for the first skyline-led portrait planner. The product rule comes from [[Light Scout - Brief - Backlight Window]], the visual system from [[Light Scout - Guide - Brand]], and the competitive findings from [[Light Scout - Research - Competitors and Features]].
> Up: [[00 - Personal Apps - Index]]

---

## Objective

Help a Bay Area portrait photographer commit to a time at a place they already know and arrive knowing which way to position the subject for backlight. The photographer chooses one spot, a date, and morning or evening. Light Scout returns the estimated usable window and lets them see what happens if they move the shoot earlier or later.

Nathan chose **known spot first** and **skyline-first UI**. The first screen centers on a full-width terrain profile and a draggable clock, with the recommendation attached directly below them. Use the existing browser app as the base.

**Usability target.** On their own phone, a portrait photographer who hasn’t used Light Scout can find the recommended range and correctly say which way the subject faces within 30 seconds of opening a saved spot. This target still needs testing.

---

## First screen and interaction

| Position | Design and behavior |
|---|---|
| Top | Ridge mark and Light Scout wordmark. A compact spot picker defaults to Alviso Marina on first use. Show the selected local date and a Morning / Evening control. Start on Evening. A tap opens the existing spot search, including named saved places, California addresses, and coordinates. |
| Main chart | Full-width terrain section in the current sun direction. Draw the amber disk against the ridge with a simple foreground silhouette, a compact true bearing, and a label for disk visibility. Keep the current terrain view’s meaning legible as the bearing changes. |
| Clock and scrubber | Show the selected time in large type. Draw the usable portions of the chosen hour on the track and mark the recommended cutoff. Drag anywhere in the chosen hour. A selected time updates the disk, terrain slice, disk label, and orientation readout together. |
| Attached recommendation | Put the recommended range and portrait direction in the same card as the chart, just below the scrubber. The recommended range stays fixed while scrubbing. Label any moving directions “At this time” so a photographer can distinguish the directions for the selected minute from the recommendation. |
| Conditions | Show weather context and terrain limitations under the recommendation. Give useful, plain-language feedback for loading, no usable backlight, and unavailable terrain or weather. |

On data load, land on the first usable minute in the recommended window. If the whole selected hour is blocked, keep that hour selected, open its midpoint, and offer the other session only if it has a usable window. Recalculate when the spot, date, or session changes. Scrubbing uses already loaded data.

### Visual direction

Use warm paper `#F3EBE0`, chart card `#EFE6D8`, field `#E7DCCB`, rules `#D9CBB8`, ink `#2A2118`, muted text `#5C4E43`, and light text on ink `#F6F0E6`. Reserve amber `#C56A12` for the disk and its path. Use Calistoga Regular for headline times, Source Serif 4 for controls and sentences, and JetBrains Mono for bearings and numeric chart labels. Keep body text at 16 px and interactive targets at least 44 × 44 px. Use the original ridge mark and app icons from the prototype. The opening screen uses one column and one dominant chart. Keep the flat sky view in an optional details section if useful for orientation.

Explore three quick arrangements of the approved chart-first flow using the same Alviso reading. Try the clock above the terrain, within the chart margin, and just above the scrubber. Pick the one where the time and cutoff are easiest to find on a phone. Tune ridge height, disk size, and cutoff-marker weight together so the partial disk stays readable. If the chart magnifies the sun or terrain vertically, label the illustration accordingly and keep the numerical result independent of rendered pixels. Support keyboard input, visible focus, and a text equivalent for each chart state.

For references, start with the prototype’s warm-paper styling and Nathan’s ridge mark. Use TPE for readable terrain profiles, Heliora for the direct-light cutoff, and Sunreach for how a mobile skyline and selected time relate. These are references for specific interactions. Nathan’s own product marks, spot notes, and future field photos supply the content and visual identity. [TPE sightline](https://photoephemeris.com/en/news/sightline-analysis-comes-to-tpe-web/) · [Heliora planner](https://heliora.app/) · [Sunreach screens](https://sunreach.app/press/)

---

## Product rules

1. **Local time.** For Bay Area spots, date entry, calculations, and display use Pacific Time with daylight saving. Morning is the first hour after sunrise. Evening is the last hour before sunset. Show the time zone with the result. Treat a custom coordinate outside supported coverage as unsupported unless the app can resolve the location’s time zone and run a valid calculation.
2. **Terrain estimate.** Use solar bearing and apparent altitude for the chosen pin, date, and minute. Use the highest terrain angle along that bearing, measured from the existing 1.6 m observer height. Minute-by-minute, compare the apparent upper and lower edges of the sun with that angle. Upper edge at or below the skyline means **Behind terrain**. Upper edge above and lower edge at or below means **Partly visible**. Lower edge above means **Fully visible**. The current prototype tests the center for its clear state. Update it to test the lower edge.
3. **Portrait recommendation.** Count both visible states and show every continuous usable run on the track. Recommend the longest run, breaking a tie in favor of the earlier run. Use its first sampled visible minute and last sampled visible minute as the displayed bounds. A single usable minute is a moment, with the UI saying so explicitly. At the recommended starting minute, obtain camera direction from the sun’s true bearing and subject direction from that bearing plus 180°, wrapped through north. Say “Face the subject southwest. Shoot northeast.” when those are the calculated directions. The recommendation is an estimate of terrain-limited backlight.
4. **Weather and local obstacles.** Keep the terrain window visible with an independent cloud forecast. Hourly cloud cover indicates the amount of cloud in the sky. It cannot locate a gap in front of the sun. Use wording such as “High cloud cover forecast” and “Cloud forecast unavailable.” Flag nearby buildings and tree canopy as outside the model beside the result, especially at Santana Row.
5. **Data and recovery.** Load terrain and weather independently. Cache terrain by coordinates and requested bearing coverage so scrubbing requires zero requests. If terrain fails, show astronomical times separately and offer a retry. Never carry a recommendation from one place or date onto another. Existing saved locations and named pins carry forward, with the current installable web-app shell and icon assets.

---

## Build inputs and handoff

Use the supplied Light Scout source archive if available. The existing app uses plain HTML, CSS, and browser JavaScript. `src/app.js` owns the picker, date, display and forecast. `src/sun.js` computes sun position. `src/horizon.js` samples elevations and estimates what blocks the sun. `src/spots.js` holds the saved pins. The build uses the existing elevation, forecast, and place lookup integrations. Serve from localhost or a supported static preview so modules and assets load. If only this document is available, start with the three actual pins below. Show a real unavailable state whenever live data can’t be loaded. Don’t substitute hardcoded times for live results.

| Place | Exact prototype pin | Role |
|---|---|---|
| Alviso Marina | 37.430019, -121.979498 | Open western horizon. Existing December 4, 2026 evening estimate ends around 4:46 PM Pacific. |
| Guadalupe Oak Grove | 37.236260, -121.880383 | Nearby rise and possible canopy. Existing December 4, 2026 evening estimate ends around 4:22 PM Pacific. |
| Santana Row | 37.320980, -121.948600 | Buildings can invalidate a terrain-only estimate. |

The two times are recorded prototype outputs for visual fixtures and comparison. They have yet to be field verified and may shift with changes to sampling.

---

## Acceptance and field validation

| Verify | Pass condition |
|---|---|
| Complete the mobile flow | Starting at 390 px wide, choose a saved spot, change the date, switch between Morning and Evening, and scrub with no horizontal scroll. The recommendation belongs to the selected spot, date, and session. |
| Scrub through a cutoff | The clock, disk, terrain profile, state and displayed direction describe the same minute. The recommended range stays in place. Dragging makes no network calls. The range is usable via keyboard and has a descriptive label. |
| Test the calculation | Cover full visibility, partial visibility, disappearance, equality at both edges, wraparound at north, separated usable intervals, ties, and an hour with no usable minutes. Test the UTC offset change across daylight saving. |
| Recover from missing data | Simulate failed terrain, missing forecast, and a slower stale response. Check that the visible result never uses a previous selection’s terrain and that a forecast failure leaves a valid terrain result available. |
| Check against the field | At both Alviso and Guadalupe, record the exact pin, facing, and time-stamped sequence around the predicted cutoff. Compare the observed last visible part of the disk with the estimate and log the difference. Check Santana Row with the same protocol to document the missing building geometry. Use a terrain planner as a secondary check with the same pin, local date and sun-edge convention. |
| Check with another photographer | Ask where they’d put the client and when they’d shoot. Record accuracy and time against the 30-second target. |

Portrait practice determines what instructions make sense on location. Solar geometry determines where the disk should be. Terrain analysis estimates what blocks it. A skeptical QA pass should try cases that make a precise-looking answer wrong, especially nearby trees, urban walls, missing data, and an incorrectly placed pin.

## Scope and open assumptions

V1 covers one known location at a time. Leave out cross-location ranking, discovery feeds, bookings, accounts, paid plans, community pins, tides, automatic building and canopy models, AR, and 3D. Confirm that the preview can reach the existing public data services. The attached source archive carries the current saved pins and brand assets. On-site ground truth and Nathan-selected external visual references are still open. Deliver a working preview and report what was actually verified.

---

*Last updated: 2026-12-04*
