/**
 * Injected into the TailRemote viewer WebView, after one-finger-scroll.
 *
 * Puts the app's own controls among TailRemote's, so the screen has no
 * floating native buttons besides Close:
 * - a scroll/pan toggle in the bottom dock, left of the mouse buttons
 *   (or left of the keyboard button when the mouse buttons are hidden),
 *   styled like TailRemote's keyboard button and following its visibility;
 * - a reload button in TailRemote's toolbar, before Full screen.
 *
 * - a "computer cursor" toggle in the toolbar, when the runtime proxy offers
 *   window.__tsmSetShowCursor (Toolsmith MCP proxy cursorScript): on, the
 *   host keeps its real cursor visible (phone as a second screen).
 *
 * They talk to the app with ReactNativeWebView.postMessage:
 * {type:"scrollMode", on}, {type:"showCursor", on} and {type:"reload"}.
 * TailRemote itself is not changed.
 */
export interface ViewerControlLabels {
  scroll: string;
  pan: string;
  reload: string;
  cursorOn: string;
  cursorOff: string;
}

export function viewerControlsJs(labels: ViewerControlLabels): string {
  return `(function (L) {
  if (window.__tsmControlsInstalled) return;
  window.__tsmControlsInstalled = true;
  var ICON_SCROLL = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v20M8 6l4-4 4 4M8 18l4 4 4-4"/></svg>';
  var ICON_PAN = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>';
  var ICON_CURSOR = '<svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 2.5l9 4.2-3.9 1.2-1.2 3.9z"/><path d="M8.7 8.7l3.8 3.8"/></svg>';
  var ICON_RELOAD = '<svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.61-3.89"/><path d="M13.5 2.5v3h-3"/></svg>';
  function post(msg) { try { window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(msg)); } catch (e) {} }
  function hiddenEl(el) { return !el || el.hidden || el.classList.contains("dock-hidden") || getComputedStyle(el).display === "none"; }

  var style = document.createElement("style");
  style.textContent =
    "#tsmScrollToggle{position:fixed;z-index:3;width:46px;height:46px;padding:0;display:grid;place-items:center;border-radius:999px;" +
    "background:#12121670;-webkit-backdrop-filter:blur(12px) saturate(140%);backdrop-filter:blur(12px) saturate(140%);" +
    "border:1px solid rgba(255,255,255,.22);color:#f4f4f5eb;box-shadow:0 8px 24px #00000042;transition:opacity .16s ease,transform .12s ease;-webkit-tap-highlight-color:transparent}" +
    "#tsmScrollToggle[aria-pressed=true]{background:#3b82f647;border-color:#60a5fa8c;color:#bfdbfe}" +
    "#tsmScrollToggle:active{transform:scale(.94)}" +
    "#tsmScrollToggle.tsm-hidden{opacity:0;pointer-events:none}" +
    "#tsmScrollHint{position:fixed;z-index:3;padding:5px 10px;border-radius:999px;background:#121216d9;color:#fff;font:500 12px/1.2 system-ui,sans-serif;" +
    "white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .16s ease}" +
    "#toolbar #tsmReload,#toolbar #tsmCursor{width:30px;padding:0;justify-content:center}" +
    "#toolbar #tsmCursor[aria-pressed=true]{background:#3b82f647;color:#93c5fd}";

  var tip = null, tipTimer = 0;
  function flash(el, text) {
    if (!tip) {
      tip = document.createElement("div");
      tip.style.cssText = "position:fixed;z-index:5;padding:5px 10px;border-radius:999px;background:#121216d9;color:#fff;font:500 12px/1.2 system-ui,sans-serif;white-space:nowrap;pointer-events:none;transition:opacity .16s ease;opacity:0";
      document.body.appendChild(tip);
    }
    tip.textContent = text;
    var r = el.getBoundingClientRect();
    tip.style.opacity = "1";
    tip.style.left = Math.max(8, r.left + r.width / 2 - tip.offsetWidth / 2) + "px";
    tip.style.top = (r.bottom + 10) + "px";
    clearTimeout(tipTimer);
    tipTimer = setTimeout(function () { tip.style.opacity = "0"; }, 1600);
  }

  function setup() {
    var toolbar = document.getElementById("toolbar");
    var keyboard = document.getElementById("dockKeyboard");
    var dock = document.getElementById("mouseDock");
    if (!toolbar || !keyboard || !dock || !document.body) return false;
    document.head.appendChild(style);

    // Reload, in the toolbar next to Full screen.
    var reload = document.createElement("button");
    reload.id = "tsmReload";
    reload.type = "button";
    reload.className = "iconOnly";
    reload.setAttribute("aria-label", L.reload);
    reload.title = L.reload;
    reload.innerHTML = ICON_RELOAD;
    reload.addEventListener("click", function () { post({ type: "reload" }); });
    var full = document.getElementById("full");
    var before = full && full.parentNode === toolbar ? full : null;
    toolbar.insertBefore(reload, before);

    // Computer cursor, only where the runtime proxy provides it.
    if (typeof window.__tsmSetShowCursor === "function") {
      var cur = document.createElement("button");
      cur.id = "tsmCursor";
      cur.type = "button";
      cur.className = "iconOnly";
      cur.innerHTML = ICON_CURSOR;
      var paint = function () {
        var on = !!(window.__tsmShowCursorOn && window.__tsmShowCursorOn());
        cur.setAttribute("aria-pressed", on ? "true" : "false");
        cur.setAttribute("aria-label", on ? L.cursorOn : L.cursorOff);
        cur.title = on ? L.cursorOn : L.cursorOff;
      };
      cur.addEventListener("click", function () {
        var on = !(window.__tsmShowCursorOn && window.__tsmShowCursorOn());
        window.__tsmSetShowCursor(on);
        paint();
        flash(cur, on ? L.cursorOn : L.cursorOff);
        post({ type: "showCursor", on: on });
      });
      paint();
      toolbar.insertBefore(cur, reload);
    }

    // Scroll/pan toggle, in the bottom dock.
    var btn = document.createElement("button");
    btn.id = "tsmScrollToggle";
    btn.type = "button";
    var hint = document.createElement("div");
    hint.id = "tsmScrollHint";
    document.body.appendChild(btn);
    document.body.appendChild(hint);
    var hintTimer = 0;
    function render() {
      var on = window.__tsmOneFingerScroll !== false;
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.setAttribute("aria-label", on ? L.scroll : L.pan);
      btn.innerHTML = on ? ICON_SCROLL : ICON_PAN;
      hint.textContent = on ? L.scroll : L.pan;
    }
    function showHint() {
      var r = btn.getBoundingClientRect();
      hint.style.opacity = "1";
      var w = hint.offsetWidth;
      hint.style.left = Math.max(8, r.left + r.width / 2 - w / 2) + "px";
      hint.style.top = (r.top - hint.offsetHeight - 10) + "px";
      clearTimeout(hintTimer);
      hintTimer = setTimeout(function () { hint.style.opacity = "0"; }, 1400);
    }
    btn.addEventListener("click", function () {
      window.__tsmOneFingerScroll = window.__tsmOneFingerScroll === false;
      render();
      showHint();
      post({ type: "scrollMode", on: window.__tsmOneFingerScroll });
    });
    render();

    var GAP = 12;
    function place() {
      if (hiddenEl(keyboard) || dock.classList.contains("dragging")) {
        btn.classList.add("tsm-hidden");
        return;
      }
      var k = keyboard.getBoundingClientRect();
      if (!k.width) { btn.classList.add("tsm-hidden"); return; }
      var right;
      if (!hiddenEl(dock)) {
        var d = dock.getBoundingClientRect();
        // Mirror the keyboard button: same gap from the dock, on the other side.
        var gap = Math.max(GAP, k.left - d.right);
        right = d.left - gap;
      } else {
        right = k.left - GAP;
      }
      btn.style.left = Math.round(right - 46) + "px";
      btn.style.top = Math.round(k.top + (k.height - 46) / 2) + "px";
      btn.classList.remove("tsm-hidden");
    }
    var queued = false;
    function schedule() {
      if (queued) return;
      queued = true;
      // After TailRemote's own transitions settle.
      setTimeout(function () { queued = false; place(); }, 240);
    }
    var mo = new MutationObserver(schedule);
    [keyboard, dock].forEach(function (el) { mo.observe(el, { attributes: true, attributeFilter: ["class", "hidden", "style"] }); });
    window.addEventListener("resize", schedule);
    window.addEventListener("orientationchange", schedule);
    setInterval(place, 1000);
    place();
    return true;
  }

  function start() {
    if (setup()) return;
    var tries = 0;
    var t = setInterval(function () { if (setup() || ++tries > 120) clearInterval(t); }, 250);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})(${JSON.stringify(labels)});
true;`;
}
