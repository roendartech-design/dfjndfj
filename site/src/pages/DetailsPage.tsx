import { ArrowLeft, Check, Clock, Mic2, Play, Plus, Star } from "lucide-react";
import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useLibrary } from "../app/LibraryProvider";
import { usePlayer } from "../app/PlayerProvider";
import { useToast } from "../app/ToastProvider";
import { MediaRow } from "../components/MediaRow";
import { DetailsSkeleton, ErrorState, Spinner } from "../components/States";
import { formatRating, formatRuntime, formatYear, seasonEpisodeLabel } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import { fetchDetails, fetchSeason, imageUrl } from "../services/tmdb";
import type { MediaType } from "../services/types";
import { toSavedTitle } from "../storage/library";
import { useState } from "react";

export function DetailsPage() {
  const { type, id } = useParams<{ type: string; id: string }>();
  const mediaType: MediaType = type === "tv" ? "tv" : "movie";
  const numericId = Number(id);
  const navigate = useNavigate();
  const { open } = usePlayer();
  const { inMyList, toggleMyList, library } = useLibrary();
  const { push } = useToast();
  const [season, setSeason] = useState<number | null>(null);

  const details = useAsync(
    () =>
      Number.isFinite(numericId)
        ? fetchDetails(mediaType, numericId)
        : Promise.reject(new Error("That title does not exist.")),
    [mediaType, numericId],
  );

  useEffect(() => {
    setSeason(null);
  }, [mediaType, numericId]);

  useEffect(() => {
    if (details.data?.type === "tv" && season === null) {
      setSeason(details.data.seasons[0]?.number ?? 1);
    }
  }, [details.data, season]);

  useEffect(() => {
    if (details.data) document.title = `${details.data.title} - MaceFlix`;
    return () => {
      document.title = "MaceFlix - Stream More. Pay Less.";
    };
  }, [details.data]);

  const episodes = useAsync(
    () =>
      mediaType === "tv" && season !== null
        ? fetchSeason(numericId, season)
        : Promise.resolve([]),
    [mediaType, numericId, season],
  );

  if (details.loading && !details.data) {
    return (
      <div className="page-pad page-top">
        <DetailsSkeleton />
      </div>
    );
  }

  if (details.error || !details.data) {
    return (
      <div className="page-pad page-top">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate(-1)}>
          <ArrowLeft size={15} /> Back
        </button>
        <ErrorState message={details.error ?? "That title does not exist."} onRetry={details.reload} />
      </div>
    );
  }

  const title = details.data;
  const saved = inMyList(title.type, title.id);
  const backdrop = imageUrl(title.backdrop, "w1280") ?? imageUrl(title.poster, "w780");
  const poster = imageUrl(title.poster, "w500");
  const resume = library.continueWatching.find((entry) => entry.type === title.type && entry.id === title.id);

  const watch = () => {
    open({
      id: title.id,
      type: title.type,
      title: title.title,
      poster: title.poster,
      year: title.year,
      rating: title.rating,
      trailerKey: title.trailerKey,
      season: resume?.season ?? (title.type === "tv" ? (season ?? undefined) : undefined),
      episode: resume?.episode,
      episodeName: resume?.episodeName,
    });
  };

  const playEpisode = (number: number, name: string) => {
    open({
      id: title.id,
      type: title.type,
      title: title.title,
      poster: title.poster,
      year: title.year,
      rating: title.rating,
      trailerKey: title.trailerKey,
      season: season ?? undefined,
      episode: number,
      episodeName: name,
    });
  };

  const save = () => {
    const nowSaved = toggleMyList(toSavedTitle(title));
    push(nowSaved ? "Added to My List" : "Removed from My List", nowSaved ? "success" : "default");
  };

  const selectedSeason = title.seasons.find((item) => item.number === season);

  return (
    <div className="details-page">
      <div className="details-backdrop" aria-hidden="true">
        {backdrop && <img src={backdrop} alt="" />}
        <div className="details-scrim" />
      </div>

      <div className="details-content page-pad">
        <button type="button" className="back-btn" onClick={() => navigate(-1)} aria-label="Go back">
          <ArrowLeft size={17} /> Back
        </button>

        <section className="details-main">
          <div className="details-poster">
            {poster ? <img src={poster} alt={`${title.title} poster`} /> : <span>{title.title.slice(0, 1)}</span>}
          </div>

          <div className="details-info">
            <h1>{title.title}</h1>
            {title.tagline && <p className="tagline">“{title.tagline}”</p>}

            <div className="meta-line">
              <span className="meta-rating">
                <Star size={13} fill="currentColor" /> {formatRating(title.rating)}
              </span>
              <span>{formatYear(title.year)}</span>
              {title.type === "movie" && title.runtime ? (
                <span className="meta-runtime">
                  <Clock size={13} /> {formatRuntime(title.runtime)}
                </span>
              ) : null}
              {title.type === "tv" && (
                <span>
                  {title.seasonCount ?? title.seasons.length} season
                  {(title.seasonCount ?? title.seasons.length) === 1 ? "" : "s"}
                  {title.episodeCount ? ` · ${title.episodeCount} episodes` : ""}
                </span>
              )}
              <span className="quality">HD</span>
              <span className="type-pill">{title.type === "tv" ? "Series" : "Movie"}</span>
              {title.adult && <span className="type-pill adult">18+</span>}
            </div>

            <div className="detail-actions">
              <button type="button" className="btn btn-primary" onClick={watch}>
                <Play size={18} fill="currentColor" />
                {resume && title.type === "tv"
                  ? `Resume ${seasonEpisodeLabel(resume.season, resume.episode) || ""}`.trim()
                  : resume
                    ? "Resume"
                    : "Watch Now"}
              </button>
              <button type="button" className="btn btn-secondary" onClick={save} aria-pressed={saved}>
                {saved ? <Check size={17} /> : <Plus size={17} />} My List
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate(`/dub?name=${encodeURIComponent(title.title)}`)}
              >
                <Mic2 size={17} /> Dub
              </button>
            </div>

            {resume && (
              <p className="resume-note muted small">
                {title.type === "tv" && resume.season !== undefined
                  ? `You last watched ${seasonEpisodeLabel(resume.season, resume.episode)}${
                      resume.episodeName ? ` · ${resume.episodeName}` : ""
                    }`
                  : "Pick up where you left off"}
              </p>
            )}

            <p className="details-overview">{title.overview || "No description is available for this title yet."}</p>

            <div className="genre-row">
              {title.genres.map((genre) => (
                <span key={genre.id} className="chip static">
                  {genre.name}
                </span>
              ))}
            </div>

            {title.status && (
              <p className="details-status muted small">
                {title.status}
                {title.trailerKey ? " · Official trailer available" : " · No trailer available"}
              </p>
            )}
          </div>
        </section>

        {title.cast.length > 0 && (
          <section className="cast-section" aria-label="Cast">
            <h2>Cast</h2>
            <div className="cast-scroller">
              {title.cast.map((person) => {
                const photo = imageUrl(person.photo, "w185");
                return (
                  <div key={person.id} className="cast-card">
                    <span className="cast-photo">
                      {photo ? <img src={photo} alt="" loading="lazy" /> : <span>{person.name.slice(0, 1)}</span>}
                    </span>
                    <strong>{person.name}</strong>
                    {person.character && <small>{person.character}</small>}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {title.type === "tv" && title.seasons.length > 0 && (
          <section className="episodes-section" aria-label="Episodes">
            <div className="section-head">
              <h2>Episodes</h2>
              <label className="select-wrap">
                <select
                  value={season ?? ""}
                  onChange={(event) => setSeason(Number(event.target.value))}
                  aria-label="Select season"
                >
                  {title.seasons.map((item) => (
                    <option key={item.number} value={item.number}>
                      {item.name} ({item.episodes} episodes)
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {episodes.loading && !episodes.data?.length && (
              <div className="episodes-loading">
                <Spinner label="Loading episodes" />
              </div>
            )}
            {episodes.error && <p className="form-error">{episodes.error}</p>}

            <ul className="episode-cards">
              {(episodes.data ?? []).map((episode) => (
                <li key={episode.number}>
                  <button type="button" onClick={() => playEpisode(episode.number, episode.name)}>
                    <span className="episode-still">
                      {episode.still ? (
                        <img src={imageUrl(episode.still, "w300") ?? ""} alt="" loading="lazy" />
                      ) : (
                        <span className="episode-still-fallback">{episode.number}</span>
                      )}
                      <span className="episode-play">
                        <Play size={16} fill="currentColor" />
                      </span>
                    </span>
                    <span className="episode-copy">
                      <span className="episode-title">
                        <strong>
                          {episode.number}. {episode.name}
                        </strong>
                        {episode.runtime ? <small>{episode.runtime}m</small> : null}
                      </span>
                      {episode.airDate && <small className="muted">{episode.airDate}</small>}
                      {episode.overview && <p>{episode.overview}</p>}
                    </span>
                  </button>
                </li>
              ))}
              {!episodes.loading && !(episodes.data ?? []).length && (
                <li className="muted small">
                  {selectedSeason ? `No episodes listed for ${selectedSeason.name}.` : "No episodes listed."}
                </li>
              )}
            </ul>
          </section>
        )}

        {title.recommendations.length > 0 && <MediaRow title="More like this" items={title.recommendations} />}
        {title.similar.length > 0 && <MediaRow title="Similar titles" items={title.similar} />}
      </div>
    </div>
  );
}
