// Both the current and legacy tabletop handle ctrl-wheel as logarithmic zoom.
// Feed that existing camera control so a pinch never scales the page or HUD.
(() => {
  const fingers = new Map();
  let scene, distance, frame;
  let pinching = false;
  const options = { capture: true, passive: false };

  function span() {
    const [a, b] = fingers.values();
    return Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
  }

  function zoom() {
    frame = 0;
    if (fingers.size !== 2 || !scene.isConnected) return;
    const [a, b] = fingers.values();
    const next = span();
    if (next < 4) return;
    if (distance >= 4) {
      const delta = -100 * Math.log(next / distance);
      // Accumulate small movements between frames to survive camera rounding.
      if (Math.abs(delta) < 0.5) return;
      scene.dispatchEvent(new WheelEvent("wheel", {
        bubbles: true, cancelable: true, ctrlKey: true, deltaY: delta,
        clientX: (a.clientX + b.clientX) / 2,
        clientY: (a.clientY + b.clientY) / 2
      }));
    }
    distance = next;
  }

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    fingers.clear();
    scene = null;
    pinching = false;
  }

  window.addEventListener("pointerdown", event => {
    if (event.pointerType !== "touch") return;
    const board = event.target.closest("svg.scene");
    if (!board) return;
    if (event.isPrimary || board !== scene) reset();
    scene = board;
    fingers.set(event.pointerId, event);
    if (fingers.size < 2) return;

    event.preventDefault();
    event.stopPropagation();
    if (!pinching) {
      // Cancel the first finger's drag before it can move a token.
      const first = fingers.values().next().value;
      first.target.dispatchEvent(new PointerEvent("pointercancel", {
        bubbles: true, pointerId: first.pointerId, pointerType: "touch",
        isPrimary: true, clientX: first.clientX, clientY: first.clientY
      }));
    }
    pinching = true;
    if (fingers.size === 2) distance = span();
  }, options);

  window.addEventListener("pointermove", event => {
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, event);
    if (!pinching) return;
    event.preventDefault();
    event.stopPropagation();
    if (!frame && fingers.size === 2) frame = requestAnimationFrame(zoom);
  }, options);

  function finish(event) {
    if (!fingers.has(event.pointerId)) return;
    if (pinching && frame) {
      cancelAnimationFrame(frame);
      zoom();
    }
    fingers.delete(event.pointerId);
    if (pinching) event.stopPropagation();
    if (!fingers.size) reset();
    else if (fingers.size === 2) distance = span();
  }
  window.addEventListener("pointerup", finish, options);
  window.addEventListener("pointercancel", event => {
    if (event.isTrusted) finish(event);
  }, options);
  window.addEventListener("blur", reset);
  window.addEventListener("pagehide", reset);
})();
