import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, Compass, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import GoogleSignInButton from '../components/GoogleSignInButton';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const { login, loginWithGoogle, loading } = useAuth();
  const navigate = useNavigate();

  const handleGoogleCredential = useCallback(
    async (credential) => {
      setError('');
      try {
        await loginWithGoogle(credential);
        navigate('/dashboard');
      } catch (err) {
        setError(err.message || 'Google sign-in failed.');
      }
    },
    [loginWithGoogle, navigate]
  );

  const handleGoogleError = useCallback((msg) => setError(msg), []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    try {
      await login(email.trim(), password);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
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
        <h1 className="font-editorial text-4xl font-normal text-[#0F172A]">Welcome back</h1>
        <p className="mt-1.5 text-sm text-[#57534E]">
          Sign in to access your saved trips, preferences, and smart plans.
        </p>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="email" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#57534E]/60" />
              <input
                id="email"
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

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-[#0D5C54] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#57534E]/60" />
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="input-field pl-10"
                required
              />
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn-primary h-10 w-full">
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <GoogleSignInButton
          onCredential={handleGoogleCredential}
          onError={handleGoogleError}
          text="signin_with"
        />

        <p className="mt-6 text-center text-sm text-[#57534E]">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-semibold text-[#0D5C54] hover:underline">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
