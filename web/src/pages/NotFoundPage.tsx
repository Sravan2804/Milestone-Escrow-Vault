import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-24 text-center sm:px-6">
      <p className="font-mono text-sm font-semibold" style={{ color: 'var(--accent)' }}>
        404
      </p>
      <h1 className="mt-2 text-2xl font-medium" style={{ color: 'var(--text-primary)' }}>
        Page not found
      </h1>
      <p className="mt-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
        That route does not exist. Head back to the vault dashboard or start from the homepage.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link to="/dashboard" className="btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold">
          <ArrowLeft className="h-4 w-4" />
          Go to Dashboard
        </Link>
        <Link to="/" className="btn-secondary rounded-lg px-4 py-2 text-sm font-medium">
          Home
        </Link>
      </div>
    </div>
  );
}
