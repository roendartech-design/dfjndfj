import {
  ArrowRight,
  Download,
  Film,
  Lock,
  MonitorSmartphone,
  Play,
  Smartphone,
  Sparkles,
  Users,
  WifiOff,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useProfiles } from "../app/ProfileProvider";
import { useToast } from "../app/ToastProvider";
import { Brand } from "../components/Brand";
import { useInstallPrompt } from "../lib/useInstallPrompt";
import { resolveApkLink } from "../lib/apk";
import { useSettings } from "../app/SettingsProvider";

const FEATURES = [
  { icon: Users, title: "5 profiles", text: "Everyone gets their own list, history and Continue Watching." },
  { icon: Film, title: "Movies, series & anime", text: "A deep catalogue with top 10s, genres and recommendations." },
  { icon: WifiOff, title: "Works offline", text: "Install it once and the shell keeps loading on a bad connection." },
  { icon: Lock, title: "Private by design", text: "Profiles and lists live on this device. Add a PIN for extra privacy." },
  { icon: Download, title: "Downloads manager", text: "Offline viewing for files you are authorized to download." },
  { icon: Sparkles, title: "Made to feel premium", text: "A black and crimson interface tuned for phones, tablets and TV." },
];

const INSTRUCTIONS = {
  iphone: {
    label: "iPhone / iPad",
    icon: Smartphone,
    steps: [
      "Open MaceFlix in Safari.",
      "Tap the Share button (the square with an arrow).",
      "Scroll and tap “Add to Home Screen”.",
      "Tap “Add” in the top corner.",
    ],
  },
  android: {
    label: "Android",
    icon: Smartphone,
    steps: [
      "Open MaceFlix in Chrome.",
      "Tap the three-dot menu.",
      "Tap “Install app” (or “Add to Home screen”).",
      "Confirm the install.",
    ],
  },
  desktop: {
    label: "Desktop",
    icon: MonitorSmartphone,
    steps: [
      "Open MaceFlix in Chrome or Edge.",
      "Click the install icon in the address bar.",
      "Or open the browser menu and choose “Install MaceFlix”.",
      "Launch it from your apps like any other app.",
    ],
  },
} as const;

export function InstallPage() {
  const { activeProfile } = useProfiles();
  const { settings } = useSettings();
  const { canInstall, installed, promptInstall } = useInstallPrompt();
  const { push } = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState<keyof typeof INSTRUCTIONS>("iphone");
  const [apkBusy, setApkBusy] = useState(false);

  const start = () => navigate("/profiles");
  const instructions = INSTRUCTIONS[tab];

  const install = async () => {
    if (canInstall) {
      const outcome = await promptInstall();
      if (outcome === "accepted") push("MaceFlix is installing.", "success");
      return;
    }
    document.getElementById("install-steps")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const openApk = async () => {
    setApkBusy(true);
    const link = await resolveApkLink();
    setApkBusy(false);
    if (link) window.location.href = link;
    else push("Could not reach the APK update feed. Check the connection or use the PWA install.", "error");
  };

  return (
    <div className="install-page">
      <header className="install-header">
        <Brand />
        <div className="install-header-actions">
          {activeProfile && (
            <Link to="/" className="btn btn-secondary btn-sm">
              Continue as {activeProfile.name}
            </Link>
          )}
          <Link to="/profiles" className="btn btn-ghost btn-sm">
            Profiles
          </Link>
        </div>
      </header>

      <section className="install-hero">
        <div className="install-hero-copy">
          <p className="eyebrow">Stream More. Pay Less.</p>
          <h1>
            Your movies.
            <br />
            Your series.
            <br />
            <span>Your MaceFlix.</span>
          </h1>
          <p className="install-sub">
            A premium streaming home for films, series and anime - with five profiles, a personal list and
            an app that installs in seconds.
          </p>
          <div className="install-cta">
            <button type="button" className="btn btn-primary btn-lg" onClick={install}>
              {installed ? <Play size={19} fill="currentColor" /> : <Download size={19} />}
              {installed ? "Open MaceFlix" : "Install app"}
            </button>
            <button type="button" className="btn btn-secondary btn-lg" onClick={start}>
              Get started <ArrowRight size={18} />
            </button>
          </div>
          <button type="button" className="apk-link" onClick={openApk} disabled={apkBusy}>
            {apkBusy ? "Checking the Android update feed…" : "Android phone or TV? Get the APK →"}
          </button>
          <p className="install-note">
            {settings.theme === "oled" ? "OLED theme is on. " : ""}Free to install · No sign-in required ·
            Your profile stays on this device
          </p>
        </div>
        <div className="install-hero-art" aria-hidden="true">
          <div className="poster-stack">
            <div className="poster-tile tile-a" />
            <div className="poster-tile tile-b" />
            <div className="poster-tile tile-c" />
          </div>
        </div>
      </section>

      <section className="install-features" aria-label="Features">
        {FEATURES.map((feature) => {
          const Icon = feature.icon;
          return (
            <article key={feature.title} className="feature-card">
              <Icon size={20} className="feature-icon" />
              <h3>{feature.title}</h3>
              <p>{feature.text}</p>
            </article>
          );
        })}
      </section>

      <section className="install-steps" id="install-steps" aria-label="How to install">
        <h2>Install in a couple of taps</h2>
        <div className="install-tabs" role="tablist" aria-label="Choose your device">
          {(Object.keys(INSTRUCTIONS) as (keyof typeof INSTRUCTIONS)[]).map((key) => {
            const entry = INSTRUCTIONS[key];
            const Icon = entry.icon;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={`chip${tab === key ? " active" : ""}`}
                onClick={() => setTab(key)}
              >
                <Icon size={14} /> {entry.label}
              </button>
            );
          })}
        </div>
        <ol className="step-list">
          {instructions.steps.map((step, index) => (
            <li key={step}>
              <span className="step-number">{index + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <p className="muted small">
          MaceFlix is a PWA: it installs from the browser without an app store. Android TV and phones can
          also use the APK linked above.
        </p>
      </section>

      <footer className="install-footer">
        <p>
          © {new Date().getFullYear()} MaceFlix. Movie and TV metadata and artwork are provided by TMDB.
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
        <nav>
          <Link to="/profiles">Profiles</Link>
          <Link to="/settings">Settings</Link>
        </nav>
      </footer>
    </div>
  );
}
