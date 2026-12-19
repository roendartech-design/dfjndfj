import { describe, expect, it } from "vitest";
import { availableServers } from "../player/servers";
import { canDownload } from "../storage/downloads";

describe("player servers", () => {
  it("lists the official trailer when one exists", () => {
    expect(availableServers({ hasTrailer: true, directUrl: null })).toEqual([
      { id: "trailer", label: "Official Trailer", kind: "trailer" },
    ]);
  });

  it("adds a licensed direct stream only when one is configured", () => {
    const servers = availableServers({ hasTrailer: true, directUrl: "https://cdn.example.com/film.mp4" });
    expect(servers.map((server) => server.id)).toEqual(["trailer", "direct"]);
  });

  it("never invents a source", () => {
    expect(availableServers({ hasTrailer: false, directUrl: null })).toEqual([]);
  });
});

describe("download authorization", () => {
  it("refuses non-HTTPS and unknown hosts", () => {
    expect(canDownload("http://archive.org/file.mp4")).toBe(false);
    expect(canDownload("https://not-authorized.example/file.mp4")).toBe(false);
    expect(canDownload("not a url")).toBe(false);
  });
});
