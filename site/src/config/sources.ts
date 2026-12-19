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
 *
 * To enable offline downloads, add the host that serves your authorized
 * files. Downloads are refused for every other host.
 *   AUTHORIZED_DOWNLOAD_HOSTS.push("cdn.example.com");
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

export function directStreamFor(type: string, id: number): string | null {
  return AUTHORIZED_DIRECT_STREAMS[`${type}:${id}`] ?? null;
}
