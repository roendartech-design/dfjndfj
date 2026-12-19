export interface PlayerServer {
  id: string;
  label: string;
  kind: "trailer" | "direct";
}

/**
 * The server switcher only lists sources that can legally play the content:
 * the official trailer and, when configured, a licensed direct stream.
 */
export function availableServers(options: {
  hasTrailer: boolean;
  directUrl: string | null;
}): PlayerServer[] {
  const servers: PlayerServer[] = [];
  if (options.hasTrailer) servers.push({ id: "trailer", label: "Official Trailer", kind: "trailer" });
  if (options.directUrl) servers.push({ id: "direct", label: "Licensed Stream", kind: "direct" });
  return servers;
}

export const DEFAULT_SERVER = "trailer";
