import { useCallback, useEffect, useState } from "react";

interface AdminLicense {
  key: string;
  plan?: string;
  expiry?: number;
  hwid?: string;
  username?: string;
  email?: string;
  status?: string;
  state?: string;
  lastIp?: string;
  shared?: boolean;
}

async function callLicense(body: Record<string, unknown>, token: string): Promise<any> {
  const response = await fetch("/api/license", {
    method: "POST",
    headers: { "content-type": "application/json", "x-admin-token": token },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

const TOKEN_KEY = "maceflix:admin-token";

export function AdminPage() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || "");
  const [licenses, setLicenses] = useState<AdminLicense[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [amount, setAmount] = useState("1");
  const [plan, setPlan] = useState("standard");
  const [days, setDays] = useState("30");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [accountKey, setAccountKey] = useState("");
  const [emailTo, setEmailTo] = useState("");
  const [emailKey, setEmailKey] = useState("");
  const [platform, setPlatform] = useState("site");

  const load = useCallback(async (authToken: string) => {
    if (!authToken) return;
    setBusy(true);
    setError(null);
    try {
      const data = await callLicense({ action: "admin_list" }, authToken);
      setLicenses(Array.isArray(data.licenses) ? data.licenses : []);
      localStorage.setItem(TOKEN_KEY, authToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load licenses.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (token) void load(token);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async (body: Record<string, unknown>, okText: string) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await callLicense(body, token);
      setMessage(okText);
      await load(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  const makeLogin = async (sendEmail: boolean) => {
    if (!token || !username.trim() || password.length < 6) return;
    if (sendEmail && !emailTo.trim()) {
      setError("Enter the email address first.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const account = await callLicense(
        {
          action: "admin_create_account",
          username: username.trim(),
          password,
          key: accountKey || undefined,
          durationDays: days,
          plan,
          email: emailTo.trim() || undefined,
        },
        token,
      );
      if (sendEmail) {
        await callLicense(
          {
            action: "admin_email",
            to: emailTo.trim(),
            key: account.key,
            username: username.trim(),
            password,
            build: platform,
          },
          token,
        );
        setMessage(`Login created and sent to ${emailTo.trim()} (${platform}).`);
      } else {
        setMessage(`Login created: ${username} / ${password}`);
      }
      await load(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the login.");
    } finally {
      setBusy(false);
    }
  };

  const fmt = (ts?: number) => (ts ? new Date(ts * 1000).toLocaleString() : "Lifetime");

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Copied to clipboard.");
    } catch {
      setError("Copy failed - select the text manually.");
    }
  };

  return (
    <div style={{ maxWidth: 980, margin: "0 auto", padding: "24px 16px 60px" }}>
      <h1 style={{ marginBottom: 6 }}>MaceFlix Admin</h1>
      <p className="muted" style={{ marginBottom: 18 }}>
        Manage the licenses and accounts used by the site and the app.
      </p>

      <div className="card" style={{ marginBottom: 18 }}>
        <label className="field">
          <span>Admin token</span>
          <input
            type="password"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            placeholder="ADMIN_PASSWORD"
          />
        </label>
        <button type="button" className="btn btn-primary" disabled={!token || busy} onClick={() => void load(token)}>
          {busy ? "Working…" : "Load licenses"}
        </button>
      </div>

      {message && <p style={{ color: "#46d68b" }}>{message}</p>}
      {error && <p className="form-error">{error}</p>}

      <div className="card" style={{ marginBottom: 18 }}>
        <h2>Create licenses</h2>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
          <label className="field" style={{ width: 90 }}>
            <span>Amount</span>
            <input value={amount} onChange={(event) => setAmount(event.target.value)} />
          </label>
          <label className="field" style={{ width: 160 }}>
            <span>Plan</span>
            <input value={plan} onChange={(event) => setPlan(event.target.value)} />
          </label>
          <label className="field" style={{ width: 120 }}>
            <span>Days (0 = lifetime)</span>
            <input value={days} onChange={(event) => setDays(event.target.value)} />
          </label>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!token || busy}
            onClick={() =>
              void run({ action: "admin_create", amount, plan, durationDays: days }, "Licenses created.")
            }
          >
            Create
          </button>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 18 }}>
        <h2>Trial key maker</h2>
        <p className="muted" style={{ margin: "4px 0 10px", fontSize: 12 }}>
          One shared key everyone can use, until it expires. Max 3 days.
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
          <label className="field" style={{ width: 140 }}>
            <span>Days (1-3)</span>
            <input value={days} onChange={(event) => setDays(event.target.value)} />
          </label>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!token || busy}
            onClick={() =>
              void run(
                {
                  action: "admin_create",
                  amount: 1,
                  plan: "Trial",
                  durationDays: Math.max(1, Math.min(3, parseInt(days, 10) || 1)),
                  shared: true
                },
                "Trial key created."
              )
            }
          >
            Create trial key
          </button>
        </div>
      </div>

      <div className="card" id="login-maker" style={{ marginBottom: 18 }}>
        <h2>Make login</h2>
        <p className="muted" style={{ margin: "4px 0 10px", fontSize: 12 }}>
          Creates a username/password for a license. The same login works on the site and the
          Android app.
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
          <label className="field" style={{ width: 160 }}>
            <span>Username</span>
            <input value={username} onChange={(event) => setUsername(event.target.value)} />
          </label>
          <label className="field" style={{ width: 160 }}>
            <span>Password</span>
            <input value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          <label className="field" style={{ width: 230 }}>
            <span>License key (optional)</span>
            <input value={accountKey} onChange={(event) => setAccountKey(event.target.value)} />
          </label>
          <label className="field" style={{ width: 220 }}>
            <span>Email to</span>
            <input value={emailTo} onChange={(event) => setEmailTo(event.target.value)} />
          </label>
          <label className="field" style={{ width: 150 }}>
            <span>Send for</span>
            <select value={platform} onChange={(event) => setPlatform(event.target.value)}>
              <option value="site">Site</option>
              <option value="android">Android</option>
              <option value="android-tv">Android TV</option>
              <option value="iphone">iPhone / iPad</option>
            </select>
          </label>
          <label className="field" style={{ width: 110 }}>
            <span>Days</span>
            <input value={days} onChange={(event) => setDays(event.target.value)} />
          </label>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!token || busy || !username || password.length < 6}
            onClick={() => void makeLogin(false)}
          >
            Create login
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!token || busy || !username || password.length < 6 || !emailTo}
            onClick={() => void makeLogin(true)}
          >
            Create login + email
          </button>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 18 }}>
        <h2>Email a build</h2>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
          <label className="field" style={{ width: 220 }}>
            <span>To (email)</span>
            <input value={emailTo} onChange={(event) => setEmailTo(event.target.value)} />
          </label>
          <label className="field" style={{ width: 230 }}>
            <span>License key or username</span>
            <input value={emailKey} onChange={(event) => setEmailKey(event.target.value)} />
          </label>
          <label className="field" style={{ width: 150 }}>
            <span>Send for</span>
            <select value={platform} onChange={(event) => setPlatform(event.target.value)}>
              <option value="site">Site</option>
              <option value="android">Android</option>
              <option value="android-tv">Android TV</option>
              <option value="iphone">iPhone / iPad</option>
            </select>
          </label>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!token || busy || !emailTo || !emailKey}
            onClick={() =>
              void run(
                {
                  action: "admin_email",
                  to: emailTo,
                  key: emailKey,
                  username: emailKey,
                  password,
                  build: platform,
                },
                "Email sent.",
              )
            }
          >
            Send email
          </button>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <h2 style={{ margin: 0 }}>Licenses ({licenses.length})</h2>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={licenses.length === 0}
          onClick={() => void copy(licenses.map((license) => license.key).join("\n"))}
        >
          Copy all
        </button>
      </div>
      {licenses.length === 0 ? (
        <p className="muted">No licenses yet.</p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 10 }}>
          {licenses.map((license) => (
            <li key={license.key} className="card">
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <div>
                  <strong style={{ fontFamily: "monospace" }}>{license.key}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {license.plan || "standard"} · expires {fmt(license.expiry)}
                    {license.username ? ` · account ${license.username}` : ""}
                    {license.hwid ? " · device linked" : " · no device"}
                    {license.lastIp ? ` · IP ${license.lastIp}` : ""}
                    {license.shared ? " · TRIAL (shared)" : ""}
                  </div>
                </div>
                <span style={{ fontSize: 12, alignSelf: "center" }}>{license.state || license.status || ""}</span>
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => {
                    setAccountKey(license.key);
                    setEmailKey(license.key);
                    setUsername(license.username ?? "");
                    if (license.email) setEmailTo(license.email);
                    document.getElementById("login-maker")?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                >
                  Make login
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={() => void copy(license.key)}
                >
                  Copy
                </button>
                {license.lastIp && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() =>
                      void run({ action: "admin_ban_ip", ip: license.lastIp }, `Banned ${license.lastIp}.`)
                    }
                  >
                    Ban IP
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={() => void run({ action: "admin_extend", key: license.key, days: 30 }, "Extended by 30 days.")}
                >
                  +30 days
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={() => void run({ action: "admin_ban_hwid", key: license.key, banned: true }, "Device HWID banned.")}
                >
                  Ban HWID
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={() => void run({ action: "admin_reset_hwid", key: license.key }, "Device link reset.")}
                >
                  Reset HWID
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={() => void run({ action: "admin_revoke", key: license.key }, "License revoked.")}
                >
                  Revoke
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => void run({ action: "admin_delete", key: license.key }, "License deleted.")}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
