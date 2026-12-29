import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { User, Mail, Lock, Compass, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import GoogleSignInButton from '../components/GoogleSignInButton';

export default function RegisterPage() {
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const { register, loginWithGoogle, loading } = useAuth();
  const navigate = useNavigate();
  const redirectTimerRef = useRef(null);

  const handleGoogleCredential = useCallback(
    async (credential) => {
      setError('');
      try {
        await loginWithGoogle(credential);
        navigate('/dashboard');
      } catch (err) {
        setError(err.message || 'Google sign-up failed.');
      }
    },
    [loginWithGoogle, navigate]
  );

  const handleGoogleError = useCallback((msg) => setError(msg), []);

  useEffect(() => () => {
    if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
  }, []);

  const update = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (form.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    try {
      const data = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      if (data.token) {
        navigate('/dashboard');
      } else {
        setSuccess('Account created! Redirecting to login...');
        redirectTimerRef.current = setTimeout(() => navigate('/login'), 1200);
      }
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
        <h1 className="font-editorial text-4xl font-normal text-[#0F172A]">Create your account</h1>
        <p className="mt-1.5 text-sm text-[#57534E]">
          Start planning thoughtful trips with clear budgets and live weather.
        </p>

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

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="name" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Full Name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#57534E]/60" />
              <input
                id="name"
                type="text"
                value={form.name}
                onChange={update('name')}
                placeholder="Aarav Sharma"
                className="input-field pl-10"
                required
              />
            </div>
          </div>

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
                value={form.email}
                onChange={update('email')}
                placeholder="you@example.com"
                className="input-field pl-10"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#57534E]/60" />
              <input
                id="password"
                type="password"
                value={form.password}
                onChange={update('password')}
                placeholder="Minimum 8 characters"
                className="input-field pl-10"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="confirmPassword" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Confirm Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#57534E]/60" />
              <input
                id="confirmPassword"
                type="password"
                value={form.confirmPassword}
                onChange={update('confirmPassword')}
                placeholder="Re-enter password"
                className="input-field pl-10"
                required
              />
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn-primary h-10 w-full">
            {loading ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <GoogleSignInButton
          onCredential={handleGoogleCredential}
          onError={handleGoogleError}
          text="signup_with"
        />

        <p className="mt-6 text-center text-sm text-[#57534E]">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#0D5C54] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
