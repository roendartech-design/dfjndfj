export function formatRuntime(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return "";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours}h ${rest}m` : `${rest}m`;
}

export function formatYear(year: string | null | undefined): string {
  return year && year !== "0" ? year : "Coming soon";
}

export function formatRating(rating: number | null | undefined): string {
  return rating && rating > 0 ? rating.toFixed(1) : "N/A";
}

export function mediaLabel(type: string): string {
  return type === "tv" ? "Series" : "Movie";
}

export function initials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "?";
  return trimmed.slice(0, 1).toUpperCase();
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export function seasonEpisodeLabel(season?: number, episode?: number): string {
  if (season === undefined || episode === undefined) return "";
  return `S${season} · E${episode}`;
}
