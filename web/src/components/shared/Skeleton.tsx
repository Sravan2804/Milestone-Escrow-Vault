export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md ${className}`}
      style={{ backgroundColor: 'var(--bg-subtle)' }}
    />
  );
}
