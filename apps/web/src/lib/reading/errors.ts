// Reading errors (SPEC §6.1, §10.3). Each has its own message and creates nothing.

export type ReadingErrorCode =
  "too_large" | "too_many_pages" | "unsupported" | "cant_decode" | "cant_open_pdf" | "nothing_read";

export class ReadingError extends Error {
  readonly code: ReadingErrorCode;

  constructor(code: ReadingErrorCode) {
    super(code);
    this.code = code;
  }
}
