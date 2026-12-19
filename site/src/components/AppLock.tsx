import { useEffect, useState, type ReactNode } from "react";
import { useSettings } from "../app/SettingsProvider";
import { Brand } from "../components/Brand";
import { PinPad } from "../components/PinPad";
import { verifyPin } from "../storage/pin";

const UNLOCK_KEY = "maceflix:unlocked";

/**
 * Optional 4-digit app lock. The PIN is stored as a salted SHA-256 hash in
 * localStorage; this is a convenience lock for a shared device, not a
 * cryptographic vault.
 */
export function AppLock({ children }: { children: ReactNode }) {
  const { settings } = useSettings();
  const [unlocked, setUnlocked] = useState(() => sessionStorage.getItem(UNLOCK_KEY) === "1");
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);

  const locked = Boolean(settings.pin && settings.lockOnLoad && !unlocked);
  const coolingDown = cooldownUntil > Date.now();

  // Re-render when the cooldown expires so the keypad comes back.
  useEffect(() => {
    if (!cooldownUntil) return;
    const timer = window.setTimeout(() => setCooldownUntil(0), Math.max(0, cooldownUntil - Date.now()));
    return () => window.clearTimeout(timer);
  }, [cooldownUntil]);

  useEffect(() => {
    if (!locked) return;
    if (pin.length !== 4) return;
    let active = true;
    verifyPin(pin, settings.pin).then((ok) => {
      if (!active) return;
      if (ok) {
        sessionStorage.setItem(UNLOCK_KEY, "1");
        setUnlocked(true);
      } else {
        setError(true);
        setPin("");
        const nextAttempts = attempts + 1;
        setAttempts(nextAttempts);
        if (nextAttempts >= 5) {
          setCooldownUntil(Date.now() + 30_000);
          setAttempts(0);
        }
        window.setTimeout(() => setError(false), 600);
      }
    });
    return () => {
      active = false;
    };
  }, [pin, locked, settings.pin, attempts]);

  if (!locked) return children;

  return (
    <div className="lock-screen">
      <Brand />
      <h1>MaceFlix is locked</h1>
      <p className="muted">Enter your 4-digit PIN to continue.</p>
      {coolingDown ? (
        <p className="form-error">Too many attempts. Wait 30 seconds and try again.</p>
      ) : (
        <PinPad value={pin} onChange={setPin} error={error} />
      )}
    </div>
  );
}
