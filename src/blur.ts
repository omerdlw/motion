const held = new WeakMap<Element, { value: number; animation: Animation }>();

export const heldBlur = (element: Element) => held.get(element)?.value ?? 0;

function drop(element: Element) {
  held.get(element)?.animation.cancel();
  held.delete(element);
}

export function blurFrames(element: Element, values: string[]): Keyframe[] {
  drop(element);
  const own = getComputedStyle(element).filter.replace(/ ?url\("#motion-blur-\d+"\)/g, "");
  const before = !own || own === "none" ? "" : `${own} `;
  return values.map((value) => ({ filter: `${before}blur(${value})` }));
}

export function holdBlur(element: Element, value: number) {
  drop(element);
  if (typeof element.animate !== "function") {
    (element as HTMLElement).style.filter = value > 0 ? `blur(${value}px)` : "";
    return;
  }
  if (!(value > 0)) return;
  const [frame] = blurFrames(element, [`${value}px`]);
  const animation = element.animate([frame!, frame!], { duration: 1, fill: "forwards" });
  animation.finish();
  held.set(element, { value, animation });
}
