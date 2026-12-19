import { beforeEach, describe, expect, it } from "vitest";
import {
  createProfile,
  deleteProfile,
  getActiveProfileId,
  listProfiles,
  MAX_PROFILES,
  setActiveProfileId,
  updateProfile,
} from "../storage/profiles";

const store = new Map<string, string>();

Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear(),
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  },
});

beforeEach(() => {
  store.clear();
});

describe("local profiles", () => {
  it("creates up to five profiles and refuses a sixth", () => {
    for (let index = 0; index < MAX_PROFILES; index += 1) {
      expect(createProfile(`Profile ${index}`, "#e50914").ok).toBe(true);
    }
    const sixth = createProfile("One too many", "#2f80ed");
    expect(sixth.ok).toBe(false);
    expect(sixth.error).toMatch(/at most/i);
    expect(listProfiles()).toHaveLength(MAX_PROFILES);
  });

  it("trims names and rejects an empty one", () => {
    expect(createProfile("   ", "#e50914").ok).toBe(false);
    const created = createProfile("  Mace  ", "#e50914");
    expect(created.ok).toBe(true);
    expect(listProfiles()[0]?.name).toBe("Mace");
  });

  it("updates a profile without changing its identity", () => {
    const created = createProfile("Mace", "#e50914");
    const id = created.profile!.id;
    updateProfile(id, { name: "Mace Two", color: "#7c5cff" });
    expect(listProfiles()[0]).toMatchObject({ id, name: "Mace Two", color: "#7c5cff" });
  });

  it("removes a profile, its library and its active selection", () => {
    const created = createProfile("Mace", "#e50914");
    const id = created.profile!.id;
    setActiveProfileId(id);
    localStorage.setItem(`maceflix:library:${id}`, "{}");
    deleteProfile(id);
    expect(listProfiles()).toHaveLength(0);
    expect(getActiveProfileId()).toBeNull();
    expect(localStorage.getItem(`maceflix:library:${id}`)).toBeNull();
  });
});
