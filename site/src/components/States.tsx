import { Clapperboard, RotateCcw, WifiOff } from "lucide-react";
import type { ReactNode } from "react";

export function Spinner({ label = "Loading" }: { label?: string }) {
  return <span className="spinner" role="status" aria-label={label} />;
}

export function CardSkeleton() {
  return (
    <div className="card-skeleton" aria-hidden="true">
      <div className="skeleton poster-shimmer" />
      <div className="skeleton line-shimmer" style={{ width: "70%" }} />
      <div className="skeleton line-shimmer" style={{ width: "45%" }} />
    </div>
  );
}

export function RowSkeleton({ cards = 8 }: { cards?: number }) {
  return (
    <div className="row-skeleton" aria-hidden="true">
      {Array.from({ length: cards }, (_, index) => (
        <CardSkeleton key={index} />
      ))}
    </div>
  );
}

export function GridSkeleton({ cards = 12 }: { cards?: number }) {
  return (
    <div className="poster-grid" aria-hidden="true">
      {Array.from({ length: cards }, (_, index) => (
        <CardSkeleton key={index} />
      ))}
    </div>
  );
}

export function HeroSkeleton() {
  return (
    <div className="hero-skeleton" aria-hidden="true">
      <div className="skeleton hero-shimmer" />
    </div>
  );
}

export function DetailsSkeleton() {
  return (
    <div className="details-skeleton" aria-hidden="true">
      <div className="skeleton details-backdrop-shimmer" />
      <div className="details-skeleton-body">
        <div className="skeleton" style={{ width: 180, height: 260, borderRadius: 14 }} />
        <div className="details-skeleton-lines">
          <div className="skeleton line-shimmer" style={{ width: "55%", height: 34 }} />
          <div className="skeleton line-shimmer" style={{ width: "30%" }} />
          <div className="skeleton line-shimmer" style={{ width: "85%" }} />
          <div className="skeleton line-shimmer" style={{ width: "70%" }} />
        </div>
      </div>
    </div>
  );
}

export function PageLoader({ label = "Loading" }: { label?: string }) {
  return (
    <div className="page-loader">
      <Spinner label={label} />
      <p>{label}…</p>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon?: ReactNode;
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div className="state-panel">
      <div className="state-icon">{icon ?? <Clapperboard size={26} />}</div>
      <h3>{title}</h3>
      <p>{message}</p>
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="state-panel">
      <div className="state-icon">
        <WifiOff size={26} />
      </div>
      <h3>Something went wrong</h3>
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-secondary" onClick={onRetry}>
          <RotateCcw size={15} />
          Try again
        </button>
      )}
    </div>
  );
}
