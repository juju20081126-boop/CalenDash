import { useImperativeHandle, useRef } from "react";
import { motion, useMotionValue, animate, useReducedMotion } from "framer-motion";
import { SPRING, SPRING_MOMENTUM, project, velocityFrom, haptic } from "../utils/motion.js";

const SLOP = 10;            // px of movement before we decide it's a horizontal swipe
const COMMIT = 0.3;         // fraction of the width the projected landing must pass
const WHEEL_IDLE_MS = 90;   // trackpads have no "finger up" event; this stands in for it
const NUDGE = 56;           // px the new range travels in from when paged by button

/**
 * Horizontal paging for the calendar (previous / next week, day or month).
 *
 * - Tracks a finger or pen 1:1 after a small slop, and leaves vertical
 *   scrolling to the browser (touch-action: pan-y).
 * - On release the velocity is projected forward like a scroll deceleration;
 *   if that landing point passes the threshold, the page turns and the new
 *   range arrives at the finger's speed. Otherwise it springs home.
 * - Two-finger horizontal trackpad swipes do the same through wheel events.
 * - Grabbing it while it's still moving picks up from where it is on screen.
 *
 * ref.page(dir) turns the page from a button or arrow key, with a small
 * directional nudge so the motion says which way time went. ref.nudge(dir)
 * plays just the nudge, for jumps like "Today".
 */
export default function SwipePager({ onPage, children, ref }) {
  const x = useMotionValue(0);
  const box = useRef(null);
  const anim = useRef(null);
  const drag = useRef(null);
  const wheel = useRef({ timer: 0, history: [], cooldownUntil: 0 });
  const swallowClick = useRef(false);
  const reduce = useReducedMotion();

  const settle = (target, velocity = 0, transition = SPRING) => {
    anim.current?.stop();
    anim.current = animate(x, target, { ...transition, velocity });
  };

  // dir +1 = later (content moved left), -1 = earlier.
  const turn = (dir, velocity) => {
    const width = box.current?.offsetWidth || 800;
    haptic();
    onPage(dir);
    if (reduce) {
      anim.current?.stop();
      x.set(0);
      return;
    }
    // The new range continues the motion from the side it was pushed toward.
    x.set(x.get() + dir * width);
    settle(0, velocity, SPRING_MOMENTUM);
  };

  const nudge = (dir) => {
    if (reduce || !dir) return;
    x.set(x.get() + dir * NUDGE);
    settle(0);
  };

  useImperativeHandle(ref, () => ({
    page(dir) {
      onPage(dir);
      nudge(dir);
    },
    /** Slide in from `dir` after the range was changed some other way (e.g. jumping to today). */
    nudge,
  }));

  const release = (velocity) => {
    const width = box.current?.offsetWidth || 800;
    const landing = x.get() + project(velocity);
    if (Math.abs(landing) > width * COMMIT) turn(landing < 0 ? 1 : -1, velocity);
    else settle(0, velocity);
  };

  const onPointerDown = (e) => {
    swallowClick.current = false;
    if (e.pointerType === "mouse" || !e.isPrimary) return;
    anim.current?.stop(); // catch it mid-flight
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, start: x.get(), axis: null, history: [] };
  };

  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    if (!d.axis) {
      const dx = e.clientX - d.x0;
      const dy = e.clientY - d.y0;
      if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
      if (Math.abs(dy) >= Math.abs(dx)) {
        drag.current = null; // vertical: it's a scroll, let the browser have it
        if (x.get() !== 0) settle(0);
        return;
      }
      d.axis = "x";
      d.x0 = e.clientX; // start tracking from here so nothing jumps by the slop
      try {
        box.current?.setPointerCapture(e.pointerId); // keep tracking even if the finger leaves the grid
      } catch {
        // Pointer already gone; tracking still works while it stays over the grid.
      }
    }
    d.history.push({ x: e.clientX, t: e.timeStamp });
    if (d.history.length > 12) d.history.shift();
    x.set(d.start + (e.clientX - d.x0));
  };

  const onPointerUp = (e) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    if (d.axis !== "x") return;
    swallowClick.current = true; // a swipe shouldn't also "click" the slot under it
    release(velocityFrom(d.history));
  };

  const onPointerCancel = () => {
    if (!drag.current) return;
    drag.current = null;
    settle(0);
  };

  const onWheel = (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 1) return;
    const w = wheel.current;
    if (e.timeStamp < w.cooldownUntil) return; // ignore the trackpad's momentum tail after a turn
    anim.current?.stop();
    x.set(x.get() - e.deltaX);
    w.history.push({ x: x.get(), t: e.timeStamp });
    if (w.history.length > 12) w.history.shift();

    const width = box.current?.offsetWidth || 800;
    clearTimeout(w.timer);
    if (Math.abs(x.get()) > width * COMMIT) {
      const v = velocityFrom(w.history);
      w.history = [];
      w.cooldownUntil = e.timeStamp + 450;
      turn(x.get() < 0 ? 1 : -1, v);
      return;
    }
    w.timer = setTimeout(() => {
      const v = velocityFrom(w.history);
      w.history = [];
      release(v);
    }, WHEEL_IDLE_MS);
  };

  return (
    <div
      ref={box}
      className="pager"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onWheel={onWheel}
      onClickCapture={(e) => {
        if (swallowClick.current) {
          swallowClick.current = false;
          e.stopPropagation();
          e.preventDefault();
        }
      }}
    >
      <motion.div className="pager-track" style={{ x }}>
        {children}
      </motion.div>
    </div>
  );
}
