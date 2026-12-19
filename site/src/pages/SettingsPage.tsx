import {
  ChevronRight,
  Database,
  Download,
  Info,
  KeyRound,
  LogOut,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserRound,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useLibrary } from "../app/LibraryProvider";
import { useProfiles } from "../app/ProfileProvider";
import { useSettings } from "../app/SettingsProvider";
import { useToast } from "../app/ToastProvider";
import { Modal } from "../components/Modal";
import { PinPad } from "../components/PinPad";
import { ProfileAvatar } from "../components/ProfileAvatar";
import {
  detectDevice,
  getIntegrationStatus,
  guessDeviceKind,
  type IntegrationStatus,
} from "../lib/integrations";
import { createPinRecord, isValidPin, verifyPin } from "../storage/pin";

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`toggle${checked ? " on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

function SettingRow({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="setting-row">
      <div className="setting-copy">
        <strong>{title}</strong>
        {description && <p>{description}</p>}
      </div>
      <div className="setting-control">{children}</div>
    </div>
  );
}

type PinMode = "set" | "change" | "remove" | null;
type PinStage = "current" | "new" | "confirm";

export function SettingsPage() {
  const { settings, update } = useSettings();
  const { activeProfile, signOut } = useProfiles();
  const { clearSearchHistory, clearWatchHistory } = useLibrary();
  const { push } = useToast();
  const navigate = useNavigate();

  const [pinMode, setPinMode] = useState<PinMode>(null);
  const [pinStage, setPinStage] = useState<PinStage>("new");
  const [pinValue, setPinValue] = useState("");
  const [firstPin, setFirstPin] = useState("");
  const [pinError, setPinError] = useState(false);

  const [consentOpen, setConsentOpen] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);

  useEffect(() => {
    getIntegrationStatus()
      .then(setIntegrations)
      .catch(() => setIntegrations({ tinyfn: false, mux: false }));
  }, []);

  const openPin = (mode: Exclude<PinMode, null>) => {
    setPinMode(mode);
    setPinStage(mode === "set" ? "new" : "current");
    setPinValue("");
    setFirstPin("");
    setPinError(false);
  };

  const handlePin = (next: string) => {
    setPinValue(next);
    if (pinError) setPinError(false);
    if (next.length !== 4) return;

    void (async () => {
      if (pinStage === "current") {
        const ok = await verifyPin(next, settings.pin);
        if (!ok) {
          setPinError(true);
          setPinValue("");
          return;
        }
        if (pinMode === "remove") {
          update({ pin: null, lockOnLoad: false });
          push("App lock removed.");
          setPinMode(null);
          return;
        }
        setPinStage("new");
        setPinValue("");
        return;
      }

      if (pinStage === "new") {
        if (!isValidPin(next)) {
          setPinError(true);
          setPinValue("");
          return;
        }
        setFirstPin(next);
        setPinStage("confirm");
        setPinValue("");
        return;
      }

      if (next !== firstPin) {
        setPinError(true);
        setPinStage("new");
        setFirstPin("");
        setPinValue("");
        return;
      }

      const record = await createPinRecord(next);
      update({ pin: record, lockOnLoad: true });
      push("App lock is on.", "success");
      setPinMode(null);
    })();
  };

  const runDeviceDetection = async () => {
    setDetecting(true);
    try {
      const result = await detectDevice(true);
      if (!result.configured) {
        push("Device detection is not configured on this deployment.", "error");
        setConsentOpen(false);
        return;
      }
      const kind = guessDeviceKind(result.device);
      update({ deviceDetectionConsent: true, deviceKind: kind });
      push(
        kind === "unknown"
          ? "Device detected. Video fit will adapt."
          : `Detected a ${kind}. Video fit is tuned for it.`,
        "success",
      );
      setConsentOpen(false);
    } catch (error) {
      push(error instanceof Error ? error.message : "Device detection failed.", "error");
    } finally {
      setDetecting(false);
    }
  };

  const clearCache = async () => {
    try {
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
      sessionStorage.clear();
      push("Cache cleared. Reload for fresh assets.", "success");
    } catch {
      push("Could not clear the cache.", "error");
    }
  };

  const pinLabel =
    pinStage === "current"
      ? "Enter your current PIN"
      : pinStage === "new"
        ? "Choose a new 4-digit PIN"
        : "Confirm your new PIN";

  return (
    <div className="page-pad settings-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Your app</p>
          <h1>Settings</h1>
          <p className="muted">Profiles, playback, privacy and the look of MaceFlix.</p>
        </div>
      </header>

      {activeProfile && (
        <section className="settings-section">
          <h2>Profile</h2>
          <div className="settings-card profile-settings">
            <div className="profile-settings-main">
              <ProfileAvatar name={activeProfile.name} color={activeProfile.color} size="lg" />
              <div>
                <strong>{activeProfile.name}</strong>
                <p className="muted small">Watching on this device</p>
              </div>
            </div>
            <div className="profile-settings-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate("/profiles?manage=1")}>
                <UserRound size={15} /> Manage profiles
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate("/profiles")}>
                Switch profile
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="settings-section">
        <h2>App lock</h2>
        <div className="settings-card">
          <SettingRow
            title="Lock MaceFlix on launch"
            description="Ask for your PIN whenever the app opens. Stored on this device only."
          >
            <Toggle
              checked={settings.lockOnLoad}
              label="Lock on launch"
              onChange={(next) => {
                if (next && !settings.pin) {
                  openPin("set");
                  return;
                }
                update({ lockOnLoad: next });
              }}
            />
          </SettingRow>
          <SettingRow title={settings.pin ? "PIN is set" : "No PIN yet"} description="Four digits. You can change or remove it any time.">
            <div className="inline-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => openPin(settings.pin ? "change" : "set")}>
                <KeyRound size={15} /> {settings.pin ? "Change PIN" : "Set PIN"}
              </button>
              {settings.pin && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => openPin("remove")}>
                  Remove
                </button>
              )}
            </div>
          </SettingRow>
        </div>
      </section>

      <section className="settings-section">
        <h2>Appearance</h2>
        <div className="settings-card">
          <div className="theme-options" role="radiogroup" aria-label="Theme">
            <button
              type="button"
              role="radio"
              aria-checked={settings.theme === "crimson"}
              className={`theme-option${settings.theme === "crimson" ? " active" : ""}`}
              onClick={() => update({ theme: "crimson" })}
            >
              <span className="theme-swatch crimson" />
              <strong>Crimson dark</strong>
              <small>The signature MaceFlix look.</small>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={settings.theme === "oled"}
              className={`theme-option${settings.theme === "oled" ? " active" : ""}`}
              onClick={() => update({ theme: "oled" })}
            >
              <span className="theme-swatch oled" />
              <strong>OLED black</strong>
              <small>Pure black, easier on OLED screens.</small>
            </button>
          </div>
          <SettingRow title="Reduce motion" description="Tone down carousels, hovers and transitions.">
            <Toggle
              checked={settings.reducedMotion}
              label="Reduce motion"
              onChange={(next) => update({ reducedMotion: next })}
            />
          </SettingRow>
          <SettingRow
            title="Block developer shortcuts"
            description="A casual deterrent for right-click, F12 and Ctrl+Shift+I/J/C/U. Client code can never be fully hidden."
          >
            <Toggle
              checked={settings.devtoolsDeterrents}
              label="Block developer shortcuts"
              onChange={(next) => update({ devtoolsDeterrents: next })}
            />
          </SettingRow>
        </div>
      </section>

      <section className="settings-section">
        <h2>Playback</h2>
        <div className="settings-card">
          <SettingRow title="Default server" description="Used the next time you press play.">
            <select
              value={settings.lastServer}
              onChange={(event) => update({ lastServer: event.target.value })}
              aria-label="Default server"
            >
              <option value="trailer">Official Trailer</option>
              <option value="direct">Licensed Stream</option>
            </select>
          </SettingRow>
          <SettingRow title="Autoplay next episode" description="When a direct video ends, move to the next episode.">
            <Toggle
              checked={settings.autoplayNext}
              label="Autoplay next episode"
              onChange={(next) => update({ autoplayNext: next })}
            />
          </SettingRow>
          <SettingRow title="Video fit" description="How video fills the player. Auto adapts to your device.">
            <select
              value={settings.videoFit}
              onChange={(event) => update({ videoFit: event.target.value as typeof settings.videoFit })}
              aria-label="Video fit"
            >
              <option value="auto">Auto</option>
              <option value="contain">Contain (letterbox)</option>
              <option value="cover">Cover (fill screen)</option>
            </select>
          </SettingRow>
          <SettingRow
            title="Device detection"
            description={
              settings.deviceDetectionConsent && settings.deviceKind
                ? `Allowed · detected ${settings.deviceKind}.`
                : "Optional. Sends your browser's user agent to TinyFn once, with your permission, to tune video fit."
            }
          >
            {settings.deviceDetectionConsent ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => update({ deviceDetectionConsent: false, deviceKind: null })}
              >
                Forget device
              </button>
            ) : (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConsentOpen(true)}>
                <Smartphone size={15} /> Detect my device
              </button>
            )}
          </SettingRow>
          <SettingRow title="TinyFn" description={integrations?.tinyfn ? "Configured on this deployment." : "Not configured on this deployment."}>
            <span className={`status-dot${integrations?.tinyfn ? " on" : ""}`} aria-hidden="true" />
          </SettingRow>
        </div>
      </section>

      <section className="settings-section">
        <h2>Privacy &amp; data</h2>
        <div className="settings-card">
          <SettingRow title="Watch history" description="Clears history, Continue Watching and Watch Again for this profile.">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                if (window.confirm("Clear watch history, Continue Watching and Watch Again for this profile?")) {
                  clearWatchHistory();
                  push("Watch history cleared.");
                }
              }}
            >
              <Trash2 size={15} /> Clear
            </button>
          </SettingRow>
          <SettingRow title="Search history" description="Recent searches on this profile.">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                clearSearchHistory();
                push("Search history cleared.");
              }}
            >
              <Trash2 size={15} /> Clear
            </button>
          </SettingRow>
          <SettingRow title="Cache &amp; offline files" description="Clears cached assets. Downloads are managed on the Downloads page.">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void clearCache()}>
              <Database size={15} /> Clear cache
            </button>
          </SettingRow>
          <SettingRow title="Where your data lives" description="Profiles, lists and history are stored in this browser, on this device. Nothing is uploaded to a MaceFlix account.">
            <ShieldCheck size={18} className="muted" />
          </SettingRow>
        </div>
      </section>

      <section className="settings-section">
        <h2>About MaceFlix</h2>
        <div className="settings-card about-card">
          <div className="about-brand">
            <span className="about-mark">M</span>
            <div>
              <strong>MaceFlix</strong>
              <p className="muted small">Stream More. Pay Less. · Version 1.0.0</p>
            </div>
          </div>
          <p className="muted small">
            MaceFlix is an independent streaming interface. Movie and TV metadata and artwork are provided
            by TMDB; this product uses the TMDB API but is not endorsed or certified by TMDB. All titles,
            logos and artwork belong to their respective owners. Playback uses official trailers embedded
            from YouTube. MaceFlix does not host or distribute video content and is not affiliated with any
            other streaming service.
          </p>
          <div className="about-links">
            <button type="button" className="link-row" onClick={() => navigate("/install")}>
              <Download size={16} /> Install MaceFlix <ChevronRight size={15} />
            </button>
            <a className="link-row" href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">
              <Info size={16} /> Metadata by TMDB <ChevronRight size={15} />
            </a>
          </div>
        </div>
      </section>

      <section className="settings-section">
        <button
          type="button"
          className="btn btn-danger sign-out"
          onClick={() => {
            signOut();
            navigate("/profiles");
          }}
        >
          <LogOut size={16} /> Exit profile
        </button>
      </section>

      <Modal
        open={pinMode !== null}
        title={pinMode === "remove" ? "Remove app lock" : pinMode === "change" ? "Change PIN" : "Set a PIN"}
        onClose={() => setPinMode(null)}
      >
        <PinPad
          value={pinValue}
          onChange={handlePin}
          error={pinError}
          disabled={pinValue.length >= 4}
          label={pinLabel}
        />
        {pinError && <p className="form-error">That did not match. Try again.</p>}
      </Modal>

      <Modal
        open={consentOpen}
        title="Detect your device?"
        onClose={() => setConsentOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setConsentOpen(false)}>
              Not now
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void runDeviceDetection()} disabled={detecting}>
              {detecting ? "Checking…" : "Allow & detect"}
            </button>
          </>
        }
      >
        <p>
          This sends your browser's user agent (a short device description) to TinyFn so MaceFlix can pick
          the best video fit: fill on phones, letterbox on tablets and TV.
        </p>
        <p className="muted small">Nothing else is sent, it happens only this once, and you can forget it later.</p>
      </Modal>
    </div>
  );
}
