import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Languages, Loader2, Mic2, Play, TriangleAlert } from "lucide-react";

const LANGUAGES = [
  { code: "hi", label: "Hindi" },
  { code: "en", label: "English" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "pt", label: "Portuguese" },
  { code: "ar", label: "Arabic" },
  { code: "bn", label: "Bengali" },
  { code: "ta", label: "Tamil" },
  { code: "te", label: "Telugu" },
  { code: "mr", label: "Marathi" },
  { code: "gu", label: "Gujarati" },
  { code: "kn", label: "Kannada" },
  { code: "ml", label: "Malayalam" },
  { code: "ur", label: "Urdu" },
  { code: "pa", label: "Punjabi" },
  { code: "id", label: "Indonesian" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" },
  { code: "zh", label: "Chinese" },
  { code: "ru", label: "Russian" },
  { code: "tr", label: "Turkish" },
  { code: "it", label: "Italian" },
  { code: "pl", label: "Polish" },
  { code: "nl", label: "Dutch" },
  { code: "vi", label: "Vietnamese" },
  { code: "th", label: "Thai" },
  { code: "fil", label: "Filipino" },
  { code: "sw", label: "Swahili" },
];

interface DubStatus {
  dubbing_id?: string;
  status?: string;
  source_language?: string | null;
  target_languages?: string[];
  error?: string | null;
  media_metadata?: { duration?: number; content_type?: string };
}

export function DubPage() {
  const [params] = useSearchParams();
  const [sourceUrl, setSourceUrl] = useState(params.get("source") ?? "");
  const [target, setTarget] = useState("hi");
  const [sourceLang, setSourceLang] = useState("");
  const [name, setName] = useState(params.get("name") ?? "");
  const [jobId, setJobId] = useState("");
  const [status, setStatus] = useState<DubStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const statusLabel = useMemo(() => {
    if (!jobId) return "";
    if (!status?.status) return "Queued";
    if (status.status === "dubbed") return "Dubbed";
    if (status.status === "failed") return "Failed";
    return status.status.replace(/_/g, " ");
  }, [jobId, status]);

  useEffect(() => {
    if (!jobId) return;
    if (status?.status === "dubbed" || status?.status === "failed") return;
    let active = true;
    const check = async () => {
      try {
        const response = await fetch(`/api/dubbing?action=status&id=${encodeURIComponent(jobId)}`);
        const data = (await response.json().catch(() => ({}))) as DubStatus & { error?: string };
        if (!active) return;
        if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
        setStatus(data);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not check the dubbing job.");
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), 6000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [jobId, status?.status]);

  const start = async () => {
    setBusy(true);
    setError(null);
    setJobId("");
    setStatus(null);
    try {
      const response = await fetch("/api/dubbing?action=start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          source_url: sourceUrl.trim(),
          target_lang: target,
          source_lang: sourceLang || undefined,
          name: name.trim() || undefined,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        dubbing_id?: string;
        expected_duration_sec?: number;
        error?: string;
        detail?: unknown;
      };
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      if (!data.dubbing_id) throw new Error("The dubbing service did not return a job id.");
      setJobId(data.dubbing_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start dubbing.");
    } finally {
      setBusy(false);
    }
  };

  const audioLang = status?.target_languages?.includes(target) ? target : status?.target_languages?.[0];
  const audioUrl =
    jobId && status?.status === "dubbed" && audioLang
      ? `/api/dubbing?action=audio&id=${encodeURIComponent(jobId)}&lang=${encodeURIComponent(audioLang)}`
      : "";

  return (
    <div className="page-pad page-top" style={{ maxWidth: 900, margin: "0 auto", paddingBottom: 80 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
        <Mic2 size={24} color="#e50914" />
        <h1 style={{ margin: 0 }}>AI Dubbing</h1>
      </div>
      <p className="muted" style={{ marginTop: 0 }}>
        Dub a video or audio URL with ElevenLabs. Only dub media you own or have permission to use.
      </p>

      <div className="card" style={{ display: "grid", gap: 14, marginTop: 18 }}>
        <label className="field">
          <span>Media URL (direct video/audio link)</span>
          <input
            value={sourceUrl}
            onChange={(event) => setSourceUrl(event.target.value)}
            placeholder="https://example.com/video.mp4"
            autoCapitalize="none"
          />
        </label>

        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <label className="field" style={{ minWidth: 200, flex: 1 }}>
            <span>Dub into</span>
            <select value={target} onChange={(event) => setTarget(event.target.value)}>
              {LANGUAGES.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.label} ({language.code})
                </option>
              ))}
            </select>
          </label>
          <label className="field" style={{ minWidth: 200, flex: 1 }}>
            <span>Source language (optional)</span>
            <select value={sourceLang} onChange={(event) => setSourceLang(event.target.value)}>
              <option value="">Auto-detect</option>
              {LANGUAGES.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.label} ({language.code})
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field">
          <span>Project name (optional)</span>
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="My movie dub" />
        </label>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !sourceUrl.trim()}
            onClick={() => void start()}
          >
            {busy ? <Loader2 size={16} className="spin" /> : <Play size={16} />}
            {busy ? "Starting…" : "Start dubbing"}
          </button>
          <span className="muted" style={{ fontSize: 12 }}>
            Limit: 2 jobs per day. Uses your ElevenLabs credits.
          </span>
        </div>
      </div>

      {error && (
        <div className="card" style={{ marginTop: 16, borderColor: "#e50914" }}>
          <p className="form-error" style={{ display: "flex", gap: 8, alignItems: "center", margin: 0 }}>
            <TriangleAlert size={16} /> {error}
          </p>
        </div>
      )}

      {jobId && (
        <div className="card" style={{ marginTop: 16, display: "grid", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Languages size={18} color="#e50914" />
            <strong>Job {jobId.slice(0, 10)}…</strong>
            <span className="muted" style={{ marginLeft: "auto", textTransform: "capitalize" }}>
              {statusLabel}
            </span>
          </div>
          {status?.media_metadata?.duration ? (
            <span className="muted" style={{ fontSize: 12 }}>
              Source duration: {Math.round(status.media_metadata.duration)}s
            </span>
          ) : null}
          {status?.error && <p className="form-error">{status.error}</p>}
          {audioUrl && (
            <>
              <audio controls src={audioUrl} style={{ width: "100%" }} />
              <a className="btn btn-secondary" href={audioUrl} download={`maceflix-${audioLang}.mp3`}>
                Download dubbed audio
              </a>
            </>
          )}
          {!audioUrl && status?.status !== "failed" && (
            <span className="muted" style={{ fontSize: 12 }}>
              Dubbing can take a few minutes. Keep this page open.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
