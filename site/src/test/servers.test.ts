import { describe, expect, it } from "vitest";
import { AUTHORIZED_DIRECT_STREAMS, AUTHORIZED_DOWNLOAD_HOSTS, directStreamFor } from "../config/sources";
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

describe("licensed direct stream lookup", () => {
  it("prefers an episode, then a season, then the whole series", () => {
    AUTHORIZED_DIRECT_STREAMS["tv:900001"] = "https://cdn.example.com/series.mp4";
    AUTHORIZED_DIRECT_STREAMS["tv:900001:s2"] = "https://cdn.example.com/season.mp4";
    AUTHORIZED_DIRECT_STREAMS["tv:900001:s2:e4"] = "https://cdn.example.com/episode.mp4";
    try {
      expect(directStreamFor("tv", 900001, 2, 4)).toBe("https://cdn.example.com/episode.mp4");
      expect(directStreamFor("tv", 900001, 2, 5)).toBe("https://cdn.example.com/season.mp4");
      expect(directStreamFor("tv", 900001, 3, 1)).toBe("https://cdn.example.com/series.mp4");
      expect(directStreamFor("tv", 900002, 1, 1)).toBeNull();
    } finally {
      delete AUTHORIZED_DIRECT_STREAMS["tv:900001"];
      delete AUTHORIZED_DIRECT_STREAMS["tv:900001:s2"];
      delete AUTHORIZED_DIRECT_STREAMS["tv:900001:s2:e4"];
    }
  });
});

describe("download authorization", () => {
  it("refuses non-HTTPS and unknown hosts", () => {
    expect(canDownload("http://archive.org/file.mp4")).toBe(false);
    expect(canDownload("https://not-authorized.example/file.mp4")).toBe(false);
    expect(canDownload("not a url")).toBe(false);
  });

  it("accepts HTTPS files only from explicitly authorized hosts", () => {
    AUTHORIZED_DOWNLOAD_HOSTS.push("authorized.example");
    try {
      expect(canDownload("https://authorized.example/movie.mp4")).toBe(true);
      expect(canDownload("https://sub.authorized.example/movie.mp4")).toBe(false);
      expect(canDownload("http://authorized.example/movie.mp4")).toBe(false);
    } finally {
      AUTHORIZED_DOWNLOAD_HOSTS.pop();
    }
  });
});
