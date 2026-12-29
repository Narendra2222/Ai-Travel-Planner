import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, Compass, AlertCircle, CheckCircle2 } from 'lucide-react';
import apiClient from '../api/apiClient';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const navigate = useNavigate();
  const timerRef = useRef(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!token) {
      setError('This reset link is missing its token. Request a new password reset link.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await apiClient.post('/auth/reset-password', {
        token,
        newPassword: password,
      });
      setSuccess(data?.message || 'Password updated! Redirecting to sign in...');
      timerRef.current = setTimeout(() => navigate('/login'), 1500);
    } catch (err) {
      setError(err.message || 'Could not reset your password. Please request a new link.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF9F6] px-4 py-8">
      <Link to="/" className="mb-6 flex items-center gap-2.5 text-2xl font-bold text-[#0F172A]">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0D5C54] text-white shadow-sm">
          <Compass className="h-5 w-5" />
        </span>
        <span>
          Voyage<span className="font-editorial text-3xl font-normal italic text-[#0D5C54]">AI</span>
        </span>
      </Link>

      <div className="card w-full max-w-md p-5 sm:p-6 shadow-editorial">
        <h1 className="font-editorial text-4xl font-normal text-[#0F172A]">Set new password</h1>
        <p className="mt-1.5 text-sm text-[#57534E]">
          Choose a strong password (at least 8 characters) for your VoyageAI account.
        </p>

        {!token && !error && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Invalid reset link.{' '}
              <Link to="/forgot-password" className="font-semibold underline">
                Request a new one
              </Link>
              .
            </span>
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#D2E7E3] bg-[#EAF4F2] px-3.5 py-2.5 text-sm text-[#0D5C54]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="new-password"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]"
            >
              New Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#57534E]/60" />
              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="input-field pl-10"
                required
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="confirm-new-password"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]"
            >
              Confirm Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#57534E]/60" />
              <input
                id="confirm-new-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="input-field pl-10"
                required
              />
            </div>
          </div>

          <button type="submit" disabled={submitting || !token} className="btn-primary h-10 w-full">
            {submitting ? 'Updating password...' : 'Update Password'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-[#57534E]">
          <Link to="/login" className="font-semibold text-[#0D5C54] hover:underline">
            Return to Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
