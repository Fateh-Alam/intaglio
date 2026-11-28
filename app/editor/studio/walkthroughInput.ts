type ScrollGesture = { distance: number; lastAt: number; advanced: boolean };

export function filmScrollStep(gesture: ScrollGesture, delta: number, now: number): -1 | 0 | 1 {
  if (Math.abs(delta) < 1) return 0;
  if (now - gesture.lastAt > 170) {
    gesture.distance = 0;
    gesture.advanced = false;
  }
  gesture.lastAt = now;
  if (gesture.advanced) return 0;
  gesture.distance += delta;
  if (Math.abs(gesture.distance) < 18) return 0;
  gesture.advanced = true;
  return gesture.distance < 0 ? -1 : 1;
}

export function filmFrameAfterScroll(frame: number, step: -1 | 1, last: number): number {
  return Math.min(last, Math.max(0, frame === 0 ? 1 : frame + step));
}
