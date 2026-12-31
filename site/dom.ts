export type Values = Record<string, number | string>;

export type Control =
  | { type: "range"; key: string; label: string; min: number; max: number; step: number; unit?: string; value: number }
  | { type: "choice"; key: string; label: string; options: string[]; value: string };

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & { class?: string } = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const { class: name, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  if (name) node.className = name;
  node.append(...children);
  return node;
}
