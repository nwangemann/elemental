# Changelog

## Unreleased

## 0.13.0 — 2026-12-09

A smoother phone sheet, and floats that survive the height lens.

- On a phone the element sheet slides when it folds and opens, instead of snapping (a single jump with reduced motion).
- Hopping or leaping onto hydrogen, helium or neon now floats too: the hop rises higher and drifts down slower, so the float still shows when the height lens has raised the tiles.

## 0.12.0 — 2026-12-09

More to hear, a volume control, and a sheet that remembers.

- More to hear with sound on: a climb ticks on the way up, a fly-to leap whooshes as it takes off, picking up an atom pops, tossing one falls away, and a compound forming strikes a chord of its atoms' chimes.
- A volume slider sits beside the Sound button while sound is on, and the level is remembered for the next visit.
- Gold chimes a brighter bell than the other transition metals.
- On a phone the element sheet remembers whether you left it folded, and starts that way on your next visit.

## 0.11.0 — 2026-12-09

Half-lives, a phone sheet that folds, and a figure that gets bored.

- Leave the figure standing and it grows bored: after about 24 seconds it stretches, taps a foot and waves by turns, and after 45 it sits down on its feet until you move it. Any key, tap or leap stands it straight up again. With reduced motion it only stands.
- Fixed: once the figure had walked anywhere, it never looked around or waved again when left alone.
- With reduced motion on, a woken tile's glow holds steady instead of pulsing: the noble gases, the radioactive tiles and mercury's sheen no longer breathe.
- The surface underfoot, tuned: liquid oxygen's ripple now catches the light, argon, krypton and xenon keep their violet instead of washing out to white, and neon, helium and hydrogen wake under glass like the other lit tubes.
- Carbon wakes as a darker graphite, and its label turns light so it stays readable. Any tile that wakes dark can now do the same.
- On a phone the element sheet has a handle: tap it or the header, or swipe it down, and the sheet folds to its header so the table is free to walk and tap; tap or swipe up to open it again. It stays folded from tile to tile until you open it.
- On a phone the Keys button and the key hints on buttons are gone; they describe a keyboard the phone does not have.
- A radioactive tile ticks by how fast it decays: a few slow ticks on thorium and uranium, which outlast the Earth, a quick crackle on the elements that last seconds or less. Before, all of them ticked alike.
- Every element with no stable isotope shows a half-life in its properties, with the isotope it belongs to: 4.47 billion years for uranium-238, 0.58 milliseconds for oganesson-294. Bismuth has one too, a billion times the age of the universe.
- The fifteen heaviest elements, rutherfordium to oganesson, say why their other properties read "Unknown": they are made a few atoms at a time, and even the longest-lived isotope is half gone in hours, seconds or less.

## 0.10.0 — 2026-12-09

A surface underfoot.

- The tile under the figure gains a surface of its own as it wakes. Metals turn into a polished bar the light slides across, with gold, silver, copper and platinum the brightest; mercury and liquid oxygen ripple; carbon, silicon and the metalloids are cut into facets, silicon with a wafer's shifting colours; the lanthanides shimmer. One extra mesh, drawn only on a tile that has such a surface.
- The download is about 7 KB smaller: shader text for three.js materials and features the app never uses no longer ships.

## 0.9.0 — 2026-12-08

The atom overhead.

- Open an element's Atom tab and its atom floats over the figure's head: a ring for each shell, tilted its own way, with every electron running round it and the outer shell in the element's colour. The figure holds its arms up under it. With reduced motion it appears in place and stays still.
- A release goes live only after it passes the check and the browser tests; before, a tag deployed even when they failed.

## 0.8.0 — 2026-12-08

Hero elements: fifteen that wake into a look of their own.

- Gold is gold. At rest it sits among the transition metals in their colour; step onto it and the tile wakes polished and golden, throws up pale flecks that glitter down, and the panel turns gold with it. It is the first hero element, one that wakes into its own look instead of its family's.
- Copper is the second: it wakes a warm red-orange, with fewer and slower flecks than gold.
- Silver is the third, which completes the copper, silver and gold column: it wakes bright and nearly white, with quick cool sparkles.
- Mercury is the fourth: a darker steel tile whose bright sheen comes and goes like quicksilver, with heavy bright beads that hop and drop straight back.
- Iron is the fifth, and it wakes as rust: a matte red-brown tile that sheds dark flakes.
- Carbon is the sixth and the first that is not a metal. It shows both its famous forms: the tile wakes as dark graphite and gives off bright glints of diamond.
- Neon is the seventh. The other noble gases glow violet; neon now lights up in the red-orange of a real neon sign.
- Sodium is the eighth: it glows the yellow of sodium light, a street lamp's colour, and fizzes harder than the other alkali metals.
- Uranium is the ninth: where the other actinides glow a faint green, its whole tile lights up yellow-green like uranium glass, with more rays.
- Platinum is the tenth: a warm, pale satin metal with a few slow champagne motes, quieter than silver's cool sparkle.
- Chlorine is the eleventh: the other halogens give off red vapour, chlorine turns the pale yellow-green of the gas itself, with thicker puffs.
- Silicon is the twelfth: a polished slate-blue wafer that sends quick mint bits straight up, like signals leaving a chip.
- Oxygen is the thirteenth: the pale blue of liquid oxygen, breathing slowly, with pale bubbles that rise and keep rising.
- Hydrogen is the fourteenth: it glows the pink-magenta of a hydrogen discharge lamp, and small pale wisps shoot straight up from it, as the lightest element should.
- Helium is the fifteenth: the other noble gases glow violet, helium glows the soft peach of a helium lamp, and pale motes drift up from it and keep going, like balloons let go.

## 0.7.0 — 2026-12-08

Tiles that give something off.

- Tiles now give something off. Step onto a tile and its family answers with a small burst of particles, then a slow trickle while you stand there: warm sparks from the alkali metals, pale dust from the alkaline earths, bright glints from the metals, slow motes from the metalloids and nonmetals, puffs of coloured vapour from the halogens, glowing motes over the noble gases, and fast green rays from the actinides. With reduced motion there are none.

## 0.6.0 — 2026-12-08

A table that answers back.

- Some tiles now answer the figure, each because of a number in the element's data. Walk onto a gas lighter than air (hydrogen, helium, neon) and it drifts up in a slow, soft hop. Walk onto a metal denser than lead (gold, osmium, uranium and more) and it stomps, landing heavy. Step on an element with no stable isotope (technetium, promethium, polonium and beyond) and a burst of ticks shivers through it, then dies away. Landing on any of these tiles from a hop or a leap is lighter or heavier to match. With reduced motion there are no extra hops or shivers.
- With sound on, each of those reactions is heard: a soft rising tone for a float, a low thump under a heavy landing and a click for every tick.
- Combine now points the way with light. While the tray is open, every tile that leads to a compound glows, brighter the more everyday compounds it leads to, and the glow follows what you carry: pick up two hydrogens and carbon and oxygen light up. The tiles that lead nowhere still dim, more gently than before. The tray says the same in words and names the brightest tiles, so the glow is never the only clue. With reduced motion the glow is a steady light.

## 0.5.0 — 2026-12-08

A table you can hear.

- Footsteps that change with the family underfoot: metals clink, gases puff, the ground beside the table thuds, and landing from a hop or a leap is a heavier step.
- Every tile chimes as it wakes: hydrogen highest, each heavier element lower down a five-note scale, so any walk makes a tune, and each family has its own voice (metals ring like bells, noble gases hum).
- Sound, off until you ask for it: a Sound button under the title and the M key switch it on, and the choice is remembered. It is made in the browser as it plays, so there are no audio files, and nothing audio is downloaded or started before the first switch-on.

## 0.4.0 — 2026-12-08

A figure that moves like it means it.

- The figure climbs tall tiles instead of stopping at them: walk into a face too tall to hop and it goes straight up hand over hand, then hops over the top. Let go part way and it drops back down. A tap or a keyboard step now climbs anything in its way, so every tile can be reached from anywhere, the ground included, under any lens.
- Flying to an element is now a leap: from the explorer, a link or Show me, the figure jumps with its arms up, crosses the table in one arc and comes down with its arms out, instead of vanishing and reappearing. With reduced motion it still cuts straight there.
- The figure balances: when a lens or a Combine context raises or lowers the tile it is standing on, it holds its arms out until the tile settles.
- Left standing, the figure looks around or gives a wave every few seconds (not with reduced motion).
- Picking up an atom is now a gesture: the figure reaches down and the orb pops out behind it. Dropping one tosses it up and away.
- Labels fade with their tile when a filter, a Combine suggestion or a lens dims it, so the tiles that matter stand out.
- While a Combine context sets the tile heights, the Height menu says so (“By share (Combine)”) instead of reading Flat, and comes back when the context goes.

## 0.3.2 — 2026-12-01

Tall tiles you can climb.

- Tall tiles are no longer walls: walking into one with the arrows, WASD or the joystick stops at its face for a moment, then climbs it, so you can walk back onto the table from the ground and across a height lens landscape. A tap on a tall tile right beside you climbs onto it too. A long climb now always lands on the tile it was aimed at instead of sailing past it.

## 0.3.1 — 2026-11-27

A sturdier, lighter baseline.

- Without WebGL the page no longer goes blank: it says the table can't be drawn, opens the element panel (on the linked element, or hydrogen), and the explorer and element list switch the panel between elements.
- About 3.5 KB less JavaScript to download: the element and compound data are stored more compactly, and crystal models work out their bonds instead of shipping them. Nothing on screen changes.

## 0.3.0 — 2026-11-27

Combine mode grows outward: contexts (your body, air, the kitchen, the Earth) to explore what things are made of, scale ladders, isomer and electron links on the cards, and a figure that holds up what it makes.

- Compound cards climb a scale ladder: glucose → starch → bread (and → cellulose → wood and cotton), glycine → protein → muscle, adenine → DNA, iron and carbon → steel → bridges, copper and tin → bronze, quartz → sand → glass, limestone → quicklime → concrete. Each step has a small picture built from one repeated unit (a sugar ring, an amino acid, a DNA letter, a crystal cell, a metal atom), so you can see it is more of the same, and steps that are compounds in the set open their cards. Ethanol and dimethyl ether link to each other under "Same atoms as". "See the electrons" under why a compound holds together takes you to each element's tile with its Atom tab open, to see the shells whose electrons it shares or hands over.
- The figure lifts things: when a compound forms over its head, it raises both arms to hold it up, and it throws its arms up and out for every hop and fall. On a height lens landscape, small steps up from tile to tile are now a quick little hop instead of a slide, with a smaller lift of the arms.
- Combine contexts: with nothing carried, the Combine tray offers Your body, Air, Kitchen and Earth & building. Picking one lights the elements it is made of and dims the rest, raises each tile by its share of the context's mass (a 70 kg adult, dry air, the Earth's crust; on a log scale, so trace elements still show), and lists the context's compounds, each with **Show me**. The kitchen lights the elements of its compounds and keeps the table's heights. The element panel's overview adds where each element is found, with its share ("Your body: 64 % by mass", "Earth's crust: 4 parts per billion by mass"). The context goes into the link (`#/O?context=body`).

## 0.2.0 — 2026-11-27

Four lenses for reading the whole table, an Atom tab, and Combine mode, which carries atoms and forms real compounds.

- Combine mode: `C` or the panel's **Add to Combine** picks up one atom of the element underfoot, and the atoms float after the figure as small coloured orbs, stacked by element (up to 5 elements and 24 atoms); `Backspace` drops the last one. A tray along the bottom lists what you carry with − / + steppers and **Clear**, says in words what it makes or could become, suggests starters when you carry nothing, and lists the nearest three compounds with the atoms each needs. Carrying the right elements in the wrong amounts teaches the ratio and offers **Fill in**. While you carry, the table dims the elements that lead nowhere. An exact match springs the orbs together over the figure into the compound's real 3D shape (a ball-and-stick molecule, a crystal chunk for salts and minerals, an ingot for alloys), and thin arcs link its elements' tiles; when one formula is several molecules (ethanol and dimethyl ether), the tray offers each. 40 everyday compounds to start with.
- Combine cards: when what you carry forms a compound, its card opens in the tray, with its formula, a chip for how it holds together (shares electrons, hands them over, metal mix), where you meet it, why it holds together, what it's made of (each element a button that takes you to its tile) and what it leads to, with links to other compounds' cards. **Show me** on the starters walks or flies the figure to each element and picks the atoms up, so water, table salt or carbon dioxide forms in front of you; any key or tap stops it. Recently made keeps the last eight compounds you formed in this browser, to reopen their cards, and can be cleared.
- Live at https://nwangemann.github.io/elemental/: each release tag deploys itself to GitHub Pages.
- The Atom tab reads "1 electron" for hydrogen, not "1 electrons".
- Discovery timeline: a Discovery switch (or `Y`) under the temperature lens turns on a slider from antiquity to 2010, with presets for antiquity, Lavoisier's list (1789), Mendeleev's table (1869) and today. Elements not yet discovered in that year sink and turn grey; as the year moves on, each rises back into place with a small settle (no motion with reduced motion). The row counts what was known and what was still to come and shows the latest discoveries; screen readers hear the counts once the slider settles, with what was discovered since. A Play button sweeps the year to today in about 20 seconds (a decade at a time with reduced motion) so the table assembles itself; the slider, a preset or `Y` pauses it, and only its start, pause and end are announced. The element panel adds whether the element was known that year, and the year goes into the link (`#/Ne?year=1869`). Aluminium, calcium and fluorine are now dated by when they were first isolated (1825, 1808, 1886).
- On phones the camera now keeps the figure above the lens box as well as the element sheet, and the discovery presets use short names so the row stays compact.
- Temperature lens controls: a Temperature switch (or `T`) under the lens menus turns the lens on and moves focus to a slider from 0 to 6,000 K, with more of its length for everyday temperatures. It shows the value in kelvin and Celsius, snaps to room temperature, body temperature and the boiling point of water while dragging (buttons set them too), and counts the elements in each state. Screen readers hear the counts once the slider settles. The element panel adds the state at that temperature ("At 310 K: Liquid"), and the temperature goes into the link (`#/Ga?t=310.15`). On phones the row sits with the other lenses above the element sheet.
- Fixed: editing the address to set two lenses at once (`#/Fe?lens=density&colour=meltingPoint`) could drop one of them.
- Colour lens: the Colour menu (or `G`, `Shift G` backward) tints every tile by a property, from teal for the lowest to yellow for the highest, so the table reads as a heat map. A key under the menus gives the property, the lowest and highest values with units, "log scale" for density, and how many elements have no value (grey). The whole table eases to its new colours together, the tile you stand on keeps its family colour, explorer filters still dim on top, and the lens goes into the link (`#/Fe?colour=meltingPoint`). On phones the lens menus sit just above the element sheet. The height lens's menu is now labelled Height.
- Atom tab in the element panel: the electron shells drawn as rings around the nucleus, the outer shell in the family's colour, with the electron configuration and electrons per shell. It draws the measured configuration, so chromium shows 2, 8, 13, 1, and a short note says when an element breaks the usual filling order and what the rule would have predicted.
- Lighter on the battery: when nothing moves for a moment the scene draws about 20 frames a second instead of the display's full rate, enough for the figure's breathing and the glowing tile to keep moving. Any key, tap, drag or scroll brings it straight back to full speed.
- Climbing the height lens landscape: the figure hops up small steps (a bigger step gets a bigger, slower hop), falls down onto lower tiles, and stops at cliffs taller than about two and a half tiles, sliding along the face. A tap that would walk into a cliff stops there; I J K L, `[` `]` and R still climb it, so the keyboard reaches every tile. Taps pick the raised tile you actually see, and the camera rises with the figure.
- Height lens: the Lens menu (or `H`, `Shift H` backward) raises every tile by a property, so density, melting point, electronegativity, radius or discovery year becomes a landscape you can walk across. Tiles ease to their new heights in about half a second (at once with reduced motion), labels ride along, and elements with no known value stay flat. The element list gains a column for the property, and the lens goes into the link (`#/Au?lens=density`).
- Tile labels draw from a pre-rendered glyph atlas instead of a text library: about 40 KB less JavaScript, no font download, labels show as soon as the table does, and frame work while walking halves.
- The element panel says where an element stands out: "Densest of all elements", "3rd highest melting point of all elements", "Most electronegative in period 6". After you've seen another element it adds one comparison with it, picking the most striking difference ("Compared with Iron: 3.5× heavier").
- Explorer filters now show on the table: tiles that don't match fade to a dim grey, so "noble gases" or "period 6" lights up its own part of the table. The dimming stays after the explorer closes, the Explore button says "Filtered" while it does, and the tile you stand on always keeps its colour.
- `npm run size:check` prints the gzipped JavaScript by npm package, and `npm run perf` also reports time to first move on a slow connection.
- `[` and `]` step to the previous or next element by atomic number: the figure walks there, so H → He → Li tours the table in order. They work on any keyboard layout and stop at hydrogen and oganesson.
- On phones the joystick floats: drag anywhere on the scene and it appears under your thumb, instead of sitting in a fixed spot that could cover the figure. A short tap still walks to a tile, and a second finger still pinches to zoom. A drag that wanders and comes back to where it started no longer counts as a tap.
- On phones, while the element sheet is open, the view shifts up so the figure sits in the middle of the visible scene instead of at the sheet's edge, and eases back when the sheet closes (a cut with reduced motion).
- Tap-to-walk feedback: a tap or click leaves a square marker on the tile it chose (or a small one on the ground), which pulses once as the tap lands and stays faintly until the figure arrives. With reduced motion it fades in place without growing.

## 0.1.0 — 2026-11-26

The first walkable table: walk onto any of the 118 elements, read its data, and jump to others with the explorer.

- Element list: the List button shows every element as a plain table (number, symbol, name, family, period, group) with the current tile marked; choosing a name walks there. The interface buttons come before the scene in the tab order, and an automated accessibility audit (WCAG 2.2 AA, including text contrast over the scene) runs with the browser tests.
- Faster start: the table is walkable about a second sooner, because tile labels are now built in background workers and no longer hold up the first frame.
- Adaptive resolution: on a GPU that can't keep up, the scene lowers its resolution a step at a time to hold the frame rate, and raises it again when there is room.
- With reduced motion on, jumping to an element from the explorer or a link cuts straight to it instead of gliding.
- `npm run perf` measures time to first move and frame work on the production build.
- Getting back: R or Home walks the figure back to the last tile it stood on, and after two seconds on the ground a "Back to the table" button appears. The status tells screen-reader users how to return.
- Off the edge: the figure can step off a tile onto the ground and drops with an eased fall; walking back into a tile hops it up on a short arc. A tile only wakes once the figure stands on top of it. Past the table a ground margin ends in a soft limit that pushes back, with a visible edge, and the camera keeps the table in frame.
- Keyboard access: I, J, K and L step tile to tile, Enter or Space opens the panel and moves focus into it, Esc backs out, and `?` shows the key map. The scene is focusable with a visible focus ring and a label, and keys typed in text fields never walk the figure.
- Explorer: `⌘K`, `/` or the Explore button opens a palette that searches elements by name, symbol or number (forgiving of typos), sorts them by number, name, mass, discovery year, density, electronegativity or melting point, and filters by family, state, block, period and group. Choosing one puts the character on that tile and the camera glides there. Every element has a link (`#/Au`), and the address follows the tile you stand on.
- Click or tap a tile and the character walks straight to it, slowing to a stop on its centre. On touch screens an on-screen joystick walks it at any speed; it sits above the panel sheet on phones. The keyboard always takes over, then the joystick, then a clicked target.
- Element families have themes: a tile wakes into its family's surface when the character steps on it (brushed transition metals, chalky alkaline earths, glassy metalloids, glowing noble gases, pulsing actinides and more), and the panel takes its accent from the same theme. All tiles still draw in one call.
- Element panel: while the character stands on a tile, a panel slides in with the element's overview (family, state, mass, electron configuration, discovery) and properties (melting and boiling points, density, electronegativity, radius, ionization energy, electron affinity, oxidation states), with units and in the family's accent colour. On narrow screens it is a sheet along the bottom.
- Tiles wake when the character steps on them: the tile rises with the character on it and a warm ring grows around it; leaving reverses it over a quarter second. A screen-reader status announces the tile ("Standing on Hydrogen").
- The page paints a light shell (about 70 KB of gzipped JavaScript) and loads the 3D scene as a separate chunk behind it.
- Follow camera: an establishing shot glides from the whole table down to the character (skipped under reduced motion), then the camera follows with a critically damped spring and a little look-ahead. Zoom with the wheel, a pinch or `+`/`-`.
- The character walks with WASD or the arrow keys (Shift to walk slowly): it speeds up and slows down smoothly, turns to face where it goes, leans into turns.
- A procedural bean character stands on hydrogen: it breathes when idle and has a walk cycle driven by speed.
- The app bundle no longer includes zod (357 KB gzipped, down from 381 KB).
- Dev-only tuning panel: `?tune` on the dev server shows live sliders for tile, label and camera settings.
- Element data for all 118 elements from PubChem and Wikidata, generated by `npm run data` and validated against a schema.
- Project scaffold: Vite, React, strict TypeScript, oxlint, Prettier, Vitest, Playwright, commit hooks and docs.
