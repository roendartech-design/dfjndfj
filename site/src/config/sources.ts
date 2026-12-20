/**
 * Authorized media sources + the three embed playback servers.
 *
 * Playback can use the embed servers below (server switcher 1/2/3), an
 * official trailer, or a licensed direct stream you control.
 *
 * To add a licensed direct stream, map a catalogue key to an HTTPS video URL:
 *   AUTHORIZED_DIRECT_STREAMS["movie:550"] = "https://cdn.example.com/fight-club.mp4";
 * TV can be episode-specific, season-wide or series-wide (first match wins):
 *   AUTHORIZED_DIRECT_STREAMS["tv:1399:s1:e1"] = "https://cdn.example.com/got-s1e1.mp4";
 *
 * To enable offline downloads, add the host that serves your authorized
 * files. Downloads are refused for every other host.
 *   AUTHORIZED_DOWNLOAD_HOSTS.push("cdn.example.com");
 */

export interface EmbedServer {
  id: string;
  label: string;
  buildMovie(tmdbId: number | string): string;
  buildTv(tmdbId: number | string, season: number, episode: number): string;
}

/** Embed playback providers, in server-switcher order (1, 2, 3). */
export const EMBED_SERVERS: EmbedServer[] = [
  {
    id: "cinesrc",
    label: "1",
    buildMovie: (id) => `https://cinesrc.st/embed/movie/${id}?autoplay=true&color=%23e50914`,
    buildTv: (id, s, e) =>
      `https://cinesrc.st/embed/tv/${id}?s=${s}&e=${e}&autoplay=true&color=%23e50914`,
  },
  {
    // Self-hosted Moviebox-API, bridged through the Pages Function so the
    // API host stays server-side and the MP4 is proxied same-origin.
    id: "moviebox",
    label: "2",
    buildMovie: (id) => `/api/moviebox/player?tmdb=${encodeURIComponent(String(id))}&type=movie`,
    buildTv: (id, s, e) =>
      `/api/moviebox/player?tmdb=${encodeURIComponent(String(id))}&type=tv&season=${s}&episode=${e}`,
  },
  {
    id: "bingeapi",
    label: "3",
    buildMovie: (id) => `https://bingeapi.st/embed/movie/${id}?color=e50914&autoplay=1`,
    buildTv: (id, s, e) => `https://bingeapi.st/embed/tv/${id}/${s}/${e}?color=e50914&autoplay=1`,
  },
  {
    id: "embedmaster",
    label: "4",
    buildMovie: (id) => `https://embedmaster.link/v2gxuj59nl18guyfoo/movie/${id}?autoplay=on`,
    buildTv: (id, s, e) => `https://embedmaster.link/v2gxuj59nl18guyfoo/tv/${id}/${s}/${e}?autoplay=on`,
  },
];

const LAST_SERVER_KEY = "maceflix:last-server";

export function embedUrlFor(
  server: EmbedServer,
  tmdbId: number | string,
  isTv: boolean,
  season = 1,
  episode = 1,
): string {
  return isTv ? server.buildTv(tmdbId, season, episode) : server.buildMovie(tmdbId);
}

export function getEmbedServer(id: string): EmbedServer {
  return EMBED_SERVERS.find((s) => s.id === id) ?? EMBED_SERVERS[0];
}

export function rememberServer(id: string): void {
  try {
    localStorage.setItem(LAST_SERVER_KEY, id);
  } catch {
    /* storage unavailable */
  }
}

export function lastServer(): EmbedServer {
  try {
    const saved = localStorage.getItem(LAST_SERVER_KEY);
    if (saved) return getEmbedServer(saved);
  } catch {
    /* storage unavailable */
  }
  return EMBED_SERVERS[0];
}

export const AUTHORIZED_DIRECT_STREAMS: Record<string, string> = {
  // "movie:123": "https://example.com/licensed/master.mp4",
};

export const AUTHORIZED_DOWNLOAD_HOSTS: string[] = [
  // "archive.org",
];

export interface AuthorizedDownload {
  id: string;
  title: string;
  poster: string | null;
  url: string;
  sizeLabel?: string;
}

/** Files you are licensed to offer for offline viewing. */
export const AUTHORIZED_DOWNLOADS: AuthorizedDownload[] = [
  // {
  //   id: "example-1",
  //   title: "Example public-domain film",
  //   poster: null,
  //   url: "https://cdn.example.com/example.mp4",
  // },
];

export function directStreamFor(
  type: string,
  id: number,
  season?: number,
  episode?: number,
): string | null {
  const keys: string[] = [];
  if (season !== undefined && episode !== undefined) keys.push(`${type}:${id}:s${season}:e${episode}`);
  if (season !== undefined) keys.push(`${type}:${id}:s${season}`);
  keys.push(`${type}:${id}`);
  for (const key of keys) {
    const url = AUTHORIZED_DIRECT_STREAMS[key];
    if (url) return url;
  }
  return null;
}
