import { Download, HardDrive, Play, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useToast } from "../app/ToastProvider";
import { Modal } from "../components/Modal";
import { AUTHORIZED_DOWNLOADS, AUTHORIZED_DOWNLOAD_HOSTS } from "../config/sources";
import {
  cancelDownload,
  clearDownloads,
  deleteDownload,
  formatBytes,
  getDownloadBlob,
  listDownloads,
  startDownload,
  storageInfo,
  type StorageInfo,
} from "../storage/downloads";
import type { DownloadItem } from "../domain";

export function DownloadsPage() {
  const { push } = useToast();
  const [downloads, setDownloads] = useState<DownloadItem[]>(() => listDownloads());
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [playing, setPlaying] = useState<DownloadItem | null>(null);
  const [playUrl, setPlayUrl] = useState<string | null>(null);

  const refreshInfo = useCallback(() => {
    storageInfo()
      .then(setInfo)
      .catch(() => setInfo(null));
  }, []);

  useEffect(() => {
    refreshInfo();
  }, [downloads, refreshInfo]);

  const closePlayer = useCallback(() => {
    setPlaying(null);
    setPlayUrl((url) => {
      if (url) URL.revokeObjectURL(url);
      return null;
    });
  }, []);

  useEffect(
    () => () => {
      if (playUrl) URL.revokeObjectURL(playUrl);
    },
    [playUrl],
  );

  const play = async (item: DownloadItem) => {
    const blob = await getDownloadBlob(item.id);
    if (!blob) {
      push("That offline file is no longer available. Download it again.", "error");
      return;
    }
    closePlayer();
    setPlaying(item);
    setPlayUrl(URL.createObjectURL(blob));
  };

  const download = async (item: (typeof AUTHORIZED_DOWNLOADS)[number]) => {
    try {
      await startDownload(
        { id: item.id, title: item.title, poster: item.poster, url: item.url },
        setDownloads,
      );
      push(`“${item.title}” is available offline.`, "success");
    } catch (error) {
      push(error instanceof Error ? error.message : "Download failed.", "error");
    }
  };

  const configured = AUTHORIZED_DOWNLOADS.length > 0 || AUTHORIZED_DOWNLOAD_HOSTS.length > 0;

  return (
    <div className="page-pad downloads-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Offline</p>
          <h1>Downloads</h1>
          <p className="muted">Keep authorized files on this device and watch without a connection.</p>
        </div>
      </header>

      <section className="storage-card" aria-label="Storage">
        <HardDrive size={22} />
        <div className="storage-copy">
          <strong>{info ? `${formatBytes(info.usage)} used` : "Checking storage…"}</strong>
          <span>{info?.quota ? `${formatBytes(Math.max(0, info.quota - info.usage))} free of ${formatBytes(info.quota)}` : "Storage details are not available in this browser."}</span>
          <div className="storage-bar">
            <span style={{ width: info?.quota ? `${Math.min(100, (info.usage / info.quota) * 100)}%` : "0%" }} />
          </div>
        </div>
        {info?.persisted && <span className="pill">Persistent</span>}
      </section>

      {AUTHORIZED_DOWNLOADS.length > 0 && (
        <section aria-label="Available offline titles">
          <h2 className="section-title">Available to download</h2>
          <ul className="authorized-list">
            {AUTHORIZED_DOWNLOADS.map((item) => {
              const busy = downloads.some(
                (entry) => entry.id === item.id && entry.status === "downloading",
              );
              return (
                <li key={item.id}>
                  <span className="download-poster">
                    {item.poster ? <img src={item.poster} alt="" /> : <Download size={18} />}
                  </span>
                  <div className="download-copy">
                    <strong>{item.title}</strong>
                    <span className="muted small">{item.sizeLabel ?? "Authorized offline file"}</span>
                  </div>
                  <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => void download(item)}>
                    <Download size={15} /> {busy ? "Downloading…" : "Download"}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-label="Downloaded titles">
        <div className="section-head">
          <h2>{downloads.length ? "On this device" : "No downloads yet"}</h2>
          {downloads.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={async () => {
                closePlayer();
                await clearDownloads();
                setDownloads([]);
                push("All downloads deleted.");
              }}
            >
              <Trash2 size={14} /> Clear all
            </button>
          )}
        </div>

        {downloads.length === 0 ? (
          <div className="downloads-empty">
            <Download size={26} />
            <h3>Downloads show up here</h3>
            <p>
              MaceFlix only downloads files you have the rights to keep offline. Series and film streams
              from the catalogue cannot be saved.
            </p>
            {!configured && (
              <p className="muted small">
                No authorized download source is configured on this deployment yet.
              </p>
            )}
          </div>
        ) : (
          <ul className="download-list">
            {downloads.map((item) => (
              <li key={item.id}>
                <span className="download-poster">
                  {item.poster ? <img src={item.poster} alt="" /> : <Download size={18} />}
                </span>
                <div className="download-copy">
                  <strong>{item.title}</strong>
                  <span className={`download-status ${item.status}`}>
                    {item.status === "downloading"
                      ? `${Math.round(item.progress * 100)}% of ${formatBytes(item.sizeBytes)}`
                      : item.status === "done"
                        ? `Saved · ${formatBytes(item.sizeBytes)}`
                        : item.status === "error"
                          ? item.error ?? "Download failed"
                          : item.status}
                  </span>
                  {item.status === "downloading" && (
                    <div className="download-progress" aria-hidden="true">
                      <span style={{ width: `${Math.round(item.progress * 100)}%` }} />
                    </div>
                  )}
                </div>
                {item.status === "downloading" ? (
                  <button type="button" className="icon-btn" onClick={() => cancelDownload(item.id)} aria-label={`Cancel ${item.title}`}>
                    <X size={17} />
                  </button>
                ) : (
                  <div className="download-actions">
                    {item.status === "done" && (
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => void play(item)}
                        aria-label={`Play ${item.title} offline`}
                      >
                        <Play size={17} fill="currentColor" />
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-btn danger"
                      onClick={async () => {
                        if (playing?.id === item.id) closePlayer();
                        setDownloads(await deleteDownload(item.id));
                        push("Download deleted.");
                      }}
                      aria-label={`Delete ${item.title}`}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <Modal
        open={Boolean(playing && playUrl)}
        title={playing?.title ?? "Offline playback"}
        onClose={closePlayer}
        footer={
          <button type="button" className="btn btn-secondary" onClick={closePlayer}>
            Close
          </button>
        }
      >
        {playUrl && (
          <video className="download-video" src={playUrl} controls autoPlay playsInline>
            Your browser cannot play this offline file.
          </video>
        )}
      </Modal>
    </div>
  );
}
