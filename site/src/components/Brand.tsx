export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand" role="img" aria-label="MaceFlix">
      <svg className="brand-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <rect width="64" height="64" rx="14" fill="#0b0b0f" />
        <path d="M15 49V15h9l8 14 8-14h9v34h-9V30l-8 13-8-13v19z" fill="#e50914" />
      </svg>
      {!compact && (
        <span className="brand-word" aria-hidden="true">
          MACE<span>FLIX</span>
        </span>
      )}
    </span>
  );
}
