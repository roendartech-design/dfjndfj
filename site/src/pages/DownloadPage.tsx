import {
  ArrowLeft,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tv,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Brand } from "../components/Brand";
import { Spinner } from "../components/States";
import { resolveApkFeed, type ApkFeed } from "../lib/apk";

const PHONE_STEPS = [
  "Tap Download APK below and wait for the file.",
  "Open the downloaded file from your notifications.",
  "If Android asks, allow “Install unknown apps” for your browser.",
  "Tap Install, then Open. Updates install over the old version.",
];

const TV_STEPS = [
  "On your TV, install “Downloader” from the Play Store.",
  "Enter this site's address in Downloader and open this page.",
  "Download the APK and choose Install when it finishes.",
  "Or send the APK from your phone with “Send files to TV”.",
];

export function DownloadPage() {
  const [feed, setFeed] = useState<ApkFeed | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  const load = useCallback(async () => {
    setState("loading");
    const result = await resolveApkFeed();
    if (result) {
      setFeed(result);
      setState("ready");
    } else {
      setFeed(null);
      setState("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="install-page apk-page">
      <header className="install-header">
        <Brand />
        <div className="install-header-actions">
          <Link to="/install" className="btn btn-ghost btn-sm">
            <ArrowLeft size={15} /> Back
          </Link>
        </div>
      </header>

      <section className="install-hero">
        <div className="install-hero-copy">
          <p className="eyebrow">Android · Phone &amp; TV</p>
          <h1>
            MaceFlix
            <br />
            <span>for Android.</span>
          </h1>
          <p className="install-sub">
            The native MaceFlix app for phones, tablets and Android TV, with updates from the MaceFlix
            update feed.
          </p>

          {state === "loading" && (
            <div className="apk-card">
              <Spinner label="Checking the update feed" />
              <span>Checking the latest release…</span>
            </div>
          )}

          {state === "error" && (
            <div className="apk-card">
              <strong>Could not reach the update feed</strong>
              <p className="muted small">Check your connection and try again, or use the PWA install instead.</p>
              <div className="inline-actions">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()}>
                  <RefreshCw size={15} /> Retry
                </button>
                <Link to="/install" className="btn btn-ghost btn-sm">
                  Install the web app
                </Link>
              </div>
            </div>
          )}

          {state === "ready" && feed && (
            <div className="apk-card">
              <div className="apk-version">
                <strong>{feed.versionName ? `Version ${feed.versionName}` : "Latest release"}</strong>
                {feed.versionCode !== null && <span className="tag">build {feed.versionCode}</span>}
                {feed.force && <span className="tag bad">Required update</span>}
              </div>
              {feed.changelog && <p className="muted small apk-changelog">{feed.changelog}</p>}
              {feed.url ? (
                <a className="btn btn-primary btn-lg" href={feed.url} rel="noreferrer">
                  <Download size={19} /> Download APK
                </a>
              ) : (
                <p className="form-error">The feed does not contain an APK link yet.</p>
              )}
              <p className="install-note">
                Only install APKs from this page or the official MaceFlix update feed.
              </p>
            </div>
          )}
        </div>

        <div className="install-hero-art" aria-hidden="true">
          <div className="apk-phone">
            <Smartphone size={54} />
            <span>MaceFlix</span>
            <small>Stream More. Pay Less.</small>
          </div>
        </div>
      </section>

      <section className="install-features" aria-label="Android app highlights">
        <article className="feature-card">
          <CheckCircle2 size={20} className="feature-icon" />
          <h3>Auto-updates</h3>
          <p>New versions arrive through the MaceFlix update feed - no store needed.</p>
        </article>
        <article className="feature-card">
          <Tv size={20} className="feature-icon" />
          <h3>Android TV ready</h3>
          <p>The same APK works on phones, tablets and Android TV with remote navigation.</p>
        </article>
        <article className="feature-card">
          <ShieldCheck size={20} className="feature-icon" />
          <h3>Signed release</h3>
          <p>Built and signed with the MaceFlix release key, so updates install cleanly.</p>
        </article>
      </section>

      <section className="install-steps" aria-label="How to install the APK">
        <h2>Installing the APK</h2>
        <div className="apk-columns">
          <div>
            <h3 className="apk-column-title">
              <Smartphone size={16} /> Phone or tablet
            </h3>
            <ol className="step-list">
              {PHONE_STEPS.map((step, index) => (
                <li key={step}>
                  <span className="step-number">{index + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h3 className="apk-column-title">
              <Tv size={16} /> Android TV
            </h3>
            <ol className="step-list">
              {TV_STEPS.map((step, index) => (
                <li key={step}>
                  <span className="step-number">{index + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
        <p className="muted small">The APK supports Android phones, tablets and Android TV.</p>
      </section>

      <footer className="install-footer">
        <p>
          © {new Date().getFullYear()} MaceFlix. Movie and TV metadata and artwork are provided by TMDB.
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
        <nav>
          <Link to="/install">Install web app</Link>
          <Link to="/profiles">Profiles</Link>
        </nav>
      </footer>
    </div>
  );
}
