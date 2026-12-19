import { useEffect, useState, type ReactNode } from "react";
import { Brand } from "../components/Brand";
import { Spinner } from "../components/States";
import { checkAccountSession, getGateStatus, loginWithAccount, type GateStatus } from "../lib/gate";

const GATE_CACHE_KEY = "maceflix:gate-cache";
const GATE_CACHE_TTL = 1000 * 60 * 60 * 6;
const RECHECK_MS = 1000 * 60 * 60;

function readGateCache(): GateStatus | null {
  try {
    const raw = localStorage.getItem(GATE_CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw) as GateStatus & { at?: number };
    if (!cached.at || Date.now() - cached.at > GATE_CACHE_TTL) return null;
    return { enabled: Boolean(cached.enabled), unlocked: Boolean(cached.unlocked) };
  } catch {
    return null;
  }
}

function writeGateCache(status: GateStatus): void {
  try {
    localStorage.setItem(GATE_CACHE_KEY, JSON.stringify({ ...status, at: Date.now() }));
  } catch {
    /* storage can be blocked */
  }
}

function clearGateCache(): void {
  try {
    localStorage.removeItem(GATE_CACHE_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Optional access gate. Visitors sign in with the username and password
 * created by the MaceFlix account tool; the check happens in the license
 * Netlify Function and the browser only ever receives a signed cookie.
 */
export function SiteGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<GateStatus | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [checkFailed, setCheckFailed] = useState(false);

  useEffect(() => {
    let active = true;
    getGateStatus()
      .then((result) => {
        if (!active) return;
        writeGateCache(result);
        setStatus(result);
        setCheckFailed(false);
      })
      .catch(() => {
        if (!active) return;
        // Offline / function outage: allow only a recently verified state.
        const cached = readGateCache();
        if (cached && (!cached.enabled || cached.unlocked)) {
          setStatus(cached);
          setCheckFailed(false);
          return;
        }
        // Otherwise fail closed rather than revealing the app.
        setStatus({ enabled: true, unlocked: false });
        setCheckFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Re-check while the app is open so an expired account locks it again.
  useEffect(() => {
    if (!status?.unlocked) return;
    const timer = window.setInterval(() => {
      void getGateStatus()
        .then((result) => {
          writeGateCache(result);
          setStatus(result);
          if (!result.unlocked) clearGateCache();
        })
        .catch(() => {
          /* keep the last known state while offline */
        });
    }, RECHECK_MS);
    return () => window.clearInterval(timer);
  }, [status?.unlocked]);

  // A revoked or expired account must not stay signed in from the cache.
  useEffect(() => {
    let timer: number | undefined;
    const verify = () => {
      let raw: string | null = null;
      try {
        raw = localStorage.getItem("maceflix:account");
      } catch {
        raw = null;
      }
      if (!raw) return;
      try {
        const saved = JSON.parse(raw) as { username?: string; session?: string };
        if (!saved.username || !saved.session) return;
        void checkAccountSession(saved.username, saved.session).then((valid) => {
          if (valid) return;
          try {
            localStorage.removeItem("maceflix:account");
            localStorage.removeItem(GATE_CACHE_KEY);
          } catch {
            /* storage blocked */
          }
          setStatus({ enabled: true, unlocked: false });
        });
      } catch {
        /* malformed cache */
      }
    };
    verify();
    timer = window.setInterval(verify, 60_000);
    return () => {
      if (timer) window.clearInterval(timer);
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

  if (checkFailed) {
    return (
      <div className="lock-screen">
        <Brand />
        <h1>Access check unavailable</h1>
        <p className="muted">
          MaceFlix could not verify the site lock, so it is staying closed for safety. Check your connection and
          try again.
        </p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    );
  }

  if (!status.enabled || status.unlocked) return children;

  const canSubmit = username.trim().length > 0 && password.length > 0;

  const submit = async () => {
    if (!canSubmit || busy) return;
    setBusy(true);
    setError(null);
    const result = await loginWithAccount(username, password);
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? "Wrong username or password.");
      return;
    }
    if (result.session) {
      try {
        localStorage.setItem(
          "maceflix:account",
          JSON.stringify({ username: result.username ?? username, session: result.session })
        );
      } catch {
        /* storage blocked */
      }
    }
    const next: GateStatus = { enabled: true, unlocked: true };
    writeGateCache(next);
    setStatus(next);
  };

  return (
    <div className="lock-screen">
      <Brand />
      <h1>Sign in</h1>
      <p className="muted">Use the account details sent to your email.</p>
      <form
        className="gate-form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label className="field">
          <span>Username</span>
          <input
            type="text"
            value={username}
            autoFocus
            autoCapitalize="none"
            autoComplete="username"
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Your username"
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            value={password}
            autoComplete="current-password"
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Your password"
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy || !canSubmit}>
          {busy ? "Checking…" : "Sign in"}
        </button>
      </form>
      <p style={{ marginTop: 14, fontSize: 12 }}>
        <a href="/admin" style={{ color: "inherit", opacity: 0.7 }}>
          Admin panel
        </a>
      </p>
    </div>
  );
}
