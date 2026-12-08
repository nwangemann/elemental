/**
 * How the scene reaches the sound engine without importing it (ADR 22). The engine is a lazy
 * chunk that most visits never fetch, so the character calls this hook instead: it is null until
 * the engine has loaded and filled it. `step` is one footfall on `tile` (an atomic number, or 0
 * for the ground) at `strength` (about 0–2; 1 is a full walking step).
 */
export const SOUND_BUS: { step: ((tile: number, strength: number) => void) | null } = {
  step: null,
};
