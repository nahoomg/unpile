// App-wide reactive state shared by the screens.

import type { Failure, FlowHooks } from "./flow.ts";

export const ui = $state({
  progress: null as { text: string; pct: number } | null,
  failures: [] as Failure[],
  /** Bumped whenever stored documents or items change. */
  version: 0,
});

export const hooks: FlowHooks = {
  progress: (text, pct) => {
    ui.progress = text === null ? null : { text, pct };
  },
  failed: (failure) => {
    ui.failures = [...ui.failures, failure];
  },
  changed: () => {
    ui.version++;
  },
};

export function dropFailure(id: string): void {
  ui.failures = ui.failures.filter((f) => f.id !== id);
}
