import type {
  BrowseParams,
  BrowseResult,
  CastMember,
  Episode,
  Genre,
  HomeFeed,
  HomeRow,
  MediaType,
  Season,
  Title,
  TitleDetail,
} from "./types";

/**
 * Client for the TMDB catalogue.
 *
 * All requests go through the Netlify Function at /.netlify/functions/tmdb,
 * which holds the credentials server-side. The browser never sees a TMDB key.
 */

const API_PATH = "/.netlify/functions/tmdb";
const CACHE_TTL_MS = 10 * 60 * 1000;

export type ImageSize = "w185" | "w300" | "w500" | "w780" | "w1280" | "original";

export function imageUrl(path: string | null | undefined, size: ImageSize = "w500"): string | null {
  return path ? `https://image.tmdb.org/t/p/${size}${path}` : null;
}

export function titleKey(item: { type: MediaType; id: number }): string {
  return `${item.type}:${item.id}`;
}

export class TmdbError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = "TmdbError";
    this.status = status;
  }
}

const cache = new Map<string, { at: number; data: unknown }>();

async function tmdbGet<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const search = new URLSearchParams({ path });
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const cacheKey = search.toString();

  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data as T;

  let response: Response;
  try {
    response = await fetch(`${API_PATH}?${cacheKey}`);
  } catch {
    throw new TmdbError("Could not reach the movie catalogue. Check your connection and try again.");
  }

  if (!response.ok) {
    let message = "The movie catalogue is unavailable right now.";
    try {
      const body = (await response.json()) as { error?: string };
      if (body?.error) message = body.error;
    } catch {
      /* ignore */
    }
    throw new TmdbError(message, response.status);
  }

  const data = (await response.json()) as T;
  cache.set(cacheKey, { at: Date.now(), data });
  // Keep the in-memory cache small.
  if (cache.size > 200) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  return data;
}

interface RawItem {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  overview?: string;
  genre_ids?: number[];
  adult?: boolean;
}

interface RawPage {
  page?: number;
  results: RawItem[];
  total_pages?: number;
}

export function mapTitle(raw: RawItem, fallback: MediaType | null = null): Title | null {
  let type: MediaType | null = fallback;
  if (raw.media_type === "movie" || raw.media_type === "tv") type = raw.media_type;
  else if (raw.media_type) return null; // people, collections, ...
  if (!type) return null;

  const date = raw.release_date ?? raw.first_air_date ?? "";
  return {
    id: raw.id,
    type,
    title: raw.title ?? raw.name ?? "Untitled",
    poster: raw.poster_path ?? null,
    backdrop: raw.backdrop_path ?? null,
    year: date.slice(0, 4),
    rating: Math.round((raw.vote_average ?? 0) * 10) / 10,
    overview: raw.overview ?? "",
    genreIds: raw.genre_ids ?? [],
    adult: Boolean(raw.adult),
  };
}

export function rowsFromResults(
  results: RawItem[],
  fallback: MediaType | null,
  options: { hideAdult?: boolean; requirePoster?: boolean } = {},
): Title[] {
  const { hideAdult = true, requirePoster = true } = options;
  return results
    .filter((raw) => !(hideAdult && raw.adult))
    .map((raw) => mapTitle(raw, fallback))
    .filter((title): title is Title => title !== null && (!requirePoster || title.poster !== null));
}

const ANIME_GENRE = 16;

/** Genres used for the home-page category rows (movie ids). */
export const HOME_GENRES: Genre[] = [
  { id: 28, name: "Action" },
  { id: 35, name: "Comedy" },
  { id: 27, name: "Horror" },
  { id: 878, name: "Sci-Fi" },
  { id: 16, name: "Animation" },
];

export async function fetchHomeFeed(): Promise<HomeFeed> {
  const [trending, popularMovies, popularTv, topRated, nowPlaying, airingToday, anime] = await Promise.all([
    tmdbGet<RawPage>("/trending/all/day"),
    tmdbGet<RawPage>("/movie/popular"),
    tmdbGet<RawPage>("/tv/popular"),
    tmdbGet<RawPage>("/movie/top_rated"),
    tmdbGet<RawPage>("/movie/now_playing"),
    tmdbGet<RawPage>("/tv/airing_today"),
    tmdbGet<RawPage>("/discover/tv", { with_genres: ANIME_GENRE, sort_by: "popularity.desc" }),
  ]);

  const trend = rowsFromResults(trending.results, null);
  const hero = trend.filter((item) => item.backdrop).slice(0, 6);

  const rows: HomeRow[] = [
    { id: "top10", title: "Top 10 Today", items: trend.slice(0, 10), ranked: true },
    { id: "trending-movies", title: "Trending Movies", items: trend.filter((item) => item.type === "movie") },
    { id: "trending-series", title: "Trending Series", items: trend.filter((item) => item.type === "tv") },
    { id: "popular-movies", title: "Popular Movies", items: rowsFromResults(popularMovies.results, "movie") },
    { id: "popular-tv", title: "Popular TV Shows", items: rowsFromResults(popularTv.results, "tv") },
    { id: "new-releases", title: "New Releases", items: rowsFromResults(nowPlaying.results, "movie") },
    { id: "top-rated", title: "Top Rated", items: rowsFromResults(topRated.results, "movie") },
    { id: "airing-today", title: "Airing Today", items: rowsFromResults(airingToday.results, "tv") },
    { id: "anime", title: "Anime Spotlight", items: rowsFromResults(anime.results, "tv") },
  ].filter((row) => row.items.length > 0);

  return { hero, rows };
}

/** Genre rows are loaded separately so the main home feed renders first. */
export async function fetchGenreRow(genre: Genre): Promise<HomeRow | null> {
  const data = await tmdbGet<RawPage>("/discover/movie", {
    with_genres: genre.id,
    sort_by: "popularity.desc",
    include_adult: "false",
    "vote_count.gte": 40,
  });
  const items = rowsFromResults(data.results, "movie");
  return items.length ? { id: `genre-${genre.id}`, title: genre.name, items } : null;
}

export async function fetchGenres(type: MediaType): Promise<Genre[]> {
  const data = await tmdbGet<{ genres: Genre[] }>(`/genre/${type}/list`);
  const hidden = type === "tv" ? [10767, 10763] : [];
  return data.genres.filter((genre) => !hidden.includes(genre.id));
}

export async function fetchBrowse(type: MediaType, params: BrowseParams = {}): Promise<BrowseResult> {
  const query: Record<string, string | number> = {
    sort_by: params.sort ?? "popularity.desc",
    page: params.page ?? 1,
    include_adult: "false",
    "vote_count.gte": 25,
  };

  const genres = new Set<string>();
  if (params.anime) genres.add(String(ANIME_GENRE));
  if (params.genre) genres.add(String(params.genre));
  if (genres.size) query.with_genres = [...genres].join(",");
  if (params.japaneseOnly) query.with_original_language = "ja";
  if (type === "tv") query.without_genres = "10767,10763";

  const data = await tmdbGet<RawPage>(`/discover/${type}`, query);
  return {
    items: rowsFromResults(data.results, type),
    totalPages: Math.min(data.total_pages ?? 1, 500),
  };
}

export async function searchTitles(query: string, page = 1, includeAdult = false): Promise<BrowseResult> {
  const data = await tmdbGet<RawPage>("/search/multi", {
    query,
    page,
    include_adult: includeAdult ? "true" : "false",
  });
  // Titles only (never people), no poster requirement, adult flags kept so the
  // UI can badge them; browsing rows hide them.
  const items = data.results
    .map((raw) => mapTitle(raw, null))
    .filter((title): title is Title => title !== null);
  return { items, totalPages: Math.min(data.total_pages ?? 1, 500) };
}

interface RawDetail extends RawItem {
  runtime?: number | null;
  episode_run_time?: number[];
  genres?: Genre[];
  tagline?: string;
  status?: string;
  credits?: {
    cast?: { id: number; name: string; character?: string; profile_path?: string | null }[];
  };
  videos?: {
    results?: { key: string; site: string; type: string; official?: boolean; name?: string }[];
  };
  similar?: RawPage;
  recommendations?: RawPage;
  number_of_seasons?: number;
  number_of_episodes?: number;
  seasons?: { season_number: number; name: string; episode_count: number; poster_path?: string | null }[];
}

/** Picks the best official YouTube trailer for a title. */
export function pickTrailer(videos: NonNullable<RawDetail["videos"]>["results"]): {
  key: string;
  name: string;
} | null {
  const youtube = (videos ?? []).filter((video) => video.site === "YouTube" && video.key);
  const preferred =
    youtube.find((video) => video.type === "Trailer" && video.official) ??
    youtube.find((video) => video.type === "Trailer") ??
    youtube.find((video) => video.type === "Teaser") ??
    youtube[0];
  return preferred ? { key: preferred.key, name: preferred.name ?? "Official trailer" } : null;
}

export async function fetchDetails(type: MediaType, id: number | string): Promise<TitleDetail> {
  const raw = await tmdbGet<RawDetail>(`/${type}/${id}`, {
    append_to_response: "credits,videos,similar,recommendations",
  });
  const base = mapTitle({ ...raw, media_type: type }, type);
  if (!base) throw new TmdbError("Title not found.", 404);

  const trailer = pickTrailer(raw.videos?.results);

  const cast: CastMember[] = (raw.credits?.cast ?? []).slice(0, 20).map((person) => ({
    id: person.id,
    name: person.name,
    character: person.character ?? "",
    photo: person.profile_path ?? null,
  }));

  const seasons: Season[] = (raw.seasons ?? [])
    .filter((season) => season.season_number > 0)
    .map((season) => ({
      number: season.season_number,
      name: season.name,
      episodes: season.episode_count,
      poster: season.poster_path ?? null,
    }));

  const recommendations = rowsFromResults(raw.recommendations?.results ?? [], type).slice(0, 18);
  const recommendationKeys = new Set(recommendations.map(titleKey));
  const similar = rowsFromResults(raw.similar?.results ?? [], type)
    .filter((item) => !recommendationKeys.has(titleKey(item)))
    .slice(0, 18);

  return {
    ...base,
    genreIds: (raw.genres ?? []).map((genre) => genre.id),
    genres: raw.genres ?? [],
    runtime: raw.runtime ?? raw.episode_run_time?.[0] ?? null,
    tagline: raw.tagline ?? "",
    status: raw.status ?? "",
    cast,
    trailerKey: trailer?.key ?? null,
    trailerName: trailer?.name ?? null,
    similar,
    recommendations,
    seasons,
    seasonCount: raw.number_of_seasons ?? null,
    episodeCount: raw.number_of_episodes ?? null,
  };
}

interface RawEpisode {
  episode_number: number;
  name?: string;
  overview?: string;
  still_path?: string | null;
  runtime?: number | null;
  air_date?: string | null;
}

export async function fetchSeason(tvId: number, season: number): Promise<Episode[]> {
  const data = await tmdbGet<{ episodes?: RawEpisode[] }>(`/tv/${tvId}/season/${season}`);
  return (data.episodes ?? []).map((episode) => ({
    number: episode.episode_number,
    name: episode.name ?? `Episode ${episode.episode_number}`,
    overview: episode.overview ?? "",
    still: episode.still_path ?? null,
    runtime: episode.runtime ?? null,
    airDate: episode.air_date ?? "",
  }));
}
