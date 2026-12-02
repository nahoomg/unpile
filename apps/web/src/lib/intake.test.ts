// @vitest-environment happy-dom
import {
  deriveKeyMaterial,
  deviceIdFromPublicKey,
  generateSecret,
  importDeviceKeys,
  recoveryCodeFromSecret,
  sealMail,
} from "@unpile/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import htmlOnly from "../../../../fixtures/mail/html-only.eml?raw";
import lakeside from "../../../../fixtures/mail/lakeside-invoice.eml?raw";
import { deleteDatabase, putIdentity, updateSettings } from "./db.ts";
import type { FlowEnv, FlowHooks } from "./flow.ts";
import { checkMail, htmlToText, parseMail, type MailApi } from "./intake.ts";

const bytes = (text: string) => new TextEncoder().encode(text);

beforeEach(async () => {
  await deleteDatabase();
});

describe("AC5.4 HTML-only mail", () => {
  it("AC5.4 becomes a text document with line breaks, through an inert document", async () => {
    const parsed = await parseMail(bytes(htmlOnly));
    expect(parsed.attachments).toEqual([]);
    expect(parsed.body).toBe(
      [
        "From: Harbor Dental <reminders@harbor-dental.example>",
        "Subject: Appointment reminder",
        "Date: Tue, 15 Dec 2026 10:00:00 +0000",
        "",
        "Dear Alex,",
        "This is a reminder of your dental check-up on 12 January 2027 at 10:30.",
        "Harbor Dental",
        "",
      ].join("\n"),
    );
  });

  it("AC5.4 never runs scripts or keeps markup", () => {
    const text = htmlToText(
      '<div>One<br>Two</div><script>window.__ran = 1</script><ul><li>A</li><li>B</li></ul><img src="https://tracker.invalid/x.gif">',
    );
    expect(text).toBe("One\nTwo\nA\nB");
    expect((window as unknown as { __ran?: number }).__ran).toBeUndefined();
  });
});

describe("attachments", () => {
  it("turns each PDF or image attachment into its own document", async () => {
    const parsed = await parseMail(bytes(lakeside));
    expect(parsed.body).toBeNull();
    expect(parsed.meta).toEqual({
      from: "Lakeside Internet <billing@lakeside.example>",
      subject: "Ihre Rechnung RE-2026-1207",
      date: "Mon, 07 Dec 2026 08:15:00 +0100",
    });
    expect(parsed.attachments.map((f) => [f.name, f.type])).toEqual([
      ["RE-2026-1207.pdf", "application/pdf"],
    ]);
    const head = new TextDecoder().decode(
      new Uint8Array(await (parsed.attachments[0] as File).arrayBuffer()).slice(0, 5),
    );
    expect(head).toBe("%PDF-");
  });
});

describe("checking mail", () => {
  async function registeredDevice() {
    const secret = generateSecret();
    const material = deriveKeyMaterial(secret);
    const keys = await importDeviceKeys(material);
    await putIdentity({
      recoveryCode: recoveryCodeFromSecret(secret),
      deviceId: deviceIdFromPublicKey(material.signPublic),
      signPrivate: keys.signPrivate,
      signPublic: material.signPublic,
      hpkePrivate: keys.hpkePrivate,
      hpkePublic: keys.hpkePublic,
      hpkePublicRaw: material.hpkePublic,
      backupKey: keys.backupKey,
      registeredAt: 1,
      codeSavedAt: null,
    });
    await updateSettings({ intakeAddress: "k7m2q9x4ta@in.unpile.test", privateMode: true });
    return material;
  }

  const hooks = (): FlowHooks & { failures: Array<{ mailId?: string }> } => {
    const failures: Array<{ mailId?: string }> = [];
    return {
      failures,
      progress: () => undefined,
      failed: (f) => {
        failures.push(f);
      },
      changed: () => undefined,
      notice: () => undefined,
    };
  };

  const env: FlowEnv = {
    extract: () => Promise.reject(new Error("not used")),
    ensureIdentity: () => Promise.resolve({}),
    removeReminder: () => Promise.resolve(),
    reminderIdsFor: () => Promise.resolve([]),
    persist: () => Promise.resolve(),
    now: () => Date.now(),
    online: () => true,
  };

  it("imports a message and deletes it; a failed import stays on the server", async () => {
    const material = await registeredDevice();
    const good = await sealMail(material.hpkePublic, bytes(htmlOnly));
    const removed: string[] = [];
    const api: MailApi = {
      list: () =>
        Promise.resolve([
          { id: "good", receivedAt: 1797757200 },
          { id: "broken", receivedAt: 1797757300 },
        ]),
      fetch: (id) => Promise.resolve(id === "good" ? good : new Uint8Array([1, 2, 3])),
      remove: vi.fn((id: string) => {
        removed.push(id);
        return Promise.resolve();
      }),
    };
    const h = hooks();
    expect(await checkMail(h, env, { api })).toBe(1);
    expect(removed).toEqual(["good"]);
    expect(h.failures).toMatchObject([{ mailId: "broken" }]);
  });
});
