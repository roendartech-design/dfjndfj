/**
 * Authorized media sources.
 *
 * MaceFlix ships with no third-party streaming embeds. The CineSrc,
 * BingeAPI and EmbedMaster style services are not licensed distributors, so
 * they are intentionally not wired in. Playback uses official trailers, and
 * the lists below let you plug in content you are authorized to stream or
 * offer offline.
 *
 * To add a licensed direct stream, map a catalogue key to an HTTPS video URL:
 *   AUTHORIZED_DIRECT_STREAMS["movie:550"] = "https://cdn.example.com/fight-club.mp4";
 * TV can be episode-specific, season-wide or series-wide (first match wins):
 *   AUTHORIZED_DIRECT_STREAMS["tv:1399:s1:e1"] = "https://cdn.example.com/got-s1e1.mp4";
 *   AUTHORIZED_DIRECT_STREAMS["tv:1399:s1"] = "https://cdn.example.com/got-s1.mp4";
 *   AUTHORIZED_DIRECT_STREAMS["tv:1399"] = "https://cdn.example.com/got.mp4";
 *
 * To enable offline downloads, add the host that serves your authorized
 * files. Downloads are refused for every other host.
 *   AUTHORIZED_DOWNLOAD_HOSTS.push("cdn.example.com");
 *
 * Also add that host to connect-src (and media-src for playback) in
 * netlify.toml, otherwise the production Content-Security-Policy blocks it.
 */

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
