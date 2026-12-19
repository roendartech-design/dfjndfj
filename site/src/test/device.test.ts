import { describe, expect, it } from "vitest";
import { deviceKindFrom, resolveVideoFit } from "../lib/device";

describe("deviceKindFrom", () => {
  it("recognises phones and tablets", () => {
    expect(deviceKindFrom({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148" })).toBe(
      "phone",
    );
    expect(deviceKindFrom({ userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit Mobile Safari" })).toBe(
      "phone",
    );
    expect(deviceKindFrom({ userAgent: "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)" })).toBe("tablet");
    expect(deviceKindFrom({ userAgent: "Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit Safari" })).toBe(
      "tablet",
    );
  });

  it("recognises TVs and desktops", () => {
    expect(deviceKindFrom({ userAgent: "Mozilla/5.0 (SMART-TV; Linux; Tizen 7.0) AppleWebKit" })).toBe("tv");
    expect(deviceKindFrom({ userAgent: "Mozilla/5.0 (Web0S; Linux; LG Browser) AppleWebKit" })).toBe("tv");
    expect(deviceKindFrom({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari" })).toBe(
      "desktop",
    );
    expect(deviceKindFrom({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) Safari", maxTouchPoints: 0 })).toBe(
      "desktop",
    );
  });

  it("falls back to the viewport when the user agent says nothing useful", () => {
    expect(deviceKindFrom({ userAgent: "CustomClient/1.0", viewportWidth: 390 })).toBe("phone");
    expect(deviceKindFrom({ userAgent: "CustomClient/1.0", viewportWidth: 820 })).toBe("tablet");
    expect(deviceKindFrom({ userAgent: "CustomClient/1.0", viewportWidth: 1440 })).toBe("desktop");
    expect(deviceKindFrom({})).toBe("unknown");
  });
});

describe("resolveVideoFit", () => {
  it("fills phones and letterboxes other devices in auto mode", () => {
    expect(resolveVideoFit("auto", "phone")).toBe("cover");
    expect(resolveVideoFit("auto", "tablet")).toBe("contain");
    expect(resolveVideoFit("auto", "tv")).toBe("contain");
    expect(resolveVideoFit("auto", null)).toBe("contain");
  });

  it("respects an explicit preference", () => {
    expect(resolveVideoFit("contain", "phone")).toBe("contain");
    expect(resolveVideoFit("cover", "tv")).toBe("cover");
  });
});
