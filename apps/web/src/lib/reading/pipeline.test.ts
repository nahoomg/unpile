import { describe, expect, it } from "vitest";
import { ReadingError } from "./errors.ts";
import { classify, MAX_FILE_BYTES, validateFiles, type FileLike } from "./pipeline.ts";

const file = (name: string, type: string, size = 1000): FileLike => ({ name, type, size });

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (err) {
    if (err instanceof ReadingError) return err.code;
    throw err;
  }
  return "ok";
}

describe("AC2.4 reading limits", () => {
  it("AC2.4 rejects a file over 20 MiB", () => {
    expect(codeOf(() => classify(file("big.png", "image/png", MAX_FILE_BYTES + 1)))).toBe(
      "too_large",
    );
    expect(codeOf(() => classify(file("ok.png", "image/png", MAX_FILE_BYTES)))).toBe("ok");
  });

  it("AC2.4 rejects a .docx file", () => {
    expect(
      codeOf(() =>
        classify(
          file(
            "letter.docx",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          ),
        ),
      ),
    ).toBe("unsupported");
    expect(codeOf(() => classify(file("letter.docx", "")))).toBe("unsupported");
  });

  it("accepts PDFs and the image types, by type or extension", () => {
    expect(classify(file("a.pdf", "application/pdf"))).toBe("pdf");
    expect(classify(file("a.PDF", ""))).toBe("pdf");
    for (const type of ["image/jpeg", "image/png", "image/webp", "image/heic"]) {
      expect(classify(file("a", type))).toBe("image");
    }
    expect(classify(file("IMG_0001.HEIC", ""))).toBe("image");
  });

  it("allows one PDF, or up to 10 images", () => {
    expect(validateFiles([file("a.pdf", "application/pdf")])).toBe("pdf");
    expect(
      codeOf(() => validateFiles([file("a.pdf", "application/pdf"), file("b.png", "image/png")])),
    ).toBe("unsupported");
    const ten = Array.from({ length: 10 }, (_, i) => file(`${i}.jpg`, "image/jpeg"));
    expect(validateFiles(ten)).toBe("image");
    expect(codeOf(() => validateFiles([...ten, file("x.jpg", "image/jpeg")]))).toBe(
      "too_many_pages",
    );
    expect(codeOf(() => validateFiles([]))).toBe("unsupported");
  });
});
