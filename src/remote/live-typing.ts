/**
 * Injected into the TailRemote viewer WebView (before content loads).
 *
 * Problem: on Android the keyboard (Gboard, Samsung, …) "composes" a word:
 * each letter arrives as an `input` event with isComposing=true. TailRemote's
 * #softKeyboard handler ignores composing input and only sends the text at
 * `compositionend` (space, punctuation, picking a suggestion, Enter). Enter
 * and Backspace come as non-composing `beforeinput`, so they go out at once
 * while letters lag behind.
 *
 * Fix: listen in the capture phase on document (runs before TailRemote's own
 * listener on the textarea). When a composing `input` adds text, dispatch a
 * plain (non-composing) `input` event on the textarea. TailRemote handles it
 * like normal typing: sends the field's text to the host and resets the field
 * to its zero-width placeholder. Setting the value ends the IME composition,
 * so the next letter starts a fresh one and nothing is sent twice.
 * Trade-off: the keyboard's word suggestions/autocorrect no longer apply to
 * the remote text (they couldn't be undone on the host anyway).
 * TailRemote itself is not changed. Disable with window.__tsmLiveTyping = false.
 */
export const LIVE_TYPING_JS = `(function () {
  if (window.__tsmLiveTypingInstalled) return;
  window.__tsmLiveTypingInstalled = true;
  if (!/Android/i.test(navigator.userAgent || "")) return;
  var ZWSP = "\\u200b";
  var flushing = false;
  function pending(el) { return (el.value || "").replace(/^\\u200b/, ""); }
  function flush(el) {
    if (flushing || window.__tsmLiveTyping === false) return;
    if (!pending(el)) return;
    flushing = true;
    try {
      var ev;
      try { ev = new InputEvent("input", { bubbles: true, inputType: "insertText", data: pending(el), isComposing: false }); }
      catch (e) { ev = new Event("input", { bubbles: true }); }
      el.dispatchEvent(ev);
      // TailRemote resets the field after sending; make sure it did.
      if (pending(el)) { el.value = ZWSP; try { el.setSelectionRange(1, 1); } catch (e) {} }
    } finally { flushing = false; }
  }
  document.addEventListener("input", function (e) {
    var el = e.target;
    if (!el || el.id !== "softKeyboard" || flushing) return;
    var composing = e.isComposing || e.inputType === "insertCompositionText";
    if (!composing) return;
    // A composing deletion (Backspace inside the word) has nothing new to send.
    if (e.inputType && e.inputType.indexOf("delete") === 0) return;
    flush(el);
  }, true);
})();
true;`;
