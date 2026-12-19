import { describe, expect, it } from "vitest";
import { createPinRecord, hashPin, isValidPin, verifyPin } from "../storage/pin";

describe("PIN storage", () => {
  it("accepts exactly four digits", () => {
    expect(isValidPin("1234")).toBe(true);
    expect(isValidPin("123")).toBe(false);
    expect(isValidPin("12345")).toBe(false);
    expect(isValidPin("12a4")).toBe(false);
  });

  it("never stores the PIN itself", async () => {
    const record = await createPinRecord("4321");
    expect(record.hash).not.toContain("4321");
    expect(record.salt).toHaveLength(32);
    expect(record.hash).toHaveLength(64);
  });

  it("verifies the right PIN and rejects the wrong one", async () => {
    const record = await createPinRecord("2468");
    await expect(verifyPin("2468", record)).resolves.toBe(true);
    await expect(verifyPin("1357", record)).resolves.toBe(false);
    await expect(verifyPin("2468", null)).resolves.toBe(true);
  });

  it("uses a random salt per record", async () => {
    const first = await createPinRecord("1111");
    const second = await createPinRecord("1111");
    expect(first.salt).not.toBe(second.salt);
    expect(first.hash).not.toBe(second.hash);
    expect(await hashPin("1111", first.salt)).toBe(first.hash);
  });
});
