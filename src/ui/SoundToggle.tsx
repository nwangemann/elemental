import { useEffect } from 'react';
import { isTextEntry } from '../scene/useKeyboardInput.ts';
import { useAppStore } from '../state/store.ts';

/** Whether the engine has been asked for this visit. */
let loaded = false;

/**
 * The sound switch (ADR 22): a HUD button and the M key. Sound is off until asked for, and the
 * choice is kept for the next visit. The audio engine is a chunk of its own, fetched the first
 * time sound goes on; when a visit starts with sound already on, that waits for the first key
 * or pointer press, because a browser will not start audio before one. Part of the shell.
 */
export function SoundToggle() {
  const sound = useAppStore((s) => s.sound);
  const setSound = useAppStore((s) => s.setSound);
  const volume = useAppStore((s) => s.volume);
  const setVolume = useAppStore((s) => s.setVolume);
  const percent = Math.round(volume * 100);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyM' || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (e.repeat || isTextEntry(e.target)) return;
      e.preventDefault();
      const s = useAppStore.getState();
      s.setSound(!s.sound);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    let live = true;
    const apply = () => {
      loaded = true;
      window.removeEventListener('pointerdown', apply, true);
      window.removeEventListener('keydown', apply, true);
      void import('../audio/engine.ts').then((m) => {
        if (live) m.setSoundEnabled(useAppStore.getState().sound);
      });
    };
    // Off before the engine was ever fetched: nothing to do. Otherwise tell the engine; a visit
    // that starts with sound on has seen no gesture yet, so it waits for the first press.
    if (!sound && !loaded) return undefined;
    if (navigator.userActivation?.hasBeenActive === false) {
      window.addEventListener('pointerdown', apply, true);
      window.addEventListener('keydown', apply, true);
    } else apply();
    return () => {
      live = false;
      window.removeEventListener('pointerdown', apply, true);
      window.removeEventListener('keydown', apply, true);
    };
  }, [sound]);

  return (
    <section className="sound-controls" aria-label="Sound">
      <button
        type="button"
        className="sound-open"
        aria-pressed={sound}
        aria-keyshortcuts="M"
        onClick={() => setSound(!sound)}
      >
        Sound <span aria-hidden="true">{sound ? 'on' : 'off'}</span> <kbd>M</kbd>
      </button>
      {sound && (
        <input
          type="range"
          className="sound-volume"
          aria-label="Volume"
          aria-valuetext={`${percent}%`}
          min={0}
          max={100}
          step={5}
          value={percent}
          onChange={(e) => setVolume(e.currentTarget.valueAsNumber / 100)}
        />
      )}
      <p className="visually-hidden" role="status" data-sound={sound}>
        {sound ? 'Sound on' : 'Sound off'}
      </p>
    </section>
  );
}
