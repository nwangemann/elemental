# 22. Sound: synthesised, muted by default, loaded on first unmute

- Status: accepted
- Date: 2026-12-08

## Context

The table is silent. Waking a tile and walking are the two things a visitor does most, and both would read better with a sound: a chime that tells light elements from heavy ones by ear, and footsteps that change with the family underfoot. The app ships no audio, makes no runtime requests (data is generated and committed), and its JavaScript sits at its ceiling (ADR 3). Browsers refuse to start audio before a user gesture, and a page that makes noise unasked is unwelcome.

## Options

- **Recorded samples.** The richest sound, but every file needs a licence and a notice, adds hundreds of kilobytes, and 118 pitches would be resampled from a few recordings anyway.
- **A synthesis library (Tone.js and similar).** Convenient scheduling and instruments, at tens of kilobytes gzipped for a handful of oscillators and noise bursts.
- **WebAudio nodes directly.** Oscillators, a noise buffer, filters and gain envelopes are all the two sounds need. No dependency, no assets, about 2 KB of our own code.

## Decision

Sound is synthesised with the WebAudio API directly, from numbers the app already has.

- **What plays.** A chime when a tile wakes, and a footstep on each footfall of the walk cycle. Nothing else: no music, no interface clicks, no ambient bed.
- **Chime.** Pitch falls as atomic number rises (hydrogen highest, oganesson lowest), quantised to a pentatonic scale so any walk across the table is consonant. The scale position follows the square root of the atomic number, which gives the light, familiar elements a note each and lets the heavy ones share. The family sets the voice: which partials sound and how long they ring.
- **Footsteps.** A short burst of filtered noise, with the filter, length and any added tone set by the family of the tile underfoot; the ground beside the table has its own dull step.
- **Pure maths in `src/core`.** Pitch, voices and footfall timing are plain functions that return numbers (`core/sound.ts`), unit-tested without a browser. The engine only turns those numbers into nodes.
- **Muted by default, and the choice persists.** A HUD button and the `M` key toggle it; the flag is kept in `localStorage` (`elemental:sound`). Sound is independent of the reduced-motion setting: it is not motion, and it is already opt-in.
- **Nothing audio before the first unmute.** The engine is its own lazy chunk, fetched when sound is first switched on. The `AudioContext` is created inside that gesture. When a visit starts with the stored flag on, the engine waits for the first key or pointer press before creating it, so the browser's autoplay rule is met rather than fought. The shell carries only the button and the flag.
- **The scene does not import the engine.** The engine listens to the store for the tile underfoot; for footsteps the character calls a small hook object that is empty until the engine fills it. Per-frame code stays free of `setState` and of audio work while muted.
- **Kept polite.** A master gain well below full scale, a compressor as a limiter, a cap on overlapping chimes, and the context suspended while the tab is hidden.
- **Element reactions (added with ADR 23).** A float, a heavy landing on a dense tile and each tick of a radioactive tile have one small sound each: a single sine gliding between two pitches under a short envelope, specified in `core/sound.ts` and reported by the character through the same hook as footsteps.
- **Left out for now.** Sounds for climbing, leaping, picking up and tossing atoms, and for a compound forming. They can be added on the same engine once the two basic sounds have been heard and tuned.

## Consequences

- No audio files, so nothing to license and nothing new in `THIRD_PARTY_NOTICES.md` or `docs/dependencies.md`.
- A visitor who never unmutes downloads and runs no audio code.
- 2.6 KB of gzipped JavaScript in total, 1.8 KB of it in the engine's lazy chunk; ADR 3 is amended to make room.
- With sound never switched on, the per-frame cost in the scene is one null check.
- How it sounds cannot be checked by a test or in a headless browser. Tests cover the maths, that no `AudioContext` exists before a gesture, that nodes are created after one, and that the rendered signal is neither silent nor near clipping; the timbres are tuned by ear through `?tune`.
- Timbres are a first pass. Overall levels, the top pitch, the span and the ring time live in `CONFIG.sound`; each family's voice is a row in a table in `core/sound.ts`. Tuning touches neither the engine nor the scene.

## Amendment (2026-12-09): the sounds left out, a volume control and a hero's voice

The basic chime and footsteps have been heard (2026-12-08), which was the condition for the rest.

- **Motions and Combine.** Climbing a tile's face plays a small rising tick per step; a leap plays a whoosh, filtered noise swept up and down over the flight; picking up an atom plays a short pop and tossing one a soft drop; a compound forming plays a chord of the carried atoms' own chime notes (each note once, at most four, a few milliseconds apart). Each is a row of numbers in `core/sound.ts` played by the existing blip or noise voices, so the engine gains no new kind of node. They sit below the chime in level and are capped like it, so a fast run of climbs or pick-ups never piles up.
- **Where they come from.** The character reports climb steps and leaps through the same hook it uses for footsteps and reactions. Pick-up, toss and forming come from the store, which the engine already listens to. The scene still never imports the engine.
- **Volume.** A slider beside the Sound button, shown while sound is on, sets the master gain; the level is kept in `localStorage` (`elemental:volume`) beside the on/off flag. Muting stays the button and `M`.
- **A hero's voice.** A hero theme ([ADR 25](0025-hero-overrides.md)) may name its own chime voice. Gold rings brighter than the other transition metals. The tile keeps its pitch: the voice changes the timbre only.
- **Still left out.** A chime scale by period and group instead of the square root of the atomic number: only listening can choose between them, so it waits on the person. Interface clicks and music stay out.
