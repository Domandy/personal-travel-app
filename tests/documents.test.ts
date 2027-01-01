import { describe, expect, it } from "vitest";
import { fileNameFor, formatBytes, nameFromFile, sniffDocument } from "../shared/documents";
import { parseDocumentName } from "../worker/validate";

const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

describe("plan documents", () => {
  it("recognises PDFs and pictures by their contents", () => {
    expect(sniffDocument(bytes("%PDF-1.7\n"))).toBe("application/pdf");
    expect(sniffDocument(bytes("\r\n\r\n%PDF-1.4"))).toBe("application/pdf");
    expect(sniffDocument(bytes("\xff\xd8\xff\xe0"))).toBe("image/jpeg");
    expect(sniffDocument(bytes("\x89PNG\r\n\x1a\n"))).toBe("image/png");
    expect(sniffDocument(bytes("RIFF\x00\x00\x00\x00WEBPVP8 "))).toBe("image/webp");
  });

  it("refuses anything else, whatever it's called", () => {
    expect(sniffDocument(bytes("<html><script>alert(1)</script>"))).toBeNull();
    expect(sniffDocument(bytes('<svg xmlns="http://www.w3.org/2000/svg">'))).toBeNull();
    expect(sniffDocument(new Uint8Array())).toBeNull();
  });

  it("names documents after their file", () => {
    expect(nameFromFile("E-ticket QF1.PDF")).toBe("E-ticket QF1");
    expect(nameFromFile("v1.2 booking.jpeg")).toBe("v1.2 booking");
    expect(nameFromFile(".pdf")).toBe("Document");
    expect(nameFromFile(`${"a".repeat(300)}.pdf`)).toHaveLength(120);
  });

  it("saves files under a safe name with the right extension", () => {
    expect(fileNameFor({ name: "Dom/Out: 1", contentType: "application/pdf" })).toBe("Dom Out 1.pdf");
    expect(fileNameFor({ name: "???", contentType: "image/jpeg" })).toBe("Document.jpg");
  });

  it("shows sizes people can read", () => {
    expect(formatBytes(200)).toBe("1 KB");
    expect(formatBytes(240 * 1024)).toBe("240 KB");
    expect(formatBytes(1.44 * 1024 * 1024)).toBe("1.4 MB");
  });

  it("needs a name", () => {
    expect(parseDocumentName("  Boarding pass ")).toBe("Boarding pass");
    expect(() => parseDocumentName(" ")).toThrow();
    expect(() => parseDocumentName("x".repeat(121))).toThrow();
  });
});
