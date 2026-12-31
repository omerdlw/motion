export type Phase = "read" | "update" | "render";

export interface Clock {
  add(phase: Phase, task: (delta: number) => void): () => void;
}

const PHASES: readonly Phase[] = ["read", "update", "render"];
const LONGEST_FRAME = 1 / 20;

export function createClock(
  schedule: (tick: (now: number) => void) => number = (tick) => requestAnimationFrame(tick),
): Clock {
  const tasks: Record<Phase, Set<(delta: number) => void>> = {
    read: new Set(),
    update: new Set(),
    render: new Set(),
  };
  let last: number | null = null;
  let waiting = false;

  const busy = () => PHASES.some((phase) => tasks[phase].size > 0);

  function wake() {
    if (waiting) return;
    waiting = true;
    schedule(tick);
  }

  function tick(now: number) {
    const delta = last === null ? 0 : Math.min((now - last) / 1000, LONGEST_FRAME);
    last = now;
    for (const phase of PHASES)
      for (const task of [...tasks[phase]]) {
        if (!tasks[phase].has(task)) continue;
        try {
          task(delta);
        } catch (error) {
          queueMicrotask(() => {
            throw error;
          });
        }
      }
    waiting = false;
    if (busy()) wake();
    else last = null;
  }

  return {
    add(phase, task) {
      tasks[phase].add(task);
      wake();
      return () => {
        tasks[phase].delete(task);
      };
    },
  };
}

export const clock = createClock();

export const frame = (phase: Phase, task: (delta: number) => void): (() => void) =>
  clock.add(phase, task);
