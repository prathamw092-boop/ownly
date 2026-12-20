import { Fragment, useEffect, useRef, useState } from 'react';
import { Mail, Lock, Eye, EyeOff, ArrowRight, AlertCircle } from 'lucide-react';
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
} from 'firebase/auth';
import { auth, googleProvider } from '../config/firebase';
import { apiRequest } from '../api/client';

const ringSizes = [300, 372, 452, 542, 644, 758, 884, 1000];

export default function LoginView({ onLogin }) {
  const portalRef = useRef(null);
  const [mode, setMode] = useState('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const portal = portalRef.current;
    if (!portal) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let frame;
    let px = 0;
    let py = 0;
    let targetX = 0;
    let targetY = 0;

    const handlePointerMove = (e) => {
      targetX = (e.clientX / window.innerWidth) * 2 - 1;
      targetY = (e.clientY / window.innerHeight) * 2 - 1;
    };

    const animate = () => {
      px += (targetX - px) * 0.05;
      py += (targetY - py) * 0.05;
      portal.style.setProperty('--tx', `${px * -14}px`);
      portal.style.setProperty('--ty', `${py * -10}px`);
      frame = requestAnimationFrame(animate);
    };

    window.addEventListener('pointermove', handlePointerMove);
    frame = requestAnimationFrame(animate);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      cancelAnimationFrame(frame);
    };
  }, []);

  const formatAuthError = (err) => {
    const code = err?.code || '';
    if (code === 'auth/invalid-credential' || code === 'auth/user-not-found' || code === 'auth/wrong-password') {
      return 'Invalid email or password. Click "Create account" above to sign up.';
    }
    if (code === 'auth/email-already-in-use') return 'An account with this email already exists.';
    if (code === 'auth/weak-password') return 'Password must be at least 6 characters.';
    if (code === 'auth/popup-closed-by-user') return 'Google sign-in popup was closed.';
    return err?.message || 'Authentication failed';
  };

  const exchangeFirebaseToken = async (firebaseUser) => {
    const idToken = await firebaseUser.getIdToken();
    const data = await apiRequest('/auth/firebase', {
      method: 'POST',
      body: JSON.stringify({ idToken, fullName: fullName || firebaseUser.displayName, role: 'data_subject' }),
    });
    localStorage.setItem('ownly_token', data.token);
    onLogin(data.user);
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await exchangeFirebaseToken(result.user);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const cred =
        mode === 'login'
          ? await signInWithEmailAndPassword(auth, email, password)
          : await createUserWithEmailAndPassword(auth, email, password);
      await exchangeFirebaseToken(cred.user);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      ref={portalRef}
      className="relative min-h-screen overflow-hidden bg-[#F5F1E9] text-[#171916] flex flex-col justify-between px-6 py-8 md:px-12"
    >
      {/* Animated Orbital Rings */}
      <svg
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[1400px] h-[1400px] opacity-40"
        style={{ transform: 'translate(calc(-50% + var(--tx, 0px)), calc(-50% + var(--ty, 0px)))' }}
        viewBox="0 0 2000 2000"
        aria-hidden="true"
      >
        <circle
          cx="1000"
          cy="1000"
          r="300"
          fill="none"
          stroke="#193B29"
          strokeWidth="1.5"
          style={{ transformOrigin: '1000px 1000px', animation: 'floo-wave 6s ease-out infinite' }}
        />
        {ringSizes.map((radius, index) => {
          const length = 9 + (index % 3) * 5;
          return (
            <Fragment key={radius}>
              <circle cx="1000" cy="1000" r={radius} fill="none" stroke="#E2DFD7" strokeWidth="1" />
              <circle
                cx="1000"
                cy="1000"
                r={radius}
                fill="none"
                stroke="#193B29"
                strokeWidth="1.5"
                pathLength="100"
                strokeDasharray={`${length} ${100 - length}`}
                style={{
                  transformOrigin: '1000px 1000px',
                  animation: `floo-orbit ${38 + index * 12}s linear infinite ${index % 2 ? 'reverse' : ''}`,
                  animationDelay: `${-index * 7.3}s`,
                }}
              />
            </Fragment>
          );
        })}
      </svg>

      {/* Header */}
      <header className="relative z-10 flex items-center justify-between">
        <a href="/" className="flex items-center">
          <img src="/ownly-logo.png" alt="OWNLY" className="h-7 w-auto mix-blend-multiply" />
        </a>
        <div className="text-xs text-[#888A80] flex items-center gap-2">
          <span>{mode === 'login' ? 'New to OWNLY?' : 'Already have an account?'}</span>
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError('');
            }}
            className="text-[#193B29] font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer"
          >
            <span>{mode === 'login' ? 'Create account' : 'Sign in'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Sign-in Column */}
      <main className="relative z-10 w-full max-w-sm mx-auto my-auto py-10 space-y-5" style={{ animation: 'floo-rise 0.6s ease both' }}>
        <div className="text-center space-y-1.5">
          <h1 className="text-4xl font-bold tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
            {mode === 'login' ? 'Welcome back.' : 'Create account.'}
          </h1>
          <p className="text-sm text-[#888A80]">Your Data. Your Rights. Your Control.</p>
        </div>

        {error && (
          <div className="p-3 border border-red-300 bg-red-50 text-red-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleEmailSubmit} className="space-y-3 bg-white/90 backdrop-blur-sm border border-[#E2DFD7] p-6">
          {mode === 'register' && (
            <div className="flex items-center gap-2.5 px-3 py-2.5 border border-[#E2DFD7] bg-[#F5F1E9]">
              <input
                type="text"
                placeholder="Full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full bg-transparent text-xs focus:outline-none"
              />
            </div>
          )}

          <div className="flex items-center gap-2.5 px-3 py-2.5 border border-[#E2DFD7] bg-[#F5F1E9] focus-within:border-[#193B29]">
            <Mail className="w-4 h-4 text-[#888A80] shrink-0" />
            <input
              type="email"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full bg-transparent text-xs focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2.5 px-3 py-2.5 border border-[#E2DFD7] bg-[#F5F1E9] focus-within:border-[#193B29]">
            <Lock className="w-4 h-4 text-[#888A80] shrink-0" />
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full bg-transparent text-xs focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              className="text-[#888A80] hover:text-[#171916] cursor-pointer"
              aria-label="Toggle password visibility"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-[#193B29] text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#122B1E] transition-colors disabled:opacity-50 cursor-pointer"
          >
            <span>{loading ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-3 py-1 text-[11px] text-[#888A80]">
            <span className="flex-1 h-px bg-[#E2DFD7]" />
            <span>or</span>
            <span className="flex-1 h-px bg-[#E2DFD7]" />
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full py-2.5 px-4 border border-[#E2DFD7] bg-white hover:border-[#171916] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.4a4.6 4.6 0 0 1-2 3v2.6h3.3c1.9-1.8 2.9-4.4 2.9-7.5Z" />
              <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.4l-3.3-2.6c-.9.6-2.1 1-3.4 1a5.9 5.9 0 0 1-5.5-4.1H3.1v2.7A10 10 0 0 0 12 22Z" />
              <path fill="#FBBC05" d="M6.5 13.9a6 6 0 0 1 0-3.8V7.4H3.1a10 10 0 0 0 0 9.2l3.4-2.7Z" />
              <path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.9 1.5l2.9-2.9A9.8 9.8 0 0 0 3.1 7.4l3.4 2.7A5.9 5.9 0 0 1 12 6Z" />
            </svg>
            <span>Continue with Google</span>
          </button>
        </form>
      </main>

      {/* Footer */}
      <footer className="relative z-10 flex items-center justify-between text-xs text-[#888A80]">
        <span>OWNLY Privacy Governance</span>
        <div className="flex gap-4">
          <a href="#" className="hover:text-[#171916]">Terms</a>
          <a href="#" className="hover:text-[#171916]">Privacy</a>
        </div>
      </footer>
    </div>
  );
}
