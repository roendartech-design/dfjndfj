import { useEffect, useState } from "react";
import { useLibrary } from "../app/LibraryProvider";
import { Hero } from "../components/Hero";
import { MediaRow } from "../components/MediaRow";
import { EmptyState, ErrorState, HeroSkeleton, RowSkeleton } from "../components/States";
import { useAsync } from "../lib/useAsync";
import { seasonEpisodeLabel } from "../lib/format";
import { fetchGenreRow, fetchHomeFeed, HOME_GENRES } from "../services/tmdb";
import type { HomeRow } from "../services/types";

export function HomePage() {
  const feed = useAsync(fetchHomeFeed, []);
  const { library } = useLibrary();
  const [genreRows, setGenreRows] = useState<HomeRow[]>([]);
  const [genreLoading, setGenreLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setGenreLoading(true);
    (async () => {
      const results = await Promise.allSettled(HOME_GENRES.map((genre) => fetchGenreRow(genre)));
      if (!active) return;
      setGenreRows(
        results.flatMap((result) => (result.status === "fulfilled" && result.value ? [result.value] : [])),
      );
      setGenreLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const progressMap = Object.fromEntries(
    library.continueWatching.map((item) => [`${item.type}:${item.id}`, item.progress]),
  );

  return (
    <div className="home-page">
      {feed.loading && !feed.data && (
        <>
          <HeroSkeleton />
          <div className="page-pad">
            <RowSkeleton />
            <RowSkeleton />
          </div>
        </>
      )}

      {feed.error && !feed.data && (
        <div className="page-pad page-top">
          <ErrorState message={feed.error} onRetry={feed.reload} />
        </div>
      )}

      {feed.data && (
        <>
          <Hero items={feed.data.hero} />
          <div className="rows-stack page-pad">
            {library.continueWatching.length > 0 && (
              <MediaRow
                title="Continue Watching"
                items={library.continueWatching}
                progressMap={progressMap}
                captionFor={(item) => {
                  const entry = library.continueWatching.find((saved) => saved.type === item.type && saved.id === item.id);
                  return entry?.season !== undefined
                    ? seasonEpisodeLabel(entry.season, entry.episode)
                    : "Resume";
                }}
              />
            )}

            {library.myList.length > 0 && <MediaRow title="My List" items={library.myList} seeAllHref="/my-list" />}

            {library.watchAgain.length > 0 && (
              <MediaRow title="Watch Again" items={library.watchAgain} captionFor={() => "Finished"} />
            )}

            {feed.data.rows.map((row) => (
              <MediaRow key={row.id} title={row.title} items={row.items} ranked={row.ranked} />
            ))}

            {genreRows.map((row) => (
              <MediaRow key={row.id} title={row.title} items={row.items} />
            ))}

            {genreLoading && <RowSkeleton />}

            {!feed.data.rows.length && !library.myList.length && (
              <EmptyState
                title="The catalogue is quiet right now"
                message="No titles came back from the catalogue. Try again in a moment."
                action={
                  <button type="button" className="btn btn-secondary" onClick={feed.reload}>
                    Reload
                  </button>
                }
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
