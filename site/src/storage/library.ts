import type { ContinueEntry, HistoryEntry, ProfileLibrary, SavedTitle } from "../domain";
import type { MediaType } from "../services/types";
import { readJson, writeJson } from "./local";

const HISTORY_LIMIT = 100;
const CONTINUE_LIMIT = 20;
const SEARCH_LIMIT = 8;

export function emptyLibrary(): ProfileLibrary {
  return { myList: [], continueWatching: [], watchAgain: [], history: [], searches: [] };
}

function libraryKey(profileId: string): string {
  return `library:${profileId}`;
}

export function loadLibrary(profileId: string): ProfileLibrary {
  const stored = readJson<Partial<ProfileLibrary>>(libraryKey(profileId), {});
  return { ...emptyLibrary(), ...stored };
}

export function saveLibrary(profileId: string, library: ProfileLibrary): void {
  writeJson(libraryKey(profileId), library);
}

export function toSavedTitle(item: {
  id: number;
  type: MediaType;
  title: string;
  poster: string | null;
  year: string;
  rating: number;
}): SavedTitle {
  return {
    id: item.id,
    type: item.type,
    title: item.title,
    poster: item.poster,
    year: item.year,
    rating: item.rating,
    addedAt: Date.now(),
  };
}

export function isSaved(library: ProfileLibrary, type: MediaType, id: number): boolean {
  return library.myList.some((item) => item.type === type && item.id === id);
}

export function toggleSaved(library: ProfileLibrary, item: SavedTitle): ProfileLibrary {
  const exists = library.myList.some((saved) => saved.type === item.type && saved.id === item.id);
  return {
    ...library,
    myList: exists
      ? library.myList.filter((saved) => !(saved.type === item.type && saved.id === item.id))
      : [item, ...library.myList],
  };
}

export interface WatchInput {
  id: number;
  type: MediaType;
  title: string;
  poster: string | null;
  year: string;
  rating: number;
  season?: number;
  episode?: number;
  episodeName?: string;
  progress?: number;
}

export function recordWatch(library: ProfileLibrary, input: WatchInput): ProfileLibrary {
  const now = Date.now();
  const entry: ContinueEntry = {
    ...toSavedTitle(input),
    season: input.season,
    episode: input.episode,
    episodeName: input.episodeName,
    progress: input.progress ?? 0.08,
    updatedAt: now,
  };

  const historyEntry: HistoryEntry = {
    id: input.id,
    type: input.type,
    title: input.title,
    season: input.season,
    episode: input.episode,
    watchedAt: now,
  };

  const continueWatching = [
    entry,
    ...library.continueWatching.filter((item) => !(item.type === input.type && item.id === input.id)),
  ].slice(0, CONTINUE_LIMIT);

  return {
    ...library,
    continueWatching,
    watchAgain: library.watchAgain.filter((item) => !(item.type === input.type && item.id === input.id)),
    history: [historyEntry, ...library.history].slice(0, HISTORY_LIMIT),
  };
}

export function updateContinue(
  library: ProfileLibrary,
  type: MediaType,
  id: number,
  patch: Partial<Pick<ContinueEntry, "progress" | "season" | "episode" | "episodeName">>,
): ProfileLibrary {
  return {
    ...library,
    continueWatching: library.continueWatching.map((item) =>
      item.type === type && item.id === id ? { ...item, ...patch, updatedAt: Date.now() } : item,
    ),
  };
}

export function removeContinue(library: ProfileLibrary, type: MediaType, id: number): ProfileLibrary {
  return {
    ...library,
    continueWatching: library.continueWatching.filter((item) => !(item.type === type && item.id === id)),
  };
}

export function markFinished(library: ProfileLibrary, entry: SavedTitle): ProfileLibrary {
  const finished: SavedTitle = { ...entry, addedAt: Date.now() };
  return {
    ...library,
    continueWatching: library.continueWatching.filter((item) => !(item.type === entry.type && item.id === entry.id)),
    watchAgain: [
      finished,
      ...library.watchAgain.filter((item) => !(item.type === entry.type && item.id === entry.id)),
    ].slice(0, CONTINUE_LIMIT),
  };
}

export function addRecentSearch(library: ProfileLibrary, query: string): ProfileLibrary {
  const trimmed = query.trim();
  if (!trimmed) return library;
  return {
    ...library,
    searches: [trimmed, ...library.searches.filter((item) => item.toLowerCase() !== trimmed.toLowerCase())].slice(
      0,
      SEARCH_LIMIT,
    ),
  };
}

export function clearSearches(library: ProfileLibrary): ProfileLibrary {
  return { ...library, searches: [] };
}

export function clearHistory(library: ProfileLibrary): ProfileLibrary {
  return { ...library, history: [], continueWatching: [], watchAgain: [] };
}
