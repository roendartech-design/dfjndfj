import { useEffect, useState, type ReactNode } from "react";
import { Brand } from "../components/Brand";
import { Spinner } from "../components/States";
import { getGateStatus, unlockWithPassword, type GateStatus } from "../lib/integrations";

/**
 * Optional SITE_PASSWORD gate. The password check happens in a Netlify
 * Function; the browser only ever receives a signed cookie.
 */
export function SiteGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<GateStatus | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getGateStatus()
      .then((result) => {
        if (active) setStatus(result);
      })
      .catch(() => {
        // If the function is unavailable (e.g. plain static hosting), stay open.
        if (active) setStatus({ enabled: false, unlocked: true });
      });
    return () => {
      active = false;
    };
  }, []);

  if (!status) {
    return (
      <div className="boot-splash">
        <Brand />
        <Spinner label="Starting MaceFlix" />
      </div>
    );
  }

  if (!status.enabled || status.unlocked) return children;

  const submit = async () => {
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      const ok = await unlockWithPassword(password);
      if (ok) setStatus({ enabled: true, unlocked: true });
      else setError("That password is not right.");
    } catch {
      setError("Could not check the password. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="lock-screen">
      <Brand />
      <h1>Private preview</h1>
      <p className="muted">MaceFlix is currently shared with invited people only.</p>
      <form
        className="gate-form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label className="field">
          <span>Access password</span>
          <input
            type="password"
            value={password}
            autoFocus
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter password"
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy || !password}>
          {busy ? "Checking…" : "Unlock"}
        </button>
      </form>
    </div>
  );
}
