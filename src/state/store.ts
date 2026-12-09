import { create } from 'zustand';
import { canAdd, carriedCounts, dropLast, type Carry, type CarryCheck } from '../core/carry.ts';
import type { Context } from '../core/compounds/source.ts';
import type { Filters } from '../core/explorer.ts';
import type { Lens, LensKey } from '../core/lens.ts';

/** The tile the character stands on, as the interface needs it. */
export interface ActiveTile {
  number: number;
  name: string;
  symbol: string;
}

/** A pick-up the carry limit refused, for the tray to explain. */
export interface CarryRefusal {
  symbol: string;
  reason: Exclude<CarryCheck, 'ok'>;
}

/**
 * Combine mode (ADR 20): whether it is open, the atoms carried, oldest first, and the last
 * pick-up the carry limit refused (cleared by the next change to the carry), and which
 * isomer the formed model shows when one formula is several compounds (null: the most
 * everyday; kept across carries, and ignored while it is not one of the matches), and the
 * context picked in the tray (null: none), which lights its elements and sets tile heights to
 * their shares while Combine is open.
 */
export interface CombineState {
  open: boolean;
  carry: Carry;
  refused: CarryRefusal | null;
  pick: string | null;
  context: Context | null;
}

/** A request to put the character on a tile at once. `seq` makes repeat requests distinct. */
export interface Flight {
  number: number;
  seq: number;
}

/** The element panel's tabs. */
export type PanelTab = 'overview' | 'properties' | 'atom';

/**
 * The Atom tab's element as the scene draws it: electrons per shell, innermost first, and the
 * index of the outer shell. The panel works it out, so the scene needs no configuration parser.
 */
export interface AtomView {
  number: number;
  shells: readonly number[];
  valence: number;
}

/** Where the sound choice is kept between visits (ADR 22). */
const SOUND_KEY = 'elemental:sound';

function storedSound(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) === 'on';
  } catch {
    return false;
  }
}

/** Where the volume is kept between visits, as a whole percentage (ADR 22). */
const VOLUME_KEY = 'elemental:volume';

/** The stored volume, 0–1; full where nothing (or nothing sensible) is stored. */
function storedVolume(): number {
  try {
    const stored = localStorage.getItem(VOLUME_KEY);
    const percent = stored === null ? NaN : Number(stored);
    return Number.isFinite(percent) ? Math.min(Math.max(percent, 0), 100) / 100 : 1;
  } catch {
    return 1;
  }
}

export interface AppState {
  /** The tile under the character, or null between tiles and off the table. */
  activeTile: ActiveTile | null;
  setActiveTile: (tile: ActiveTile | null) => void;
  /** The latest fly-to request from the explorer or a deep link; the scene carries it out. */
  flight: Flight | null;
  flyTo: (number: number) => void;
  /** The latest request to walk to a tile (Combine's Show me); the scene carries it out. */
  walk: Flight | null;
  walkTo: (number: number) => void;
  /**
   * True when the player closed the panel (Esc) while standing on a tile. Entering another tile
   * opens it again; Enter or Space reopens it on the same tile.
   */
  panelClosed: boolean;
  setPanelClosed: (closed: boolean) => void;
  /** The latest request to show a panel tab (the compound card's electrons links); `seq` repeats it. */
  panelTab: { tab: PanelTab; seq: number } | null;
  /** Flies to element `number` and opens its panel on `tab`. */
  showTab: (number: number, tab: PanelTab) => void;
  /**
   * The atom the open panel's Atom tab shows, or null on another tab or with the panel closed;
   * the scene floats it over the figure (ADR 26).
   */
  atomView: AtomView | null;
  setAtomView: (atomView: AtomView | null) => void;
  /** Atomic number of the last tile the character stood on, kept while it is off the table. */
  lastTile: number | null;
  /** True while the character is on the ground beside the table (ADR 0009), not on a tile. */
  offTable: boolean;
  setOffTable: (off: boolean) => void;
  /** The latest request to walk back to `lastTile` (R, Home or the button); the scene carries it out. */
  returnSeq: number;
  requestReturn: () => void;
  /**
   * How the table is read (`core/lens.ts`): the property each lens shows, and the explorer's
   * filters, which dim the tiles they exclude. Changes only when the player changes them.
   */
  lens: Lens;
  setLensFilters: (filters: Filters) => void;
  /** Sets the property the tiles' heights show (null = flat); the scene eases them there. */
  setLensHeight: (height: LensKey | null) => void;
  /** Sets the property the tiles' colours show (null = family colours); the scene eases them. */
  setLensColour: (colour: LensKey | null) => void;
  /** Sets the temperature lens in kelvin (null = off); the scene shows each element's state there. */
  setLensTemperature: (temperature: number | null) => void;
  /** Sets the discovery lens's year (null = off, `ANTIQUITY` for the stop); later elements sink. */
  setLensYear: (year: number | null) => void;
  /** Whether sound is on (ADR 22). Off until asked for; the choice is kept for the next visit. */
  sound: boolean;
  setSound: (sound: boolean) => void;
  /** The player's volume, 0–1, on top of the master level; kept for the next visit. */
  volume: number;
  setVolume: (volume: number) => void;
  /** Combine mode. Opening it the first time loads its chunk; closing keeps what is carried. */
  combine: CombineState;
  setCombineOpen: (open: boolean) => void;
  /** Picks up one atom of `symbol` (C or the panel's Add), opening Combine; the carry limit may refuse it. */
  pickUpAtom: (symbol: string) => void;
  /** Drops the last atom picked up (Backspace). */
  dropLastAtom: () => void;
  /** Sets the whole carry (the tray's steppers, Clear and Fill in). */
  setCarry: (carry: Carry) => void;
  /** Chooses which isomer the formed model shows (the tray's buttons when several match). */
  setFormPick: (pick: string | null) => void;
  /** Picks a context in the tray (null clears it). */
  setCombineContext: (context: Context | null) => void;
}

/**
 * App-wide state shared by the scene and the DOM interface. The scene writes it only when
 * something changes (entering or leaving a tile), never every frame. Components read it with
 * `useAppStore(selector)`; non-React code can `useAppStore.subscribe` for enter/leave events.
 */
export const useAppStore = create<AppState>()((set) => ({
  activeTile: null,
  setActiveTile: (activeTile) =>
    set((s) => ({
      activeTile,
      lastTile: activeTile?.number ?? s.lastTile,
      panelClosed: activeTile?.number === s.activeTile?.number ? s.panelClosed : false,
    })),
  flight: null,
  flyTo: (number) => set((s) => ({ flight: { number, seq: (s.flight?.seq ?? 0) + 1 } })),
  walk: null,
  walkTo: (number) => set((s) => ({ walk: { number, seq: (s.walk?.seq ?? 0) + 1 } })),
  panelClosed: false,
  setPanelClosed: (panelClosed) => set({ panelClosed }),
  panelTab: null,
  showTab: (number, tab) =>
    set((s) => ({
      flight: { number, seq: (s.flight?.seq ?? 0) + 1 },
      panelClosed: false,
      panelTab: { tab, seq: (s.panelTab?.seq ?? 0) + 1 },
    })),
  atomView: null,
  setAtomView: (atomView) => set({ atomView }),
  lastTile: null,
  offTable: false,
  setOffTable: (offTable) => set({ offTable }),
  returnSeq: 0,
  requestReturn: () => set((s) => ({ returnSeq: s.returnSeq + 1 })),
  // Written out rather than `NO_LENS`, so the shell does not pull in the lens and explorer code.
  lens: {
    height: null,
    colour: null,
    temperature: null,
    year: null,
    filters: { category: null, state: null, block: null, period: null, group: null },
  },
  setLensFilters: (filters) => set((s) => ({ lens: { ...s.lens, filters } })),
  setLensHeight: (height) =>
    set((s) => (s.lens.height === height ? s : { lens: { ...s.lens, height } })),
  setLensColour: (colour) =>
    set((s) => (s.lens.colour === colour ? s : { lens: { ...s.lens, colour } })),
  setLensTemperature: (temperature) =>
    set((s) => (s.lens.temperature === temperature ? s : { lens: { ...s.lens, temperature } })),
  setLensYear: (year) => set((s) => (s.lens.year === year ? s : { lens: { ...s.lens, year } })),
  sound: storedSound(),
  setSound: (sound) => {
    try {
      if (sound) localStorage.setItem(SOUND_KEY, 'on');
      else localStorage.removeItem(SOUND_KEY);
    } catch {
      // Private browsing can refuse storage; the choice then lasts for this visit only.
    }
    set({ sound });
  },
  volume: storedVolume(),
  setVolume: (volume) => {
    const level = Math.min(Math.max(volume, 0), 1);
    try {
      localStorage.setItem(VOLUME_KEY, String(Math.round(level * 100)));
    } catch {
      // As for the sound switch: without storage the level lasts for this visit only.
    }
    set({ volume: level });
  },
  combine: { open: false, carry: [], refused: null, pick: null, context: null },
  setCombineOpen: (open) =>
    set((s) => (s.combine.open === open ? s : { combine: { ...s.combine, open } })),
  pickUpAtom: (symbol) =>
    set((s) => {
      const reason = canAdd(carriedCounts(s.combine.carry), symbol);
      return {
        combine:
          reason === 'ok'
            ? { ...s.combine, open: true, carry: [...s.combine.carry, symbol], refused: null }
            : { ...s.combine, open: true, refused: { symbol, reason } },
      };
    }),
  dropLastAtom: () =>
    set((s) =>
      s.combine.carry.length === 0
        ? s
        : { combine: { ...s.combine, carry: dropLast(s.combine.carry), refused: null } },
    ),
  setCarry: (carry) => set((s) => ({ combine: { ...s.combine, carry, refused: null } })),
  setFormPick: (pick) =>
    set((s) => (s.combine.pick === pick ? s : { combine: { ...s.combine, pick } })),
  setCombineContext: (context) =>
    set((s) => (s.combine.context === context ? s : { combine: { ...s.combine, context } })),
}));
