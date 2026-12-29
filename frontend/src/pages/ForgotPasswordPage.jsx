import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Compass, AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react';
import apiClient from '../api/apiClient';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice(null);
    if (!email.trim()) {
      setError('Please enter your account email address.');
      return;
    }
    setSubmitting(true);
    try {
      const { data } = await apiClient.post('/auth/forgot-password', { email: email.trim() });
      setNotice({
        configured: Boolean(data?.emailConfigured),
        message:
          data?.message ||
          'If an account exists for that email, a password reset link has been sent.',
      });
    } catch (err) {
      setError(err.message || 'Could not process your request right now.');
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
          Travel<span className="font-editorial text-3xl font-normal italic text-[#0D5C54]">AI</span>
        </span>
      </Link>

      <div className="card w-full max-w-md p-5 sm:p-6 shadow-editorial">
        <h1 className="font-editorial text-4xl font-normal text-[#0F172A]">Reset password</h1>
        <p className="mt-1.5 text-sm text-[#57534E]">
          Enter your email and we&apos;ll send a 15-minute link to choose a new password.
        </p>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div
            className={`mt-4 flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-sm ${
              notice.configured
                ? 'border-[#D2E7E3] bg-[#EAF4F2] text-[#0D5C54]'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            {notice.configured ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{notice.message}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="reset-email"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#57534E]/60" />
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input-field pl-10"
                required
              />
            </div>
          </div>

          <button type="submit" disabled={submitting} className="btn-primary h-10 w-full">
            {submitting ? 'Sending link...' : 'Send Reset Link'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-[#57534E]">
          <Link to="/login" className="inline-flex items-center gap-1 font-semibold text-[#0D5C54] hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
