import { ChevronLeft, ChevronRight } from "lucide-react";

function pageWindow(page: number, total: number): (number | "gap")[] {
  const pages = new Set<number>([1, total, page, page - 1, page + 1, page - 2, page + 2]);
  if (page <= 4) [2, 3, 4, 5].forEach((value) => pages.add(value));
  if (page >= total - 3) [total - 1, total - 2, total - 3, total - 4].forEach((value) => pages.add(value));

  const sorted = [...pages].filter((value) => value >= 1 && value <= total).sort((a, b) => a - b);
  const output: (number | "gap")[] = [];
  sorted.forEach((value, index) => {
    if (index > 0 && value - sorted[index - 1] > 1) output.push("gap");
    output.push(value);
  });
  return output;
}

export function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  const windowed = pageWindow(page, totalPages);

  return (
    <nav className="pagination" aria-label="Pages">
      <button type="button" className="page-btn" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page">
        <ChevronLeft size={16} />
      </button>
      {windowed.map((entry, index) =>
        entry === "gap" ? (
          <span key={`gap-${index}`} className="page-gap">
            …
          </span>
        ) : (
          <button
            key={entry}
            type="button"
            className={`page-btn${entry === page ? " active" : ""}`}
            aria-current={entry === page ? "page" : undefined}
            onClick={() => onChange(entry)}
          >
            {entry}
          </button>
        ),
      )}
      <button
        type="button"
        className="page-btn"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
        aria-label="Next page"
      >
        <ChevronRight size={16} />
      </button>
    </nav>
  );
}
