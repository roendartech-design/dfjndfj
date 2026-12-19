import { Check, Play, Plus, Star } from "lucide-react";
import type { MouseEvent as ReactMouseEvent } from "react";
import { Link } from "react-router-dom";
import { useLibrary } from "../app/LibraryProvider";
import { usePlayer } from "../app/PlayerProvider";
import { useToast } from "../app/ToastProvider";
import { imageUrl } from "../services/tmdb";
import type { MediaType } from "../services/types";
import { toSavedTitle } from "../storage/library";

/** The minimum shape a card needs; full catalogue titles and saved entries both fit. */
export interface CardItem {
  id: number;
  type: MediaType;
  title: string;
  poster: string | null;
  year: string;
  rating: number;
  adult?: boolean;
}

export function MediaCard({
  item,
  rank,
  progress,
  caption,
  badge,
  onRemove,
}: {
  item: CardItem;
  rank?: number;
  progress?: number;
  caption?: string;
  badge?: string;
  onRemove?: () => void;
}) {
  const { inMyList, toggleMyList } = useLibrary();
  const { open } = usePlayer();
  const { push } = useToast();
  const saved = inMyList(item.type, item.id);
  const poster = imageUrl(item.poster, "w300");
  const href = `/title/${item.type}/${item.id}`;

  const quickPlay = (event: ReactMouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    open({ ...item, season: undefined, episode: undefined });
  };

  const quickSave = (event: ReactMouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const nowSaved = toggleMyList(toSavedTitle(item));
    push(nowSaved ? `Added “${item.title}” to My List` : `Removed “${item.title}” from My List`, nowSaved ? "success" : "default");
  };

  const remove = (event: ReactMouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    onRemove?.();
  };

  return (
    <div className={`media-card${rank ? " ranked" : ""}`}>
      {rank && (
        <span className="rank-number" aria-hidden="true">
          {rank}
        </span>
      )}
      <div className="poster-frame">
        <Link to={href} className="poster-link">
          {poster ? (
            <img src={poster} alt="" loading="lazy" decoding="async" />
          ) : (
            <span className="poster-fallback" aria-hidden="true">
              {item.title.slice(0, 1)}
            </span>
          )}
          {item.rating > 0 && (
            <span className="rating-badge">
              <Star size={10} fill="currentColor" /> {item.rating.toFixed(1)}
            </span>
          )}
          {badge && <span className="card-badge">{badge}</span>}
          {item.adult && <span className="card-badge adult">18+</span>}
          {typeof progress === "number" && (
            <span className="card-progress" aria-hidden="true">
              <span style={{ width: `${Math.round(progress * 100)}%` }} />
            </span>
          )}
          <span className="sr-only">
            {item.title}
            {item.year ? ` (${item.year})` : ""}, {item.type === "tv" ? "series" : "movie"}
          </span>
        </Link>

        <div className="card-overlay">
          <div className="card-actions">
            <button type="button" className="card-action primary" onClick={quickPlay} aria-label={`Play ${item.title}`}>
              <Play size={16} fill="currentColor" />
            </button>
            <button
              type="button"
              className="card-action"
              onClick={quickSave}
              aria-label={saved ? `Remove ${item.title} from My List` : `Add ${item.title} to My List`}
            >
              {saved ? <Check size={16} /> : <Plus size={16} />}
            </button>
            {onRemove && (
              <button type="button" className="card-action" onClick={remove} aria-label={`Remove ${item.title}`}>
                ×
              </button>
            )}
          </div>
        </div>
      </div>

      <Link to={href} className="card-meta">
        <p className="card-title">{item.title}</p>
        <p className="card-sub">{caption ?? [item.year, item.type === "tv" ? "Series" : "Movie"].filter(Boolean).join(" · ")}</p>
      </Link>
    </div>
  );
}
