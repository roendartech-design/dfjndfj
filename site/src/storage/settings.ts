import type { Settings } from "../domain";
import { readJson, writeJson } from "./local";

const SETTINGS_KEY = "settings";

export const DEFAULT_SETTINGS: Settings = {
  theme: "crimson",
  pin: null,
  lockOnLoad: false,
  devtoolsDeterrents: true,
  deviceDetectionConsent: false,
  deviceKind: null,
  lastServer: "trailer",
  autoplayNext: true,
  videoFit: "auto",
  reducedMotion: false,
};

export function loadSettings(): Settings {
  return { ...DEFAULT_SETTINGS, ...readJson<Partial<Settings>>(SETTINGS_KEY, {}) };
}

export function saveSettings(settings: Settings): void {
  writeJson(SETTINGS_KEY, settings);
}
