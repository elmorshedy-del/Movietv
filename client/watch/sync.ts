export type SyncCorrection =
  | { kind: "none"; rate: 1 }
  | { kind: "nudge"; rate: number }
  | { kind: "jump"; rate: 1 };

/** Off by more than this and speeding up would take too long: jump instead. */
export const JUMP_SECONDS = 1.5;
const MAX_NUDGE = 0.08;
const NUDGE_STRENGTH = 0.15;
const STOP_NUDGE_SECONDS = 0.04;

/**
 * Decides how to bring a player back in line. `driftSeconds` is positive when
 * this player is ahead. Small gaps are closed by playing very slightly faster
 * or slower, which nobody notices; the two limits stop it switching constantly.
 */
export function correctDrift(
  driftSeconds: number,
  alreadyNudging: boolean,
  startNudgeSeconds = 0.12,
): SyncCorrection {
  const size = Math.abs(driftSeconds);
  if (size > JUMP_SECONDS) return { kind: "jump", rate: 1 };
  if (size <= (alreadyNudging ? STOP_NUDGE_SECONDS : startNudgeSeconds)) {
    return { kind: "none", rate: 1 };
  }
  const change = Math.max(0.02, Math.min(MAX_NUDGE, size * NUDGE_STRENGTH));
  return { kind: "nudge", rate: driftSeconds > 0 ? 1 - change : 1 + change };
}
