// The edit list is in original film seconds. Audio and the visible clock
// share this rate so jumping between shots never changes the tempo.
export const PLAYBACK_RATE = 1.06;

// Count the title backwards from the camera's zero mark. All existing
// chapter positions stay frame-accurate, including on seek and replay.
export const TITLE_SECONDS = 10;
export const START = -Math.round(TITLE_SECONDS * 1_000 * PLAYBACK_RATE);
