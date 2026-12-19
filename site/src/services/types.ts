export type MediaType = "movie" | "tv";

export interface Title {
  id: number;
  type: MediaType;
  title: string;
  poster: string | null;
  backdrop: string | null;
  year: string;
  rating: number;
  overview: string;
  genreIds: number[];
  adult?: boolean;
}

export interface Genre {
  id: number;
  name: string;
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  photo: string | null;
}

export interface Season {
  number: number;
  name: string;
  episodes: number;
  poster: string | null;
}

export interface Episode {
  number: number;
  name: string;
  overview: string;
  still: string | null;
  runtime: number | null;
  airDate: string;
}

export interface TitleDetail extends Title {
  runtime: number | null;
  genres: Genre[];
  tagline: string;
  status: string;
  cast: CastMember[];
  trailerKey: string | null;
  trailerName: string | null;
  similar: Title[];
  recommendations: Title[];
  seasons: Season[];
  seasonCount: number | null;
  episodeCount: number | null;
}

export interface HomeRow {
  id: string;
  title: string;
  items: Title[];
  ranked?: boolean;
}

export interface HomeFeed {
  hero: Title[];
  rows: HomeRow[];
}

export interface BrowseResult {
  items: Title[];
  totalPages: number;
}

export interface BrowseParams {
  genre?: number | null;
  page?: number;
  sort?: string;
  anime?: boolean;
  japaneseOnly?: boolean;
}
