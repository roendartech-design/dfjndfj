import { describe, expect, it } from "vitest";
import {
  addRecentSearch,
  clearHistory,
  emptyLibrary,
  isSaved,
  markFinished,
  recordWatch,
  removeContinue,
  toggleSaved,
  toSavedTitle,
  updateContinue,
} from "../storage/library";
import type { SavedTitle } from "../domain";

const movie = {
  id: 550,
  type: "movie" as const,
  title: "Fight Club",
  poster: "/poster.jpg",
  year: "1999",
  rating: 8.4,
};

const series = {
  id: 1399,
  type: "tv" as const,
  title: "Game of Thrones",
  poster: "/got.jpg",
  year: "2011",
  rating: 8.4,
};

describe("My List", () => {
  it("adds, reports and removes a saved title", () => {
    const item = toSavedTitle(movie);
    let library = emptyLibrary();
    expect(isSaved(library, "movie", 550)).toBe(false);

    library = toggleSaved(library, item);
    expect(isSaved(library, "movie", 550)).toBe(true);
    expect(library.myList).toHaveLength(1);

    library = toggleSaved(library, item);
    expect(isSaved(library, "movie", 550)).toBe(false);
    expect(library.myList).toHaveLength(0);
  });

  it("keeps movies and series with the same id apart", () => {
    let library = emptyLibrary();
    library = toggleSaved(library, toSavedTitle(movie));
    library = toggleSaved(library, toSavedTitle({ ...series, id: 550 }));
    expect(library.myList).toHaveLength(2);
  });
});

describe("Continue watching", () => {
  it("records a watch and keeps one row per title", () => {
    let library = emptyLibrary();
    library = recordWatch(library, movie);
    library = recordWatch(library, { ...movie, season: undefined, episode: undefined });
    expect(library.continueWatching).toHaveLength(1);
    expect(library.history).toHaveLength(2);
  });

  it("stores the last episode for a series", () => {
    let library = emptyLibrary();
    library = recordWatch(library, { ...series, season: 2, episode: 5, episodeName: "The Ghost of Harrenhal" });
    expect(library.continueWatching[0]?.season).toBe(2);
    expect(library.continueWatching[0]?.episode).toBe(5);
  });

  it("updates progress and can be removed", () => {
    let library = recordWatch(emptyLibrary(), movie);
    library = updateContinue(library, "movie", 550, { progress: 0.62 });
    expect(library.continueWatching[0]?.progress).toBe(0.62);
    library = removeContinue(library, "movie", 550);
    expect(library.continueWatching).toHaveLength(0);
  });

  it("moves a finished title to Watch Again", () => {
    let library = recordWatch(emptyLibrary(), movie);
    const entry: SavedTitle = toSavedTitle(movie);
    library = markFinished(library, entry);
    expect(library.continueWatching).toHaveLength(0);
    expect(library.watchAgain).toHaveLength(1);
  });

  it("clears history but keeps My List", () => {
    let library = recordWatch(emptyLibrary(), movie);
    library = toggleSaved(library, toSavedTitle(series));
    library = clearHistory(library);
    expect(library.history).toHaveLength(0);
    expect(library.continueWatching).toHaveLength(0);
    expect(library.myList).toHaveLength(1);
  });
});

describe("Recent searches", () => {
  it("dedupes case-insensitively and caps at 8", () => {
    let library = emptyLibrary();
    for (let index = 0; index < 10; index += 1) library = addRecentSearch(library, `query ${index}`);
    library = addRecentSearch(library, "QUERY 9");
    expect(library.searches).toHaveLength(8);
    expect(library.searches[0]).toBe("QUERY 9");
    expect(library.searches.filter((entry) => entry.toLowerCase() === "query 9")).toHaveLength(1);
  });
});
