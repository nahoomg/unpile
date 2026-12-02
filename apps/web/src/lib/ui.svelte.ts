// App-wide reactive state shared by the screens.

import type { Failure, FlowHooks, Notice } from "./flow.ts";
import { syncReminders } from "./reminders.ts";

export const ui = $state({
  progress: null as { text: string; pct: number } | null,
  failures: [] as Failure[],
  notice: null as Notice | null,
  online: typeof navigator === "undefined" ? true : navigator.onLine,
  updateReady: false,
  /** The private forwarding address, when intake is on. */
  intakeAddress: null as string | null,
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
    void syncReminders().catch(() => undefined);
  },
  notice: (notice) => {
    ui.notice = notice;
  },
};

export function dropFailure(id: string): void {
  ui.failures = ui.failures.filter((f) => f.id !== id);
}

let reload: (() => void) | null = null;

export function setUpdateHandler(handler: () => void): void {
  reload = handler;
  ui.updateReady = true;
}

export function applyUpdate(): void {
  reload?.();
}
