/**
 * How the scene reaches the sound engine without importing it (ADR 22). The engine is a lazy
 * chunk that most visits never fetch, so the character calls these hooks instead: they are null
 * until the engine has loaded and filled them. `step` is one footfall on `tile` (an atomic
 * number, or 0 for the ground) at `strength` (about 0–2; 1 is a full walking step). `react` is an
 * element reaction (ADR 23): `kind` is `REACT_FLOAT`, `REACT_STOMP` or `REACT_TICK`, at
 * `strength` 0–1.
 */
export const SOUND_BUS: {
  step: ((tile: number, strength: number) => void) | null;
  react: ((kind: number, strength: number) => void) | null;
} = {
  step: null,
  react: null,
};
