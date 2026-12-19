import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { MediaType } from "../services/types";

export interface PlayTarget {
  id: number;
  type: MediaType;
  title: string;
  poster: string | null;
  year: string;
  rating: number;
  trailerKey?: string | null;
  season?: number;
  episode?: number;
  episodeName?: string;
}

interface PlayerContextValue {
  target: PlayTarget | null;
  open: (target: PlayTarget) => void;
  close: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<PlayTarget | null>(null);
  const open = useCallback((next: PlayTarget) => setTarget(next), []);
  const close = useCallback(() => setTarget(null), []);
  const value = useMemo(() => ({ target, open, close }), [target, open, close]);
  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer(): PlayerContextValue {
  const context = useContext(PlayerContext);
  if (!context) throw new Error("usePlayer must be used inside PlayerProvider");
  return context;
}
