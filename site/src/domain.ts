import type { MediaType } from "./services/types";

export interface Profile {
  id: string;
  name: string;
  color: string;
  createdAt: number;
}

export interface SavedTitle {
  id: number;
  type: MediaType;
  title: string;
  poster: string | null;
  year: string;
  rating: number;
  addedAt: number;
}

export interface ContinueEntry extends SavedTitle {
  season?: number;
  episode?: number;
  episodeName?: string;
  /** 0..1 */
  progress: number;
  updatedAt: number;
}

export interface HistoryEntry {
  id: number;
  type: MediaType;
  title: string;
  season?: number;
  episode?: number;
  watchedAt: number;
}

export interface ProfileLibrary {
  myList: SavedTitle[];
  continueWatching: ContinueEntry[];
  watchAgain: SavedTitle[];
  history: HistoryEntry[];
  searches: string[];
}

export interface PinRecord {
  salt: string;
  hash: string;
}

export interface Settings {
  theme: "crimson" | "oled";
  pin: PinRecord | null;
  lockOnLoad: boolean;
  devtoolsDeterrents: boolean;
  deviceDetectionConsent: boolean;
  deviceKind: string | null;
  lastServer: string;
  autoplayNext: boolean;
  videoFit: "auto" | "cover" | "contain";
  reducedMotion: boolean;
}

export interface DownloadItem {
  id: string;
  title: string;
  poster: string | null;
  url: string;
  status: "queued" | "downloading" | "done" | "error";
  progress: number;
  sizeBytes: number | null;
  error?: string;
  createdAt: number;
  updatedAt: number;
}
