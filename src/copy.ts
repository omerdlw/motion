const canvases = (root: Element) =>
  [root, ...root.querySelectorAll("canvas")].filter((each) => each instanceof HTMLCanvasElement);

/** A deep copy that also shows what each canvas has drawn, which `cloneNode` leaves blank. */
export function copyOf(element: Element): HTMLElement {
  const node = element.cloneNode(true) as HTMLElement;
  const copies = canvases(node);
  canvases(element).forEach((canvas, i) => {
    if (canvas.width && canvas.height) copies[i]!.getContext("2d")?.drawImage(canvas, 0, 0);
  });
  return node;
}
