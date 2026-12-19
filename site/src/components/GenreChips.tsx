import type { Genre } from "../services/types";

export function GenreChips({
  genres,
  active,
  onChange,
  allLabel = "All",
}: {
  genres: Genre[];
  active: number | null;
  onChange: (genre: number | null) => void;
  allLabel?: string;
}) {
  return (
    <div className="chips" role="group" aria-label="Filter by genre">
      <button type="button" className={`chip${active === null ? " active" : ""}`} onClick={() => onChange(null)}>
        {allLabel}
      </button>
      {genres.map((genre) => (
        <button
          key={genre.id}
          type="button"
          className={`chip${active === genre.id ? " active" : ""}`}
          onClick={() => onChange(active === genre.id ? null : genre.id)}
        >
          {genre.name}
        </button>
      ))}
    </div>
  );
}
