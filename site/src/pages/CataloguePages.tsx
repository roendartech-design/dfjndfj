import { SlidersHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import { GenreChips } from "../components/GenreChips";
import { MediaCard } from "../components/MediaCard";
import { Pagination } from "../components/Pagination";
import { EmptyState, ErrorState, GridSkeleton } from "../components/States";
import { useAsync } from "../lib/useAsync";
import { fetchBrowse, fetchGenres } from "../services/tmdb";
import type { MediaType } from "../services/types";

export type CatalogueMode = "movies" | "series" | "anime";

const SORTS = [
  { id: "popularity.desc", label: "Popular" },
  { id: "vote_average.desc", label: "Top rated" },
] as const;

export function CataloguePage({ mode }: { mode: CatalogueMode }) {
  const isAnime = mode === "anime";
  const [animeType, setAnimeType] = useState<MediaType>("tv");
  const [genre, setGenre] = useState<number | null>(null);
  const [sort, setSort] = useState("popularity.desc");
  const [japaneseOnly, setJapaneseOnly] = useState(false);
  const [page, setPage] = useState(1);

  const type: MediaType = mode === "movies" ? "movie" : mode === "series" ? "tv" : animeType;

  const genres = useAsync(() => fetchGenres(type), [type]);
  const browse = useAsync(
    () => fetchBrowse(type, { genre, page, sort, anime: isAnime, japaneseOnly }),
    [type, genre, page, sort, japaneseOnly],
  );

  useEffect(() => {
    setPage(1);
    setGenre(null);
  }, [type]);

  const heading = mode === "movies" ? "Movies" : mode === "series" ? "Series" : "Anime";
  const sub =
    mode === "movies"
      ? "Every kind of film, from blockbusters to hidden gems."
      : mode === "series"
        ? "Shows to binge, from the trending to the timeless."
        : "Animation from around the world - series and films.";

  const sortOptions = [
    ...SORTS,
    {
      id: type === "movie" ? "primary_release_date.desc" : "first_air_date.desc",
      label: "Newest",
    },
  ];

  return (
    <div className="catalogue-page page-pad">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Browse</p>
          <h1>{heading}</h1>
          <p className="muted">{sub}</p>
        </div>
      </header>

      {isAnime && (
        <div className="segmented" role="tablist" aria-label="Anime type">
          <button type="button" role="tab" aria-selected={type === "tv"} onClick={() => setAnimeType("tv")}>
            Series
          </button>
          <button type="button" role="tab" aria-selected={type === "movie"} onClick={() => setAnimeType("movie")}>
            Movies
          </button>
        </div>
      )}

      <div className="filter-bar">
        <div className="filter-scroll">
          <GenreChips genres={genres.data ?? []} active={genre} onChange={setGenre} />
        </div>
        <div className="filter-controls">
          {isAnime && (
            <button
              type="button"
              className={`chip${japaneseOnly ? " active" : ""}`}
              onClick={() => setJapaneseOnly((value) => !value)}
              aria-pressed={japaneseOnly}
            >
              Japan only
            </button>
          )}
          <label className="select-wrap">
            <SlidersHorizontal size={14} />
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              aria-label="Sort titles"
            >
              {sortOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {browse.loading && !browse.data && <GridSkeleton />}

      {browse.error && !browse.data && <ErrorState message={browse.error} onRetry={browse.reload} />}

      {browse.data && browse.data.items.length === 0 && (
        <EmptyState
          title="Nothing matches those filters"
          message="Try another genre or sort, or clear the filters."
          action={
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setGenre(null);
                setJapaneseOnly(false);
                setSort("popularity.desc");
              }}
            >
              Clear filters
            </button>
          }
        />
      )}

      {browse.data && browse.data.items.length > 0 && (
        <>
          <div className="poster-grid">
            {browse.data.items.map((item) => (
              <MediaCard key={`${item.type}-${item.id}`} item={item} />
            ))}
          </div>
          <Pagination
            page={page}
            totalPages={browse.data.totalPages}
            onChange={(next) => {
              setPage(next);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        </>
      )}
    </div>
  );
}

export function MoviesPage() {
  return <CataloguePage mode="movies" />;
}

export function SeriesPage() {
  return <CataloguePage mode="series" />;
}

export function AnimePage() {
  return <CataloguePage mode="anime" />;
}
