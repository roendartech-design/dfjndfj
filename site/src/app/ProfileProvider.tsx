import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { Profile } from "../domain";
import {
  createProfile as createProfileStorage,
  deleteProfile as deleteProfileStorage,
  getActiveProfileId,
  listProfiles,
  setActiveProfileId,
  updateProfile as updateProfileStorage,
} from "../storage/profiles";

interface ProfileContextValue {
  profiles: Profile[];
  activeProfile: Profile | null;
  selectProfile: (id: string) => void;
  createProfile: (name: string, color: string) => { ok: boolean; error?: string };
  updateProfile: (id: string, patch: { name?: string; color?: string }) => void;
  deleteProfile: (id: string) => void;
  signOut: () => void;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profiles, setProfiles] = useState<Profile[]>(() => listProfiles());
  const [activeId, setActiveId] = useState<string | null>(() => getActiveProfileId());

  const activeProfile = useMemo(
    () => profiles.find((profile) => profile.id === activeId) ?? null,
    [profiles, activeId],
  );

  const selectProfile = useCallback((id: string) => {
    setActiveProfileId(id);
    setActiveId(id);
  }, []);

  const createProfile = useCallback((name: string, color: string) => {
    const result = createProfileStorage(name, color);
    if (result.ok) setProfiles(listProfiles());
    return { ok: result.ok, error: result.error };
  }, []);

  const updateProfile = useCallback((id: string, patch: { name?: string; color?: string }) => {
    updateProfileStorage(id, patch);
    setProfiles(listProfiles());
  }, []);

  const deleteProfile = useCallback(
    (id: string) => {
      deleteProfileStorage(id);
      setProfiles(listProfiles());
      if (id === activeId) setActiveId(null);
    },
    [activeId],
  );

  const signOut = useCallback(() => {
    setActiveProfileId(null);
    setActiveId(null);
  }, []);

  const value = useMemo(
    () => ({ profiles, activeProfile, selectProfile, createProfile, updateProfile, deleteProfile, signOut }),
    [profiles, activeProfile, selectProfile, createProfile, updateProfile, deleteProfile, signOut],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfiles(): ProfileContextValue {
  const context = useContext(ProfileContext);
  if (!context) throw new Error("useProfiles must be used inside ProfileProvider");
  return context;
}
