import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { ProfileLibrary, SavedTitle } from "../domain";
import type { MediaType } from "../services/types";
import {
  addRecentSearch,
  clearHistory,
  clearSearches,
  emptyLibrary,
  isSaved,
  loadLibrary,
  markFinished,
  recordWatch,
  removeContinue,
  saveLibrary,
  toggleSaved,
  updateContinue,
  type WatchInput,
} from "../storage/library";
import { useProfiles } from "./ProfileProvider";

interface LibraryContextValue {
  library: ProfileLibrary;
  ready: boolean;
  inMyList: (type: MediaType, id: number) => boolean;
  toggleMyList: (item: Parameters<typeof toggleSaved>[1]) => boolean;
  recordWatch: (input: WatchInput) => void;
  setProgress: (type: MediaType, id: number, progress: number) => void;
  setEpisode: (type: MediaType, id: number, season: number, episode: number, episodeName?: string) => void;
  removeFromContinue: (type: MediaType, id: number) => void;
  finish: (entry: SavedTitle) => void;
  rememberSearch: (query: string) => void;
  clearSearchHistory: () => void;
  clearWatchHistory: () => void;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const { activeProfile } = useProfiles();
  const [library, setLibrary] = useState<ProfileLibrary>(emptyLibrary());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!activeProfile) {
      setLibrary(emptyLibrary());
      setReady(false);
      return;
    }
    setLibrary(loadLibrary(activeProfile.id));
    setReady(true);
  }, [activeProfile]);

  const commit = useCallback(
    (next: ProfileLibrary) => {
      if (!activeProfile) return;
      setLibrary(next);
      saveLibrary(activeProfile.id, next);
    },
    [activeProfile],
  );

  const inMyList = useCallback(
    (type: MediaType, id: number) => isSaved(library, type, id),
    [library],
  );

  const toggleMyList = useCallback(
    (item: SavedTitle) => {
      const next = toggleSaved(library, item);
      commit(next);
      return isSaved(next, item.type, item.id);
    },
    [library, commit],
  );

  const recordWatchAction = useCallback(
    (input: WatchInput) => commit(recordWatch(library, input)),
    [library, commit],
  );

  const setProgress = useCallback(
    (type: MediaType, id: number, progress: number) =>
      commit(updateContinue(library, type, id, { progress: Math.max(0.02, Math.min(0.98, progress)) })),
    [library, commit],
  );

  const setEpisode = useCallback(
    (type: MediaType, id: number, season: number, episode: number, episodeName?: string) =>
      commit(updateContinue(library, type, id, { season, episode, episodeName })),
    [library, commit],
  );

  const removeFromContinue = useCallback(
    (type: MediaType, id: number) => commit(removeContinue(library, type, id)),
    [library, commit],
  );

  const finish = useCallback((entry: SavedTitle) => commit(markFinished(library, entry)), [library, commit]);

  const rememberSearch = useCallback(
    (query: string) => commit(addRecentSearch(library, query)),
    [library, commit],
  );

  const clearSearchHistory = useCallback(() => commit(clearSearches(library)), [library, commit]);
  const clearWatchHistory = useCallback(() => commit(clearHistory(library)), [library, commit]);

  const value = useMemo(
    () => ({
      library,
      ready,
      inMyList,
      toggleMyList,
      recordWatch: recordWatchAction,
      setProgress,
      setEpisode,
      removeFromContinue,
      finish,
      rememberSearch,
      clearSearchHistory,
      clearWatchHistory,
    }),
    [
      library,
      ready,
      inMyList,
      toggleMyList,
      recordWatchAction,
      setProgress,
      setEpisode,
      removeFromContinue,
      finish,
      rememberSearch,
      clearSearchHistory,
      clearWatchHistory,
    ],
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): LibraryContextValue {
  const context = useContext(LibraryContext);
  if (!context) throw new Error("useLibrary must be used inside LibraryProvider");
  return context;
}
