import { describe, expect, it } from "vitest";
import { mapTitle, pickTrailer, rowsFromResults } from "../services/tmdb";

describe("mapTitle", () => {
  it("maps a movie", () => {
    const title = mapTitle({
      id: 1,
      title: "Heat",
      release_date: "1995-12-15",
      vote_average: 8.06,
      poster_path: "/heat.jpg",
      overview: "Cops and robbers.",
      genre_ids: [80, 18],
    }, "movie");
    expect(title).toMatchObject({ id: 1, type: "movie", title: "Heat", year: "1995", rating: 8.1 });
  });

  it("maps a series", () => {
    const title = mapTitle({ id: 2, name: "Dark", first_air_date: "2017-12-01", vote_average: 8.4 }, "tv");
    expect(title).toMatchObject({ type: "tv", title: "Dark", year: "2017" });
  });

  it("drops people and other media types from multi search", () => {
    expect(mapTitle({ id: 3, media_type: "person", name: "Someone" })).toBeNull();
    expect(mapTitle({ id: 4, media_type: "movie", title: "Film" })?.type).toBe("movie");
  });

  it("uses the fallback type when multi search omits media_type", () => {
    expect(mapTitle({ id: 5, name: "Show" }, "tv")?.type).toBe("tv");
    expect(mapTitle({ id: 6, name: "Show" })).toBeNull();
  });
});

describe("rowsFromResults", () => {
  const results = [
    { id: 1, title: "Good", poster_path: "/a.jpg" },
    { id: 2, title: "Adult", poster_path: "/b.jpg", adult: true },
    { id: 3, title: "No poster" },
  ];

  it("hides adult titles and titles without posters", () => {
    expect(rowsFromResults(results, "movie").map((item) => item.id)).toEqual([1]);
  });

  it("can keep posters-less results for search", () => {
    expect(rowsFromResults(results, "movie", { requirePoster: false }).map((item) => item.id)).toEqual([1, 3]);
  });
});

describe("pickTrailer", () => {
  const videos = [
    { key: "teaser", site: "YouTube", type: "Teaser", official: false },
    { key: "unofficial", site: "YouTube", type: "Trailer", official: false },
    { key: "official", site: "YouTube", type: "Trailer", official: true },
    { key: "vimeo", site: "Vimeo", type: "Trailer", official: true },
  ];

  it("prefers an official YouTube trailer", () => {
    expect(pickTrailer(videos)?.key).toBe("official");
  });

  it("falls back to any YouTube trailer, then teaser", () => {
    expect(pickTrailer(videos.slice(0, 2))?.key).toBe("unofficial");
    expect(pickTrailer([videos[0]!])?.key).toBe("teaser");
  });

  it("returns null when there is nothing playable", () => {
    expect(pickTrailer([])).toBeNull();
    expect(pickTrailer([videos[3]!])).toBeNull();
    expect(pickTrailer(undefined)).toBeNull();
  });
});
