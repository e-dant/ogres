// Return a cleanup function for the lifetime of the shortcut provider.
export function listenForPinch(onZoom) {
  const fingers = new Map();
  let scene, distance, frame;
  let pinching = false;
  let dragCancel;
  const options = { capture: true, passive: false };
  const cleanup = [];
  function listen(type, fn) {
    window.addEventListener(type, fn, options);
    cleanup.push(() => window.removeEventListener(type, fn, options));
  }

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
      // Invert the trackpad scale used by :camera/zoom-delta.
      const delta = -100 * Math.log(next / distance);
      // Accumulate small movements between frames to survive camera rounding.
      if (Math.abs(delta) < 0.5) return;
      onZoom((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2, delta);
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

  listen("pointerdown", event => {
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
      dragCancel = new PointerEvent("pointercancel", {
        bubbles: true, pointerId: first.pointerId, pointerType: "touch",
        isPrimary: true, clientX: first.clientX, clientY: first.clientY
      });
      first.target.dispatchEvent(dragCancel);
      dragCancel = null;
    }
    pinching = true;
    if (fingers.size === 2) distance = span();
  });

  listen("pointermove", event => {
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, event);
    if (!pinching) return;
    event.preventDefault();
    event.stopPropagation();
    if (!frame && fingers.size === 2) frame = requestAnimationFrame(zoom);
  });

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
  listen("pointerup", finish);
  listen("pointercancel", event => {
    if (event !== dragCancel) finish(event);
  });
  listen("blur", reset);
  listen("pagehide", reset);
  return () => {
    reset();
    cleanup.forEach(remove => remove());
  };
}
