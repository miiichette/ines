/**
 * Click outside a window to close it, exactly like pressing Escape: the window's own `cancel` handler runs first (so it can
 * keep a draft or save), then it closes (its own `close` handler flushes and tidies up).
 * A press that starts inside the window and ends on the backdrop (selecting text and overshooting) does not count.
 */
export function backdropClose(node: HTMLDialogElement) {
  let downOnBackdrop = false;
  const down = (e: PointerEvent) => { downOnBackdrop = e.target === node; };
  const click = (e: MouseEvent) => {
    const hit = e.target === node && downOnBackdrop;
    downOnBackdrop = false;
    if (!hit) return;
    // a click on the window's own border or padding is inside it; only the backdrop reports the dialog itself outside its box
    const r = node.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return;
    const cancel = new Event('cancel', { cancelable: true });
    if (node.dispatchEvent(cancel) || !cancel.defaultPrevented) node.close();
  };
  node.addEventListener('pointerdown', down);
  node.addEventListener('click', click);
  return { destroy() { node.removeEventListener('pointerdown', down); node.removeEventListener('click', click); } };
}
