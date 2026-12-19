import { describe, expect, it } from "vitest";
import { formatRating, formatRuntime, formatYear, seasonEpisodeLabel, truncate } from "../lib/format";

describe("format helpers", () => {
  it("formats runtimes", () => {
    expect(formatRuntime(136)).toBe("2h 16m");
    expect(formatRuntime(45)).toBe("45m");
    expect(formatRuntime(null)).toBe("");
    expect(formatRuntime(0)).toBe("");
  });

  it("formats years and ratings", () => {
    expect(formatYear("1999")).toBe("1999");
    expect(formatYear("0")).toBe("Coming soon");
    expect(formatYear("")).toBe("Coming soon");
    expect(formatRating(8.44)).toBe("8.4");
    expect(formatRating(0)).toBe("N/A");
  });

  it("labels seasons and episodes", () => {
    expect(seasonEpisodeLabel(2, 5)).toBe("S2 · E5");
    expect(seasonEpisodeLabel(undefined, 5)).toBe("");
  });

  it("truncates with an ellipsis", () => {
    expect(truncate("short", 10)).toBe("short");
    expect(truncate("a much longer sentence", 8)).toBe("a much…");
  });
});
