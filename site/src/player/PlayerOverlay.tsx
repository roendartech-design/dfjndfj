import {
  ArrowLeft,
  Check,
  ListVideo,
  Maximize,
  Minimize,
  RotateCcw,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLibrary } from "../app/LibraryProvider";
import { usePlayer, type PlayTarget } from "../app/PlayerProvider";
import { useSettings } from "../app/SettingsProvider";
import { useToast } from "../app/ToastProvider";
import { EMBED_SERVERS, directStreamFor, embedUrlFor, getEmbedServer } from "../config/sources";
import { resolveVideoFit } from "../lib/device";
import { truncate } from "../lib/format";
import { fetchDetails, fetchSeason, imageUrl } from "../services/tmdb";
import type { Episode, TitleDetail } from "../services/types";
import { availableServers } from "./servers";
import { Spinner } from "../components/States";

export function PlayerOverlay() {
  const { target, close } = usePlayer();
  if (!target) return null;
  return <PlayerSession key={`${target.type}:${target.id}`} target={target} close={close} />;
}

function PlayerSession({ target, close }: { target: PlayTarget; close: () => void }) {
  const { settings, update } = useSettings();
  const library = useLibrary();
  const { push } = useToast();

  const containerRef = useRef<HTMLDivElement>(null);
  const lastProgress = useRef(0);

  const [details, setDetails] = useState<TitleDetail | null>(null);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(true);

  const [season, setSeason] = useState<number | undefined>(target.season);
  const [episode, setEpisode] = useState<number | undefined>(target.episode);
  const [episodeName, setEpisodeName] = useState<string | undefined>(target.episodeName);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [episodesLoading, setEpisodesLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [serverId, setServerId] = useState(settings.lastServer);
  const [playerState, setPlayerState] = useState<"loading" | "ready" | "error">("loading");
  const [reloadToken, setReloadToken] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Details (trailer key, seasons).
  useEffect(() => {
    let active = true;
    setLoadingDetails(true);
    setDetailsError(null);
    fetchDetails(target.type, target.id)
      .then((data) => {
        if (!active) return;
        setDetails(data);
        if (target.type === "tv") {
          setSeason((current) => {
            if (current !== undefined) return current;
            return data.seasons[0]?.number ?? 1;
          });
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        setDetailsError(error instanceof Error ? error.message : "Could not load this title.");
      })
      .finally(() => {
        if (active) setLoadingDetails(false);
      });
    return () => {
      active = false;
    };
  }, [target.type, target.id]);

  // Episodes of the selected season.
  useEffect(() => {
    if (target.type !== "tv" || season === undefined) {
      setEpisodes([]);
      return;
    }
    let active = true;
    setEpisodesLoading(true);
    fetchSeason(target.id, season)
      .then((list) => {
        if (!active) return;
        setEpisodes(list);
        setEpisode((current) => current ?? list[0]?.number);
        setEpisodeName((current) => current ?? list[0]?.name);
      })
      .catch(() => {
        if (active) setEpisodes([]);
      })
      .finally(() => {
        if (active) setEpisodesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [target.type, target.id, season]);

  // Remember what was watched (Continue Watching + history).
  useEffect(() => {
    if (target.type === "tv" && season === undefined) return;
    library.recordWatch({
      id: target.id,
      type: target.type,
      title: target.title,
      poster: target.poster,
      year: target.year,
      rating: target.rating,
      season,
      episode,
      episodeName,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.id, target.type, season, episode]);

  // Lock page scroll while the player is open.
  useEffect(() => {
    document.body.classList.add("player-open");
    return () => document.body.classList.remove("player-open");
  }, []);

  // Escape closes the player (or the episode drawer first).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.fullscreenElement) return;
      setDrawerOpen((open) => {
        if (open) return false;
        close();
        return false;
      });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close]);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // If the provider never answers, show a useful error instead of spinning.
  useEffect(() => {
    if (playerState !== "loading") return;
    const timer = window.setTimeout(() => {
      setPlayerState((current) => (current === "loading" ? "error" : current));
    }, 18_000);
    return () => window.clearTimeout(timer);
  }, [playerState, reloadToken, serverId]);

  const directUrl = directStreamFor(target.type, target.id, season, episode);
  type UiServer = { id: string; label: string; kind: "trailer" | "direct" | "embed" };
  const servers: UiServer[] = useMemo(() => {
    const embeds: UiServer[] = EMBED_SERVERS.map((server) => ({
      id: server.id,
      label: `Server ${server.label}`,
      kind: "embed",
    }));
    const extras = availableServers({
      hasTrailer: Boolean(details?.trailerKey),
      directUrl,
    }) as UiServer[];
    return [...embeds, ...extras];
  }, [details?.trailerKey, directUrl]);
  const activeServer = servers.find((server) => server.id === serverId) ?? servers[0];

  const trailerUrl = details?.trailerKey
    ? `https://www.youtube-nocookie.com/embed/${details.trailerKey}?autoplay=1&rel=0&modestbranding=1&playsinline=1&color=red`
    : null;

  const switchServer = (id: string) => {
    setServerId(id);
    setPlayerState("loading");
    update({ lastServer: id });
  };

  const retry = () => {
    setPlayerState("loading");
    setReloadToken((token) => token + 1);
  };

  const toggleFullscreen = async () => {
    const element = containerRef.current;
    if (!element) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await element.requestFullscreen();
    } catch {
      push("Fullscreen is not available in this browser.", "error");
    }
  };

  const currentIndex = episodes.findIndex((item) => item.number === episode);

  const switchEpisode = useCallback(
    (nextSeason: number, next: Episode) => {
      setSeason(nextSeason);
      setEpisode(next.number);
      setEpisodeName(next.name);
      setDrawerOpen(false);
      setPlayerState("loading");
      setReloadToken((token) => token + 1);
    },
    [],
  );

  const prevEpisode = () => {
    if (season === undefined) return;
    const previous = episodes[currentIndex - 1];
    if (previous) switchEpisode(season, previous);
  };

  const nextEpisode = () => {
    if (season === undefined) return;
    const next = episodes[currentIndex + 1];
    if (next) switchEpisode(season, next);
  };

  const markWatched = () => {
    library.finish({
      id: target.id,
      type: target.type,
      title: target.title,
      poster: target.poster,
      year: target.year,
      rating: target.rating,
      addedAt: Date.now(),
    });
    push("Marked as watched. It is now in Watch Again.", "success");
  };

  const fit = resolveVideoFit(settings.videoFit, settings.deviceKind);

  const subtitle =
    target.type === "tv" && season !== undefined
      ? `Season ${season} · Episode ${episode ?? "?"}${episodeName ? ` · ${episodeName}` : ""}`
      : undefined;

  return (
    <div className="player-overlay" role="dialog" aria-modal="true" aria-label={`Player: ${target.title}`}>
      <div className="player-frame" ref={containerRef}>
        <header className={`player-head${playerState === "ready" ? " dim" : ""}`}>
          <button type="button" className="player-icon-btn" onClick={close} aria-label="Close player">
            <ArrowLeft size={22} />
          </button>
          <div className="player-title">
            <strong>{target.title}</strong>
            {subtitle && <span>{subtitle}</span>}
          </div>

          <div className="player-servers" role="group" aria-label="Servers">
            {servers.map((server, index) => (
              <button
                key={server.id}
                type="button"
                className={`server-pill${activeServer?.id === server.id ? " active" : ""}`}
                onClick={() => switchServer(server.id)}
              >
                <span className="server-index">{index + 1}</span>
                {server.label}
              </button>
            ))}
          </div>

          <button type="button" className="player-icon-btn" onClick={toggleFullscreen} aria-label="Toggle fullscreen">
            {isFullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
          </button>
        </header>

        <div className="player-stage">
          {activeServer?.kind === "embed" && (
            <iframe
              key={`embed-${activeServer.id}-${target.id}-${season}-${episode}-${reloadToken}`}
              className={`player-iframe fit-${fit}`}
              src={embedUrlFor(
                getEmbedServer(activeServer.id),
                target.id,
                target.type === "tv",
                season ?? 1,
                episode ?? 1,
              )}
              title={`${target.title} player`}
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              allowFullScreen
              onLoad={() => setPlayerState("ready")}
            />
          )}

          {activeServer?.kind === "trailer" && trailerUrl && (
            <iframe
              key={`${trailerUrl}-${reloadToken}`}
              className={`player-iframe fit-${fit}`}
              src={trailerUrl}
              title={`${target.title} official trailer`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={() => setPlayerState("ready")}
            />
          )}

          {activeServer?.kind === "direct" && directUrl && (
            <video
              key={`${directUrl}-${reloadToken}`}
              className={`player-video fit-${fit}`}
              src={directUrl}
              controls
              autoPlay
              playsInline
              onLoadedMetadata={() => setPlayerState("ready")}
              onError={() => setPlayerState("error")}
              onTimeUpdate={(event) => {
                const video = event.currentTarget;
                if (!video.duration || !Number.isFinite(video.duration)) return;
                if (Date.now() - lastProgress.current < 5000) return;
                lastProgress.current = Date.now();
                library.setProgress(target.type, target.id, video.currentTime / video.duration);
              }}
              onEnded={() => {
                library.setProgress(target.type, target.id, 1);
                if (target.type === "tv") {
                  const hasNext = currentIndex >= 0 && currentIndex < episodes.length - 1;
                  if (settings.autoplayNext && hasNext) {
                    nextEpisode();
                  } else {
                    push("Episode finished.", "success");
                  }
                  return;
                }
                markWatched();
              }}
            />
          )}

          {loadingDetails && (
            <div className="player-loading">
              <Spinner label="Loading player" />
              <span>Getting the player ready…</span>
            </div>
          )}

          {!loadingDetails && !detailsError && servers.length > 0 && playerState === "loading" && (
            <div className="player-loading">
              <Spinner label="Loading stream" />
              <span>Loading stream…</span>
            </div>
          )}

          {!loadingDetails && !detailsError && servers.length > 0 && playerState === "error" && (
            <div className="player-error">
              <h3>The stream did not load</h3>
              <p>
                The provider did not respond in time. Check your connection, or try another server or
                episode.
              </p>
              <button type="button" className="btn btn-primary" onClick={retry}>
                <RotateCcw size={15} /> Retry
              </button>
              {activeServer?.kind === "trailer" && details?.trailerKey && (
                <a
                  className="btn btn-secondary"
                  href={`https://www.youtube.com/watch?v=${details.trailerKey}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open on YouTube
                </a>
              )}
            </div>
          )}

          {detailsError && (
            <div className="player-error">
              <h3>Could not load this title</h3>
              <p>{detailsError}</p>
              <button type="button" className="btn btn-primary" onClick={retry}>
                <RotateCcw size={15} /> Retry
              </button>
            </div>
          )}

          {!loadingDetails && !detailsError && servers.length === 0 && (
            <div className="player-error">
              <h3>No playable source</h3>
              <p>
                MaceFlix only plays official trailers and licensed streams. No official trailer was found
                for this title.
              </p>
              <button type="button" className="btn btn-secondary" onClick={close}>
                Back to MaceFlix
              </button>
            </div>
          )}
        </div>

        <footer className={`player-foot${playerState === "ready" ? " dim" : ""}`}>
          {target.type === "tv" ? (
            <>
              <button type="button" className="foot-btn" onClick={prevEpisode} disabled={currentIndex <= 0}>
                <SkipBack size={16} /> Previous
              </button>
              <button type="button" className="foot-btn" onClick={() => setDrawerOpen(true)}>
                <ListVideo size={16} /> Episodes
              </button>
              <button
                type="button"
                className="foot-btn"
                onClick={nextEpisode}
                disabled={episodesLoading || currentIndex < 0 || currentIndex >= episodes.length - 1}
              >
                Next <SkipForward size={16} />
              </button>
            </>
          ) : (
            <span className="foot-note">Official trailer · MaceFlix</span>
          )}
          <span className="spacer" />
          <button type="button" className="foot-btn" onClick={markWatched}>
            <Check size={16} /> Mark watched
          </button>
        </footer>

        {drawerOpen && (
          <aside className="episode-drawer" role="dialog" aria-label="Episodes">
            <header>
              <h3>Episodes</h3>
              <button type="button" className="player-icon-btn" onClick={() => setDrawerOpen(false)} aria-label="Close episodes">
                <X size={18} />
              </button>
            </header>
            <label className="drawer-season">
              <span>Season</span>
              <select
                value={season ?? ""}
                onChange={(event) => {
                  setSeason(Number(event.target.value));
                  setEpisode(undefined);
                  setEpisodeName(undefined);
                }}
              >
                {(details?.seasons ?? []).map((item) => (
                  <option key={item.number} value={item.number}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            {episodesLoading ? (
              <div className="drawer-loading">
                <Spinner label="Loading episodes" />
              </div>
            ) : (
              <ul className="episode-list">
                {episodes.map((item) => (
                  <li key={item.number}>
                    <button
                      type="button"
                      className={item.number === episode ? "active" : ""}
                      onClick={() => season !== undefined && switchEpisode(season, item)}
                    >
                      <span className="ep-thumb">
                        {item.still ? (
                          <img src={imageUrl(item.still, "w300") ?? ""} alt="" loading="lazy" />
                        ) : (
                          <span className="ep-thumb-fallback">{item.number}</span>
                        )}
                      </span>
                      <span className="ep-info">
                        <strong>
                          {item.number}. {item.name}
                        </strong>
                        <small>
                          {item.runtime ? `${item.runtime}m` : ""}
                          {item.runtime && item.airDate ? " · " : ""}
                          {item.airDate}
                        </small>
                        {item.overview && <p>{truncate(item.overview, 110)}</p>}
                      </span>
                    </button>
                  </li>
                ))}
                {!episodes.length && <li className="ep-empty">No episodes found for this season.</li>}
              </ul>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
