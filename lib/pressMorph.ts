const HOLD_MS = 200;

/** Keeps .btn-morph pressed long enough for the shape to finish changing, even on a quick tap. */
export function watchPressMorph(): () => void {
  let pressed: Element | null = null;
  let since = 0;

  function down(e: PointerEvent) {
    const button = (e.target as Element).closest("button.btn-morph:not(:disabled)");
    if (!button) return;
    pressed = button;
    since = Date.now();
    button.classList.add("is-pressed");
  }

  function up() {
    const button = pressed;
    if (!button) return;
    pressed = null;
    setTimeout(() => button.classList.remove("is-pressed"), Math.max(0, HOLD_MS - (Date.now() - since)));
  }

  document.addEventListener("pointerdown", down);
  document.addEventListener("pointerup", up);
  document.addEventListener("pointercancel", up);
  return () => {
    document.removeEventListener("pointerdown", down);
    document.removeEventListener("pointerup", up);
    document.removeEventListener("pointercancel", up);
  };
}
