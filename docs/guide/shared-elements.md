# Shared elements

Elements that share a `data-layout` name are treated as one: the new element starts where the previous one was.

```ts
import { layout } from "@omerdlw/motion/layout";

pill.dataset.layout = "pill";
layout(tabs, () => next.prepend(pill), { duration: 0.55, bounce: 0.25 });
```

## Attributes

| Attribute | Description |
|---|---|
| `data-layout` | Tracks a descendant that is not a direct child of the root |
| `data-layout="name"` | Shares a position between elements with the same name |

## React

In React, pass the name to the `layout` prop.

```tsx
<LayoutGroup>
  {tabs.map((tab) => (
    <button key={tab} onClick={() => setActive(tab)}>
      {tab === active && <m.i layout="pill" />}
      {tab}
    </button>
  ))}
</LayoutGroup>
```

## Behavior

- Both elements must be inside the same `layout` root or `LayoutGroup`.
- To move an element between two pages, use `data-carry` with [page transitions](page-transitions.md).
