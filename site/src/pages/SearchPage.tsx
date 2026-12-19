import { History, Search, ShieldAlert, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLibrary } from "../app/LibraryProvider";
import { MediaCard } from "../components/MediaCard";
import { Pagination } from "../components/Pagination";
import { EmptyState, ErrorState, GridSkeleton } from "../components/States";
import { useAsync } from "../lib/useAsync";
import { useDebounce } from "../lib/useDebounce";
import { searchTitles } from "../services/tmdb";

const SUGGESTIONS = ["Dune", "Stranger Things", "One Piece", "The Batman", "Studio Ghibli", "Breaking Bad"];

export function SearchPage() {
  const { library, rememberSearch, clearSearchHistory } = useLibrary();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [includeAdult, setIncludeAdult] = useState(false);
  const debounced = useDebounce(query.trim(), 400);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPage(1);
  }, [debounced, includeAdult]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const results = useAsync(
    () =>
      debounced.length >= 2
        ? searchTitles(debounced, page, includeAdult)
        : Promise.resolve(null),
    [debounced, page, includeAdult],
  );

  const showIdle = debounced.length < 2;
  const data = results.data;

  const submit = () => {
    if (query.trim().length >= 2) rememberSearch(query);
  };

  return (
    <div className="search-page page-pad">
      <form
        className="search-bar"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Search size={19} />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search movies, series, anime…"
          aria-label="Search"
          enterKeyHint="search"
        />
        {query && (
          <button type="button" className="icon-btn" onClick={() => setQuery("")} aria-label="Clear search">
            <X size={17} />
          </button>
        )}
      </form>

      {!showIdle && (
        <div className="search-filters">
          <button
            type="button"
            className={`chip${includeAdult ? " active" : ""}`}
            aria-pressed={includeAdult}
            onClick={() => setIncludeAdult((value) => !value)}
          >
            <ShieldAlert size={13} /> Include 18+ results
          </button>
          <span className="muted small">
            18+ titles stay out of browsing; they only appear in an explicit search when this is on.
          </span>
        </div>
      )}

      {showIdle && (
        <div className="search-idle">
          {library.searches.length > 0 && (
            <section>
              <div className="section-head">
                <h2>
                  <History size={16} /> Recent searches
                </h2>
                <button type="button" className="btn btn-ghost btn-sm" onClick={clearSearchHistory}>
                  Clear
                </button>
              </div>
              <div className="chips">
                {library.searches.map((entry) => (
                  <button key={entry} type="button" className="chip" onClick={() => setQuery(entry)}>
                    {entry}
                  </button>
                ))}
              </div>
            </section>
          )}
          <section>
            <div className="section-head">
              <h2>Popular searches</h2>
            </div>
            <div className="chips">
              {SUGGESTIONS.map((entry) => (
                <button key={entry} type="button" className="chip" onClick={() => setQuery(entry)}>
                  {entry}
                </button>
              ))}
            </div>
          </section>
          <p className="muted small">Type at least two characters. Results come from the whole catalogue.</p>
        </div>
      )}

      {!showIdle && results.loading && !data && <GridSkeleton cards={10} />}
      {!showIdle && results.error && <ErrorState message={results.error} onRetry={results.reload} />}

      {!showIdle && data && data.items.length === 0 && !results.loading && (
        <EmptyState
          icon={<Search size={26} />}
          title={`No results for “${debounced}”`}
          message="Check the spelling or try a shorter title."
        />
      )}

      {!showIdle && data && data.items.length > 0 && (
        <>
          <p className="search-count muted">
            Results for <strong>“{debounced}”</strong>
          </p>
          <div className="poster-grid">
            {data.items.map((item) => (
              <MediaCard key={`${item.type}-${item.id}`} item={item} badge={item.adult ? "18+" : undefined} />
            ))}
          </div>
          <Pagination page={page} totalPages={data.totalPages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
