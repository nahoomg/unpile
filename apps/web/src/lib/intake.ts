// Email intake on the device (SPEC §4.5, §6.5): turn on the private address, fetch and open
// sealed mail, turn attachments (or the body) into documents, then delete each message.

import {
  openMail,
  parseIntakeResponse,
  parseMailListResponse,
  parseStatusResponse,
} from "@unpile/core";
import type { Address } from "postal-mime";
import { ApiError, getConfig, signedFetch, signedJson } from "./api.ts";
import { getIdentity, getSettings, updateSettings } from "./db.ts";
import { processDocument, type FlowEnv, type FlowHooks } from "./flow.ts";
import { ensureIdentity } from "./identity.ts";
import { classify, MAX_FILE_BYTES, readFiles } from "./reading/pipeline.ts";
import { assembleText, textPage } from "./reading/text.ts";
import { saveDocument } from "./store.ts";
import { S } from "./strings.ts";
import type { DocumentRecord, EmailMeta } from "./types.ts";

export interface ParsedMail {
  meta: EmailMeta;
  /** PDF and image attachments of at most 20 MiB each. */
  attachments: File[];
  /** The text document, used only when there are no attachments. */
  body: string | null;
}

const BLOCKS = "p, div, br, li, tr, h1, h2, h3, h4, h5, h6";
const NOT_TEXT = "script, style, noscript, template, svg, math";

/**
 * HTML to text through an inert document: DOMParser never runs scripts or loads images, and
 * the document is never inserted into the page.
 */
export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const el of doc.body.querySelectorAll(NOT_TEXT)) el.remove();
  for (const el of doc.body.querySelectorAll(BLOCKS)) el.append("\n");
  return doc.body.textContent
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function formatAddress(address: Address | undefined): string {
  if (address === undefined) return "";
  const email = "address" in address && typeof address.address === "string" ? address.address : "";
  return address.name !== "" && email !== "" ? `${address.name} <${email}>` : address.name || email;
}

function isReadable(name: string, type: string, size: number): boolean {
  try {
    classify({ name, type, size });
    return size <= MAX_FILE_BYTES;
  } catch {
    return false;
  }
}

export async function parseMail(raw: Uint8Array): Promise<ParsedMail> {
  // Loaded on first use, to keep the first load small.
  const { default: PostalMime } = await import("postal-mime");
  const email = await PostalMime.parse(Uint8Array.from(raw));
  const meta: EmailMeta = {
    from: formatAddress(email.from),
    subject: email.subject ?? "",
    date: email.headers.find((h) => h.key === "date")?.value ?? email.date ?? "",
  };
  const attachments = email.attachments
    .map((a) => {
      const content =
        typeof a.content === "string"
          ? new TextEncoder().encode(a.content)
          : Uint8Array.from(new Uint8Array(a.content));
      return new File([content], a.filename ?? "attachment", { type: a.mimeType.toLowerCase() });
    })
    .filter((f) => isReadable(f.name, f.type, f.size));
  if (attachments.length > 0) return { meta, attachments, body: null };
  const text = email.text ?? (email.html === undefined ? "" : htmlToText(email.html));
  const body = `From: ${meta.from}\nSubject: ${meta.subject}\nDate: ${meta.date}\n\n${text.trim()}\n`;
  return { meta, attachments: [], body };
}

/** Turns one opened message into documents and items. */
export async function importMail(
  raw: Uint8Array,
  receivedAt: number,
  hooks: FlowHooks,
  env: FlowEnv,
): Promise<void> {
  const parsed = await parseMail(raw);
  const settings = await getSettings();
  if (parsed.attachments.length > 0) {
    for (const file of parsed.attachments) {
      const { doc, images } = await readFiles([file], {
        source: "email",
        langs: settings.ocrLangs,
        receivedAt,
        onProgress: () => undefined,
      });
      const withMeta: DocumentRecord = { ...doc, email: parsed.meta };
      await saveDocument(withMeta, images);
      await processDocument(withMeta, hooks, env);
    }
    return;
  }
  const pages = [textPage(parsed.body ?? "")];
  const { text, spans, truncated } = assembleText(pages);
  const doc: DocumentRecord = {
    id: crypto.randomUUID(),
    source: "email",
    receivedAt,
    name: parsed.meta.subject,
    pages,
    text,
    truncated,
    spans,
    hasImages: false,
    mode: null,
    email: parsed.meta,
    result: null,
  };
  await saveDocument(doc, []);
  await processDocument(doc, hooks, env);
}

/** The server side of checking mail, so tests can replace it. */
export interface MailApi {
  list: () => Promise<Array<{ id: string; receivedAt: number }>>;
  fetch: (id: string) => Promise<Uint8Array>;
  remove: (id: string) => Promise<void>;
}

export const mailApi: MailApi = {
  list: async () => (await signedJson("GET", "/api/mail", parseMailListResponse)).mail,
  fetch: async (id) =>
    new Uint8Array(
      await (await signedFetch("GET", `/api/mail/${encodeURIComponent(id)}`)).arrayBuffer(),
    ),
  remove: async (id) => {
    await signedFetch("DELETE", `/api/mail/${encodeURIComponent(id)}`);
  },
};

let lastCheck = 0;
let checking: Promise<number> | null = null;
export const AUTO_CHECK_EVERY_MS = 60_000;

/**
 * Imports every pending message, deleting each after import. A message that can't be imported
 * stays on the server and shows an error card. Returns the number imported.
 */
export function checkMail(
  hooks: FlowHooks,
  env: FlowEnv,
  opts: { auto?: boolean; api?: MailApi } = {},
): Promise<number> {
  if (opts.auto === true && env.now() - lastCheck < AUTO_CHECK_EVERY_MS) {
    return Promise.resolve(0);
  }
  checking ??= (async () => {
    lastCheck = env.now();
    const api = opts.api ?? mailApi;
    const identity = await getIdentity();
    if (identity?.registeredAt == null || (await getSettings()).intakeAddress === null) return 0;
    let imported = 0;
    const pending = await api.list();
    for (const [i, message] of pending.entries()) {
      hooks.progress(`${S.checkingMail} ${i + 1}/${pending.length}`, 0);
      try {
        const sealed = await api.fetch(message.id);
        const raw = await openMail(
          { privateKey: identity.hpkePrivate, publicKey: identity.hpkePublic },
          sealed,
        );
        await importMail(raw, message.receivedAt * 1000, hooks, env);
        await api.remove(message.id);
        imported++;
      } catch {
        hooks.failed({
          id: crypto.randomUUID(),
          files: [],
          source: "email",
          message: S.mailImportFailed,
          mailId: message.id,
        });
      }
    }
    if (imported > 0) hooks.changed();
    return imported;
  })().finally(() => {
    checking = null;
    hooks.progress(null, 0);
  });
  return checking;
}

/** Discards a message that couldn't be imported. */
export async function discardMail(mailId: string): Promise<void> {
  await mailApi.remove(mailId);
}

export class IntakeError extends Error {
  readonly reason: "not_configured" | "failed";

  constructor(reason: "not_configured" | "failed") {
    super(reason);
    this.reason = reason;
  }
}

/** Settings → Email address → Turn on. */
export async function turnOnIntake(): Promise<string> {
  const config = await getConfig();
  if (!config.intakeEnabled) throw new IntakeError("not_configured");
  await ensureIdentity();
  try {
    const { address } = await signedJson("POST", "/api/intake", parseIntakeResponse);
    await updateSettings({ intakeAddress: address });
    return address;
  } catch (err) {
    if (err instanceof ApiError && err.code === "misconfigured") {
      throw new IntakeError("not_configured");
    }
    throw new IntakeError("failed");
  }
}

/** Refreshes the stored address from the server (after a restore, or on another device). */
export async function refreshIntakeAddress(): Promise<string | null> {
  const identity = await getIdentity();
  if (identity?.registeredAt == null) return (await getSettings()).intakeAddress;
  const status = await signedJson("GET", "/api/status", parseStatusResponse);
  await updateSettings({ intakeAddress: status.intake.address });
  return status.intake.address;
}
