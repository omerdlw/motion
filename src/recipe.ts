import type { AnimateOptions } from "./animate.ts";
import { delayOf } from "./animate.ts";
import { enter, soften, validate, wireHover, wirePress } from "./behaviors.ts";
import { departed, dispose, layer, leave, type State } from "./stage.ts";
import { channels, type Value } from "./values.ts";

export type Look = {
  [property: string]: Value | readonly [Value, Value] | AnimateOptions | undefined;
  timing?: AnimateOptions;
};

export interface Moves {
  enter?: Look;
  exit?: Look;
  hover?: Look;
  press?: Look;
  rest?: AnimateOptions;
}

export interface Recipe extends Moves {
  parts?: Record<string, Moves>;
}

export interface Bound {
  enter(): void;
  exit(options?: { remove?: boolean }): Promise<void>;
  update(next: Recipe): void;
  detach(): void;
}

type Timed = (options?: AnimateOptions) => AnimateOptions;

/** Gives an element its place among those sharing the same moves, for a `delay` function. */
function staggered(all: [Element, Moves][], element: Element, moves: Moves) {
  const alike = all.filter(([, other]) => other === moves);
  const index = alike.findIndex(([other]) => other === element);
  return (given: AnimateOptions) => ({ ...given, delay: delayOf(given, index, alike.length) }) as AnimateOptions;
}

function split(look: Look): [State, AnimateOptions | undefined] {
  const { timing, ...state } = look;
  return [state as State, timing];
}

export function makeRecipe(timed: Timed) {
  return (
    definition: Recipe,
    { select = (name: string) => `[data-part="${name}"]` }: { select?: (name: string) => string } = {},
  ) => ({
    attach(root: Element, { enter: entering = true }: { enter?: boolean } = {}): Bound {
      const members = (): [Element, Moves][] => [
        [root, definition],
        ...Object.entries(definition.parts ?? {}).flatMap(([name, moves]) =>
          Array.from(root.querySelectorAll(select(name)), (part): [Element, Moves] => [part, moves]),
        ),
      ];

      function check() {
        for (const [element, moves] of members())
          for (const look of [moves.enter, moves.exit, moves.hover, moves.press]) {
            if (!look) continue;
            const [state, timing] = split(look);
            channels(element, state);
            for (const each of [timing, moves.rest]) if (each) validate(soften(timed(each)));
          }
      }
      check();

      const tokens: Record<"hover" | "press", WeakMap<Element, object>> = {
        hover: new WeakMap(),
        press: new WeakMap(),
      };

      function behaviour(kind: "hover" | "press", wire: typeof wireHover) {
        let active: [Element, object, AnimateOptions][] = [];
        let held = false;
        let unwire: (() => void) | null = null;
        const release = (keep: Set<Element>) => {
          for (const [element, token, rest] of active)
            if (!keep.has(element)) layer(element, token, kind, null, rest);
        };
        const on = () => {
          held = true;
          const all = members();
          const next = all.flatMap(([element, moves]) => {
            const look = moves[kind];
            if (!look) return [];
            const [state, timing] = split(look);
            let token = tokens[kind].get(element);
            if (!token) tokens[kind].set(element, (token = {}));
            const at = staggered(all, element, moves);
            layer(element, token, kind, state, at(soften(timed(timing))));
            return [[element, token, at(soften(timed(moves.rest ?? timing)))] as [Element, object, AnimateOptions]];
          });
          release(new Set(next.map(([element]) => element)));
          active = next;
        };
        const off = () => {
          held = false;
          release(new Set());
          active = [];
        };
        return {
          sync() {
            if (held) on();
            if (!unwire && members().some(([, moves]) => moves[kind])) unwire = wire(on, off, root);
          },
          stop() {
            unwire?.();
            unwire = null;
            off();
          },
        };
      }

      function arrive(only: (element: Element, moves: Moves) => boolean) {
        const all = members();
        for (const [element, moves] of all) {
          if (!only(element, moves)) continue;
          const [state, timing] = moves.enter ? split(moves.enter) : [{}, undefined];
          enter(element, state, staggered(all, element, moves)(timed(timing)));
        }
      }

      if (entering) arrive((_, moves) => Boolean(moves.enter));

      const behaviours = [behaviour("hover", wireHover), behaviour("press", wirePress)];
      for (const each of behaviours) each.sync();
      let turn = 0;

      return {
        enter() {
          turn += 1;
          arrive(departed);
        },
        async exit({ remove = true } = {}) {
          const mine = ++turn;
          const all = members();
          const going = all.filter(([, moves]) => moves.exit);
          const results = await Promise.all(
            going.map(([element, moves]) => {
              const [state, timing] = split(moves.exit!);
              return leave(element, state, staggered(all, element, moves)(timed(timing)));
            }),
          );
          if (!remove || mine !== turn || results.includes("returned")) return;
          root.remove();
          for (const [element] of going) dispose(element);
        },
        update(next: Recipe) {
          definition = next;
          check();
          for (const each of behaviours) each.sync();
        },
        detach() {
          for (const each of behaviours) each.stop();
        },
      };
    },
  });
}
