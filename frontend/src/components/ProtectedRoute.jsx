import { Link } from 'react-router-dom';
import { Lock, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, requireAdmin = false }) {
  const { isAuthenticated, user } = useAuth();
  const role = String(user?.role || '').toUpperCase();
  const isAdmin = role === 'ADMIN' || role === 'ROLE_ADMIN';

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="card max-w-md text-center">
          <Lock className="mx-auto h-10 w-10 text-navy-700" />
          <h2 className="mt-4 text-xl font-bold text-navy-900">Sign in required</h2>
          <p className="mt-2 text-sm text-slate-600">
            Please log in to access your personalized travel workspace.
          </p>
          <Link to="/login" className="btn-primary mt-5 w-full">
            Go to Login
          </Link>
        </div>
      </div>
    );
  }

  if (requireAdmin && !isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="card max-w-md text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <h2 className="mt-4 text-xl font-bold text-navy-900">Admin access only</h2>
          <p className="mt-2 text-sm text-slate-600">
            This dashboard is restricted to administrators. Regular user accounts cannot view or
            manage admin controls.
          </p>
          <Link to="/dashboard" className="btn-primary mt-5 w-full">
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return children;
}
