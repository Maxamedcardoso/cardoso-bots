import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-24 text-center">
      <p className="font-mono text-sm font-semibold text-cyan-400">404 · Route Not Found</p>
      <h1 className="mt-3 font-display text-4xl font-bold text-white">Page Not Found</h1>
      <p className="mt-3 text-slate-400">
        The page you requested does not exist in the CARDOSO BOTS platform.
      </p>
      <Link to="/" className="btn-primary mt-6">
        <ArrowLeft className="h-4 w-4" />
        <span>Return to Home</span>
      </Link>
    </div>
  );
}
