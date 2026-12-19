// The edit list is in original film seconds. Audio and the visible clock
// share this rate so jumping between shots never changes the tempo.
export const PLAYBACK_RATE = 1.06;

// Count the title backwards from the camera's zero mark. All existing
// chapter positions stay frame-accurate, including on seek and replay.
export const TITLE_SECONDS = 10;
export const START = -Math.round(TITLE_SECONDS * 1_000 * PLAYBACK_RATE);

/**
 * Choose frames on a grid anchored to the first display callback, independent
 * of the audio clock's arbitrary phase. A small lead accepts slightly early
 * vsync without alternating short and long frames on a 120 Hz display.
 * Real elapsed time still drives the camera and the music after a missed frame.
 */
export function frameSampler(still: boolean) {
  const hz = still ? 10 : 60;
  let origin: number | undefined;
  let previous = -1;
  return (now: number) => {
    origin ??= now;
    const slot = Math.floor((now - origin + 3) * hz / 1000);
    if (slot <= previous) return false;
    previous = slot;
    return true;
  };
}
