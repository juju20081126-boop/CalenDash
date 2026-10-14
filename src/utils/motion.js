/**
 * Motion vocabulary, after Apple's "Designing Fluid Interfaces".
 *
 * Apple tunes springs with two numbers: damping ratio (1.0 = no overshoot) and
 * response (how quickly it gets there). Motion's `bounce` + `visualDuration`
 * map onto those closely: bounce ≈ 1 − damping, visualDuration ≈ response.
 * Springs start from the element's current on-screen value and keep its
 * velocity, so every animation here can be interrupted and redirected.
 */

/** Default for UI that just appears or moves: critically damped, no overshoot. */
export const SPRING = { type: "spring", bounce: 0, visualDuration: 0.35 };

/** Small, quick state changes (toggles, selection pills). */
export const SPRING_SNAPPY = { type: "spring", bounce: 0, visualDuration: 0.25 };

/** Only after a gesture that carried momentum (a flick or throw): a little overshoot. */
export const SPRING_MOMENTUM = { type: "spring", bounce: 0.2, visualDuration: 0.4 };

/** Sheets and drawers (Apple ships damping 0.8, response 0.3). */
export const SPRING_SHEET = { type: "spring", bounce: 0.2, visualDuration: 0.3 };

/**
 * One shape splitting into several or merging back (the duration pill). The
 * reference video overshoots by about 5% of the distance; bounce 0.28 gives
 * roughly that (damping ≈ 0.72).
 */
export const SPRING_MORPH = { type: "spring", bounce: 0.28, visualDuration: 0.35 };

/**
 * Content that unfolds in place. The space opens with a spring while the
 * content sharpens out of a blur from a little below; on the way out it lifts
 * toward whatever it belongs to and blurs away as the space closes.
 */
export const UNFOLD = {
  hidden: { height: 0, opacity: 0, filter: "blur(6px)", overflow: "hidden" },
  // Once open, stop clipping (focus rings, shadows) and drop the filter layer.
  shown: { height: "auto", opacity: 1, filter: "blur(0px)", transitionEnd: { overflow: "visible", filter: "none" } },
  gone: { height: 0, opacity: 0, filter: "blur(6px)", overflow: "hidden" },
};
export const UNFOLD_CONTENT = {
  hidden: { y: 10 },
  shown: { y: 0 },
  gone: { y: -4 },
};

/**
 * Switching calendar views. Zooming out (day -> week -> month) the new view
 * settles down from slightly larger, as if pulling back; zooming in it grows
 * from slightly smaller, or from the tapped month cell. Scale and opacity
 * only: they stay on the compositor even for a full grid.
 */
export const VIEW_ZOOM = { out: 1.06, in: 0.92, inFromCell: 0.7 };

/** Events arriving or leaving in place (a calendar filter toggled, an event added). */
export const POP = {
  initial: { opacity: 0, scale: 0.92 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.92 },
};

/** Something swapping for something else in the same spot (icons, labels). */
export const BLUR_SWAP = {
  initial: { opacity: 0, scale: 0.7, filter: "blur(4px)" },
  animate: { opacity: 1, scale: 1, filter: "blur(0px)" },
  exit: { opacity: 0, scale: 0.7, filter: "blur(4px)" },
};

/**
 * Where a flick would come to rest, using the same exponential deceleration
 * as scrolling. `velocity` in px/s; 0.998 feels like a normal scroll.
 */
export function project(velocity, decelerationRate = 0.998) {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/** Pointer velocity (px/s) from a short history of { x, t } samples. */
export function velocityFrom(history, axis = "x") {
  const last = history[history.length - 1];
  if (!last) return 0;
  // Measure over roughly the last 80ms so one jittery sample can't dominate.
  let first = last;
  for (let i = history.length - 2; i >= 0; i--) {
    first = history[i];
    if (last.t - first.t >= 80) break;
  }
  const dt = last.t - first.t;
  return dt > 0 ? ((last[axis] - first[axis]) / dt) * 1000 : 0;
}

/**
 * A tiny tap of haptic feedback on devices that support it, fired on the same
 * frame as the visual change. Reserved for meaningful moments (completing
 * something, a page snapping into place).
 */
export function haptic(ms = 8) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // Not supported; the visual feedback stands on its own.
  }
}
