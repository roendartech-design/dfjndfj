import type { Profile } from "../domain";
import { readJson, removeKey, writeJson } from "./local";

export const MAX_PROFILES = 5;
export const PROFILE_COLORS = ["#e50914", "#f5a623", "#1fa2a6", "#7c5cff", "#2f80ed"];

const PROFILES_KEY = "profiles";
const ACTIVE_KEY = "active-profile";

export function listProfiles(): Profile[] {
  return readJson<Profile[]>(PROFILES_KEY, []);
}

function saveProfiles(profiles: Profile[]): void {
  writeJson(PROFILES_KEY, profiles);
}

export function getActiveProfileId(): string | null {
  return readJson<string | null>(ACTIVE_KEY, null);
}

export function setActiveProfileId(id: string | null): void {
  if (id === null) removeKey(ACTIVE_KEY);
  else writeJson(ACTIVE_KEY, id);
}

export function getActiveProfile(): Profile | null {
  const id = getActiveProfileId();
  if (!id) return null;
  return listProfiles().find((profile) => profile.id === id) ?? null;
}

export function nextProfileColor(): string {
  const used = new Set(listProfiles().map((profile) => profile.color));
  return PROFILE_COLORS.find((color) => !used.has(color)) ?? PROFILE_COLORS[0];
}

export function createProfile(name: string, color: string): { ok: boolean; error?: string; profile?: Profile } {
  const trimmed = name.trim().slice(0, 24);
  if (!trimmed) return { ok: false, error: "Give the profile a name." };
  const profiles = listProfiles();
  if (profiles.length >= MAX_PROFILES) return { ok: false, error: `You can have ${MAX_PROFILES} profiles at most.` };

  const profile: Profile = {
    id: crypto.randomUUID(),
    name: trimmed,
    color,
    createdAt: Date.now(),
  };
  saveProfiles([...profiles, profile]);
  return { ok: true, profile };
}

export function updateProfile(id: string, patch: Partial<Pick<Profile, "name" | "color">>): void {
  const profiles = listProfiles().map((profile) => {
    if (profile.id !== id) return profile;
    const name = patch.name?.trim().slice(0, 24) || profile.name;
    return { ...profile, name, color: patch.color ?? profile.color };
  });
  saveProfiles(profiles);
}

export function deleteProfile(id: string): void {
  saveProfiles(listProfiles().filter((profile) => profile.id !== id));
  removeKey(`library:${id}`);
  if (getActiveProfileId() === id) setActiveProfileId(null);
}
