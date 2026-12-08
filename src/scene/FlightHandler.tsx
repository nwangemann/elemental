import { useEffect } from 'react';
import { CONFIG } from '../core/config.ts';
import { teleport, type ControllerState } from '../core/controller.ts';
import { TILES } from '../core/layout.ts';
import { startLeap, type Leap } from '../core/leap.ts';
import type { LedgeState } from '../core/ledge.ts';
import { clearWalkTarget, type WalkTarget } from '../core/steering.ts';
import { useAppStore } from '../state/store.ts';

/**
 * Carries out fly-to requests from the explorer, Show me and deep links: any walk target is
 * dropped and the character leaps to the tile's centre in one arc (`core/leap.ts`; `Character`
 * moves it each frame), the camera's spring follow gliding after it. With reduced motion, or
 * when it is already on the tile, it is put there at rest instead. The tile activates through
 * the usual enter/leave path. Works per request, outside the frame loop. Renders nothing.
 */
export function FlightHandler({
  controller,
  target,
  ledge,
  leap,
}: {
  controller: ControllerState;
  target: WalkTarget;
  ledge: LedgeState;
  leap: Leap;
}) {
  useEffect(
    () =>
      useAppStore.subscribe((s, prev) => {
        if (!s.flight || s.flight === prev.flight) return;
        const tile = TILES[s.flight.number - 1];
        if (!tile) return;
        clearWalkTarget(target);
        if (
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
          !startLeap(leap, controller, ledge, tile.number, tile.x, tile.z, CONFIG.character)
        )
          teleport(controller, tile.x, tile.z);
      }),
    [controller, target, ledge, leap],
  );
  return null;
}
