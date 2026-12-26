/**
 * Injected into the TailRemote viewer WebView.
 *
 * In TailRemote's touch ("direct") mode a one-finger drag only pans the local
 * view, and remote scrolling needs two fingers. This script makes a one-finger
 * drag scroll the remote screen by turning it into a parallel two-finger drag,
 * which the viewer itself classifies as "scroll" (wheel + inertia).
 *
 * - tap: passed through unchanged (click)
 * - press and hold (> HOLD_MS without moving): passed through (drag/select)
 * - real multi-touch and the viewer's mouse mode: untouched
 * - window.__tsmOneFingerScroll = false switches it off (local pan instead)
 */
export const ONE_FINGER_SCROLL_JS = String.raw`(function () {
  if (window.__tsmOneFingerScrollInstalled) return;
  window.__tsmOneFingerScrollInstalled = true;
  if (window.__tsmOneFingerScroll === undefined) window.__tsmOneFingerScroll = true;
  var HOLD_MS = 200, MOVE_PX = 10, OFFSET_PX = 48;
  var st = null;

  function touchMode() {
    var b = document.getElementById("mouseButton");
    return !b || b.getAttribute("aria-pressed") !== "true";
  }
  function inStage(t) {
    var s = document.getElementById("stage");
    return !!(s && t && s.contains(t));
  }
  function mk(target, id, x, y) {
    return new Touch({ identifier: id, target: target, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y, radiusX: 8, radiusY: 8, force: 0.5 });
  }
  function fire(type, target, touches, changed) {
    var ev = new TouchEvent(type, { bubbles: true, cancelable: true, composed: true, touches: touches, targetTouches: touches, changedTouches: changed || touches });
    ev.__tsm = true;
    target.dispatchEvent(ev);
  }
  function pair(x, y) {
    return [mk(st.target, st.id, x, y), mk(st.target, st.id + 1000, x + OFFSET_PX, y)];
  }
  function replayStart() {
    if (!st) return;
    fire("touchstart", st.target, [mk(st.target, st.id, st.x0, st.y0)]);
    st.mode = "native";
  }

  window.addEventListener("touchstart", function (e) {
    if (e.__tsm) return;
    if (st && st.mode === "pending") { clearTimeout(st.timer); replayStart(); return; }
    if (!window.__tsmOneFingerScroll || !touchMode() || e.touches.length !== 1 || !inStage(e.target)) return;
    var t = e.changedTouches[0];
    e.stopImmediatePropagation();
    if (e.cancelable) e.preventDefault();
    st = { id: t.identifier, target: e.target, x0: t.clientX, y0: t.clientY, mode: "pending", timer: 0 };
    st.timer = setTimeout(function () { if (st && st.mode === "pending") replayStart(); }, HOLD_MS);
  }, { capture: true, passive: false });

  window.addEventListener("touchmove", function (e) {
    if (e.__tsm || !st || st.mode === "native") return;
    var t = null;
    for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === st.id) t = e.changedTouches[i];
    if (!t) return;
    e.stopImmediatePropagation();
    if (e.cancelable) e.preventDefault();
    if (st.mode === "pending") {
      if (Math.hypot(t.clientX - st.x0, t.clientY - st.y0) < MOVE_PX) return;
      clearTimeout(st.timer);
      st.mode = "scroll";
      fire("touchstart", st.target, pair(st.x0, st.y0));
    }
    fire("touchmove", st.target, pair(t.clientX, t.clientY));
  }, { capture: true, passive: false });

  function end(e) {
    if (e.__tsm || !st) return;
    var t = null;
    for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === st.id) t = e.changedTouches[i];
    if (!t) return;
    clearTimeout(st.timer);
    if (st.mode === "pending") {
      // Quick tap: let the viewer see the start, then this real touchend.
      replayStart();
      st = null;
      return;
    }
    if (st.mode === "scroll") {
      e.stopImmediatePropagation();
      if (e.cancelable) e.preventDefault();
      fire(e.type, st.target, [], pair(t.clientX, t.clientY));
    }
    st = null;
  }
  window.addEventListener("touchend", end, { capture: true, passive: false });
  window.addEventListener("touchcancel", end, { capture: true, passive: false });
})();
true;`;
