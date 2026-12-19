import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { useRef } from "react";
import { Link } from "react-router-dom";
import { MediaCard, type CardItem } from "./MediaCard";
import { RowSkeleton } from "./States";

export function MediaRow({
  title,
  items,
  ranked = false,
  loading = false,
  error = null,
  onRetry,
  seeAllHref,
  progressMap,
  captionFor,
}: {
  title: string;
  items: CardItem[];
  ranked?: boolean;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  seeAllHref?: string;
  progressMap?: Record<string, number>;
  captionFor?: (item: CardItem) => string | undefined;
}) {
  const scroller = useRef<HTMLDivElement>(null);

  const scroll = (direction: 1 | -1) => {
    const element = scroller.current;
    if (!element) return;
    element.scrollBy({ left: direction * element.clientWidth * 0.85, behavior: "smooth" });
  };

  return (
    <section className="media-row" aria-label={title}>
      <div className="row-head">
        <h2>{title}</h2>
        {seeAllHref && (
          <Link to={seeAllHref} className="row-see-all">
            See all
          </Link>
        )}
      </div>

      {loading ? (
        <RowSkeleton />
      ) : error ? (
        <div className="row-error">
          <span>{error}</span>
          {onRetry && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onRetry}>
              <RotateCcw size={14} /> Retry
            </button>
          )}
        </div>
      ) : items.length === 0 ? null : (
        <div className="row-shell">
          <button type="button" className="row-arrow left" onClick={() => scroll(-1)} aria-label={`Scroll ${title} left`}>
            <ChevronLeft size={22} />
          </button>
          <div className="row-scroller" ref={scroller}>
            {items.map((item, index) => (
              <MediaCard
                key={`${item.type}-${item.id}`}
                item={item}
                rank={ranked ? index + 1 : undefined}
                progress={progressMap?.[`${item.type}:${item.id}`]}
                caption={captionFor?.(item)}
              />
            ))}
          </div>
          <button type="button" className="row-arrow right" onClick={() => scroll(1)} aria-label={`Scroll ${title} right`}>
            <ChevronRight size={22} />
          </button>
        </div>
      )}
    </section>
  );
}
