import { Info, Play } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { usePlayer } from "../app/PlayerProvider";
import { useSettings } from "../app/SettingsProvider";
import { imageUrl } from "../services/tmdb";
import type { Title } from "../services/types";
import { Brand } from "./Brand";

export function Hero({ items }: { items: Title[] }) {
  const [index, setIndex] = useState(0);
  const { open } = usePlayer();
  const { settings } = useSettings();
  const count = items.length;

  useEffect(() => {
    setIndex(0);
  }, [items]);

  useEffect(() => {
    if (count < 2 || settings.reducedMotion) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % count), 8000);
    return () => window.clearInterval(timer);
  }, [count, settings.reducedMotion]);

  const active = useMemo(() => (count ? items[index % count] : null), [items, index, count]);
  if (!active) return null;

  const backdrop = imageUrl(active.backdrop, "w1280");

  return (
    <section className="hero" aria-label="Featured">
      {backdrop && (
        <img
          key={`${active.type}-${active.id}`}
          className="hero-backdrop"
          src={backdrop}
          alt=""
          fetchPriority="high"
          draggable={false}
        />
      )}
      <div className="hero-scrim" aria-hidden="true" />
      <div className="hero-content">
        <p className="hero-kicker">
          <Brand compact />
          <span>{active.type === "tv" ? "MACEFLIX SERIES" : "MACEFLIX FILM"}</span>
        </p>
        <h1 className="hero-title">{active.title}</h1>
        <p className="hero-meta">
          <span className="match">MaceFlix pick</span>
          <span>{active.year || "New"}</span>
          {active.rating > 0 && <span className="hero-rating">★ {active.rating.toFixed(1)}</span>}
          <span className="hero-type">{active.type === "tv" ? "Series" : "Movie"}</span>
        </p>
        <p className="hero-overview">{active.overview || "A new story is waiting on MaceFlix."}</p>
        <div className="hero-actions">
          <button type="button" className="btn btn-primary" onClick={() => open(active)}>
            <Play size={18} fill="currentColor" /> Watch Now
          </button>
          <Link
            to={`/title/${active.type}/${active.id}`}
            className="btn btn-secondary"
            aria-label={`More Info about ${active.title}`}
          >
            <Info size={17} /> More Info<span className="sr-only"> about {active.title}</span>
          </Link>
        </div>
      </div>
      {count > 1 && (
        <div className="hero-dots" role="tablist" aria-label="Featured titles">
          {items.map((item, dotIndex) => (
            <button
              key={`${item.type}-${item.id}`}
              type="button"
              role="tab"
              aria-selected={dotIndex === index % count}
              aria-label={`Show ${item.title}`}
              className={dotIndex === index % count ? "active" : ""}
              onClick={() => setIndex(dotIndex)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
