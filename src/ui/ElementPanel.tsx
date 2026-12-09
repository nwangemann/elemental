import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { atomOf, fillingNote } from '../core/atom.ts';
import {
  CATEGORY_LABELS,
  formatConfiguration,
  overviewFacts,
  placement,
  propertyFacts,
  unmeasuredNote,
  type Fact,
} from '../core/elementFacts.ts';
import { comparison, rankFacts } from '../core/elementRanks.ts';
import { ELEMENTS, elementByNumber, type Element } from '../core/elements/index.ts';
import { foundIn, foundInLine } from '../core/compounds/contexts.ts';
import { eraFact } from '../core/discovery.ts';
import { phaseFact } from '../core/temperature.ts';
import { themeFor } from '../core/themes.ts';
import { useAppStore, type PanelTab } from '../state/store.ts';
import { AtomDiagram } from './AtomDiagram.tsx';

const TABS: readonly { id: PanelTab; label: string; render: (e: Element) => ReactNode }[] = [
  { id: 'overview', label: 'Overview', render: (e) => <OverviewTab element={e} /> },
  { id: 'properties', label: 'Properties', render: (e) => <PropertiesTab element={e} /> },
  { id: 'atom', label: 'Atom', render: (e) => <AtomTab element={e} /> },
];

/** True when a key press is aimed at the table rather than a control: nothing, or the scene, has focus. */
function onTable(target: EventTarget | null): boolean {
  return target === document.body || (target instanceof HTMLElement && target.id === 'scene');
}

/**
 * Enter or Space on the table opens the panel and moves focus into it; Esc closes it and puts
 * focus back on the table. Enter and Space on a focused control keep their usual meaning.
 */
function usePanelKeys(panel: RefObject<HTMLElement | null>, focusNext: { current: boolean }) {
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // A modal dialog (explorer, key map, list) owns the keys, even when focus fell to the body.
      if (document.querySelector('dialog:modal')) return;
      const { activeTile, panelClosed, setPanelClosed } = useAppStore.getState();
      if ((e.key === 'Enter' || e.key === ' ') && onTable(e.target)) {
        if (!activeTile) return;
        e.preventDefault();
        if (panelClosed) {
          focusNext.current = true;
          setPanelClosed(false);
        } else panel.current?.focus();
      } else if (e.key === 'Escape') {
        const inPanel = panel.current?.contains(e.target as Node) ?? false;
        if (!inPanel && (panelClosed || !activeTile || !onTable(e.target))) return;
        e.preventDefault();
        if (inPanel) document.getElementById('scene')?.focus();
        setPanelClosed(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panel, focusNext]);
}

/** How far a finger must travel on the sheet's grip, in pixels, to count as a swipe and not a tap. */
const SWIPE = 24;

/** Where the sheet's fold is kept between visits; open where nothing is stored. */
const FOLD_KEY = 'elemental:sheetFolded';

function storedFold(): boolean {
  try {
    return localStorage.getItem(FOLD_KEY) === 'folded';
  } catch {
    return false;
  }
}

/**
 * The phone sheet's fold: whether it shows only its header, and the handlers for its grip (the
 * handle and the header). A tap toggles, a swipe down folds, a swipe up opens. The fold is kept for
 * the next visit. On wide screens the panel sits at the side, the handle is hidden and none of
 * this applies.
 */
function useSheetFold() {
  const [folded, setFoldedState] = useState(storedFold);
  const setFolded = (next: boolean) => {
    try {
      if (next) localStorage.setItem(FOLD_KEY, 'folded');
      else localStorage.removeItem(FOLD_KEY);
    } catch {
      // Blocked storage: the fold lasts for this visit only.
    }
    setFoldedState(next);
  };
  const from = useRef<number | null>(null);
  const swiped = useRef(false);
  const grip = {
    onPointerDown: (e: PointerEvent) => {
      from.current = e.clientY;
      // A swipe up ends above the sheet: keep the pointer, so its release still arrives here.
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerUp: (e: PointerEvent) => {
      const dy = e.clientY - (from.current ?? e.clientY);
      from.current = null;
      swiped.current = Math.abs(dy) > SWIPE;
      if (swiped.current) setFolded(dy > 0);
    },
    onClick: () => {
      // The click that ends a swipe is not a tap.
      if (swiped.current) swiped.current = false;
      else if (window.matchMedia('(width < 40rem)').matches) setFolded(!folded);
    },
  };
  return { folded, grip };
}

/**
 * The element panel: slides in while the character stands on a tile and shows that element's
 * overview and properties, coloured with the family's accent. Esc closes it on the current tile
 * and Enter or Space opens it again (`usePanelKeys`). On a phone it is a sheet along the bottom
 * that folds to its header (`useSheetFold`), so the table can be reached. Loaded as its own chunk with the element
 * data, so the shell stays small (docs/adr/0005-element-panel-data.md).
 */
export function ElementPanel() {
  const number = useAppStore((s) => s.activeTile?.number ?? null);
  const closed = useAppStore((s) => s.panelClosed);
  const panel = useRef<HTMLElement>(null);
  const focusNext = useRef(false);
  usePanelKeys(panel, focusNext);
  const { folded, grip } = useSheetFold();
  // Keep showing the last element while the panel slides out.
  const [shown, setShown] = useState<Element | null>(null);
  // The element shown before this one, for the "compared with" line.
  const [previous, setPrevious] = useState<Element | null>(null);
  const current = number === null ? null : (elementByNumber(number) ?? null);
  if (current && current !== shown) {
    setPrevious(shown);
    setShown(current);
  }

  const open = current !== null && !closed;
  // Reopened from the keyboard: focus once `inert` is gone.
  useEffect(() => {
    if (open && focusNext.current) panel.current?.focus();
    focusNext.current = false;
  }, [open]);

  const element = current ?? shown;
  if (!element) return null;

  const { accent, accentInk } = themeFor(element);
  const style = { '--accent': accent, '--accent-ink': accentInk } as CSSProperties;

  return (
    <aside
      ref={panel}
      tabIndex={-1}
      className="panel"
      data-open={open}
      data-folded={folded}
      inert={!open}
      aria-labelledby="panel-name"
      data-element={element.number}
      style={style}
    >
      <div className="panel-grip" {...grip}>
        <button
          type="button"
          className="panel-handle"
          aria-label="Details"
          aria-expanded={!folded}
          aria-controls="panel-details"
        />
        <header className="panel-head">
          <p className="panel-symbol" aria-hidden="true">
            {element.symbol}
          </p>
          <div>
            <p className="panel-number">
              <span className="visually-hidden">Atomic number </span>
              {element.number}
            </p>
            <h2 id="panel-name">{element.name}</h2>
            <p className="panel-meta">
              {CATEGORY_LABELS[element.category]} · {placement(element)}
            </p>
          </div>
        </header>
      </div>
      <div id="panel-details" className="panel-details">
        <div className="panel-details-inner">
          <Highlights element={element} previous={previous} />
          <p className="panel-actions">
            <button
              type="button"
              className="panel-add"
              onClick={() => useAppStore.getState().pickUpAtom(element.symbol)}
              aria-keyshortcuts="C"
            >
              Add to Combine <kbd>C</kbd>
            </button>
          </p>
          <Tabs element={element} open={open} />
          <p className="panel-source">Data: PubChem (NIH), Wikidata and the IAEA.</p>
        </div>
      </div>
    </aside>
  );
}

/** Where the element stands among the rest, and how it compares with the tile before. */
function Highlights({ element, previous }: { element: Element; previous: Element | null }) {
  const ranks = rankFacts(element, ELEMENTS);
  const compared = previous && comparison(element, previous);
  if (ranks.length === 0 && !compared) return null;
  return (
    <ul className="panel-highlights" aria-label="Highlights">
      {ranks.map((r) => (
        <li key={r}>{r}</li>
      ))}
      {compared && (
        <li className="panel-compared">
          {compared.label}: {compared.value}
          {compared.note && <span className="fact-note"> ({compared.note})</span>}
        </li>
      )}
    </ul>
  );
}

function Tabs({ element, open }: { element: Element; open: boolean }) {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const base = useId();
  // A card's electrons link asks for the Atom tab (adjusted during render, not in an effect).
  const request = useAppStore((s) => s.panelTab);
  const [seen, setSeen] = useState<typeof request>(null);
  if (request !== seen) {
    setSeen(request);
    const i = TABS.findIndex((t) => t.id === request?.tab);
    if (i >= 0) setActive(i);
  }

  // Arrow keys, Home and End move between tabs (WAI-ARIA tabs pattern). The event stops here,
  // so the arrows do not also walk the character.
  const onKeyDown = (e: KeyboardEvent) => {
    const last = TABS.length - 1;
    const next =
      e.key === 'ArrowRight'
        ? active === last
          ? 0
          : active + 1
        : e.key === 'ArrowLeft'
          ? active === 0
            ? last
            : active - 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? last
              : null;
    if (next === null) return;
    e.preventDefault();
    e.stopPropagation();
    setActive(next);
    tabs.current[next]?.focus();
  };

  const tab = TABS[active] ?? TABS[0]!;
  // The scene floats the atom over the figure while this tab shows (ADR 26).
  const atomView = open && tab.id === 'atom';
  useEffect(() => {
    if (!atomView) return;
    const { shells, valenceShell } = atomOf(element.electronConfiguration);
    useAppStore.getState().setAtomView({
      number: element.number,
      shells: shells.map((s) => s.electrons),
      valence: shells.findIndex((s) => s.n === valenceShell),
    });
    return () => useAppStore.getState().setAtomView(null);
  }, [atomView, element]);
  return (
    <>
      <div className="panel-tabs" role="tablist" aria-label="Element details">
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${base}-${t.id}-tab`}
            aria-selected={i === active}
            aria-controls={`${base}-${t.id}`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            onKeyDown={onKeyDown}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div
        className="panel-body"
        role="tabpanel"
        id={`${base}-${tab.id}`}
        aria-labelledby={`${base}-${tab.id}-tab`}
        tabIndex={0}
      >
        {tab.render(element)}
      </div>
    </>
  );
}

/**
 * The overview facts; while the temperature lens is on, the state at its temperature follows the
 * state at room temperature ("At 310 K: Liquid"); while the discovery lens is on, whether it was
 * known in its year follows the discovery year ("In 1800: Not yet discovered"). Below them,
 * where the element is found among Combine's contexts, with its share by mass.
 */
function OverviewTab({ element }: { element: Element }) {
  const kelvin = useAppStore((s) => s.lens.temperature);
  const year = useAppStore((s) => s.lens.year);
  const facts = overviewFacts(element);
  if (kelvin !== null) facts.splice(2, 0, phaseFact(element, kelvin));
  if (year !== null) {
    const at = facts.findIndex((f) => f.label === 'Discovered');
    facts.splice(at < 0 ? facts.length : at + 1, 0, eraFact(element, year));
  }
  const found = foundIn(element.symbol);
  return (
    <>
      <FactList facts={facts} />
      {found.length > 0 && (
        <>
          <h3 className="panel-found-title" id="panel-found-title">
            Found in
          </h3>
          <ul className="panel-found" aria-labelledby="panel-found-title">
            {found.map((f) => (
              <li key={f.context}>{foundInLine(f)}</li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** The property rows; above them, for an element nobody has measured, the reason why. */
function PropertiesTab({ element }: { element: Element }) {
  const note = unmeasuredNote(element);
  return (
    <>
      {note && <p className="panel-note">{note}</p>}
      <FactList facts={propertyFacts(element)} />
    </>
  );
}

function FactList({ facts }: { facts: readonly Fact[] }) {
  return (
    <dl className="facts">
      {facts.map((f) => (
        <div key={f.label}>
          <dt>{f.label}</dt>
          <dd>
            {f.value}
            {f.note && <span className="fact-note"> ({f.note})</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The electron shells drawn from the stored configuration, the configuration itself, and the exception note. */
function AtomTab({ element }: { element: Element }) {
  const atom = atomOf(element.electronConfiguration);
  const note = fillingNote(element.name, atom);
  return (
    <div className="atom">
      <AtomDiagram atom={atom} number={element.number} />
      <dl className="facts">
        <div>
          <dt>Electron configuration</dt>
          <dd>
            {formatConfiguration(element.electronConfiguration)}
            {element.electronConfigurationIsPredicted && (
              <span className="fact-note"> (predicted)</span>
            )}
          </dd>
        </div>
        <div>
          <dt>Electrons per shell</dt>
          <dd>{atom.shells.map((s) => s.electrons).join(', ')}</dd>
        </div>
      </dl>
      <p className="atom-note">
        {note ? (
          <>
            {note.name} breaks the filling rule: it has {formatConfiguration(note.actual)} where the
            rule predicts {formatConfiguration(note.filling)}. The rule is a guide; in this atom
            that arrangement has lower energy.
          </>
        ) : (
          <>Its electrons fill the subshells in the usual order (the Aufbau, or filling, rule).</>
        )}
      </p>
    </div>
  );
}
