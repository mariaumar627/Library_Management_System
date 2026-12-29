import { useState } from 'react';
import { apiRequest } from '../api';
import Icon from './Icon';
import './AuthPage.css';

const CURRENT_YEAR = new Date().getFullYear();

function AuthPage({ setupRequired, initialError, onAuthenticated }) {
  const resetToken = new URLSearchParams(window.location.search).get('resetToken') || '';
  const [mode, setMode] = useState(resetToken ? 'reset' : setupRequired ? 'setup' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [notice, setNotice] = useState('');
  const [developmentResetUrl, setDevelopmentResetUrl] = useState('');

  const isSetup = mode === 'setup';
  const isForgot = mode === 'forgot';
  const isReset = mode === 'reset';
  const needsPassword = !isForgot;
  const title = isSetup ? 'Create your admin account' : isForgot ? 'Reset your password' : isReset ? 'Choose a new password' : 'Welcome back';
  const subtitle = isSetup
    ? 'Set up the one-time administrator account for your library.'
    : isForgot
      ? 'Get a secure link to get back into your account. During local development, the link appears here.'
      : isReset
        ? 'Choose a strong password you have not used before.'
        : 'Sign in to keep your library running beautifully.';

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setDevelopmentResetUrl('');

    if ((isSetup || isReset) && password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      if (isForgot) {
        const result = await apiRequest('/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setNotice(result.message);
        setDevelopmentResetUrl(result.developmentResetUrl || '');
      } else if (isReset) {
        const result = await apiRequest('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token: resetToken, password }),
        });
        window.history.replaceState({}, '', window.location.pathname);
        setPassword('');
        setConfirmPassword('');
        setMode('login');
        setNotice(result.message);
      } else {
        const result = await apiRequest(isSetup ? '/auth/setup' : '/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        onAuthenticated(result.user);
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  function switchMode(nextMode) {
    setError('');
    setNotice('');
    setDevelopmentResetUrl('');
    setPassword('');
    setConfirmPassword('');
    setMode(nextMode);
  }

  return (
    <main className="auth-shell">
      <section className="auth-showcase">
        <div className="auth-orb auth-orb-one" />
        <div className="auth-orb auth-orb-two" />
        <div className="auth-brand">
          <span className="auth-brand-mark"><Icon name="book" size={23} strokeWidth={2.2} /></span>
          <span><strong>BookNest</strong><small>LIBRARY MANAGER</small></span>
        </div>
        <div className="auth-showcase-copy">
          <span className="auth-kicker"><Icon name="sparkles" size={15} /> YOUR LIBRARY, REIMAGINED</span>
          <h1>Make room for<br /><em>great stories.</em></h1>
          <p>A calmer, brighter way to organize your books and care for your readers.</p>
          <div className="auth-feature-list">
            <span><Icon name="check" size={16} /> Your collection, always in order</span>
            <span><Icon name="check" size={16} /> Every checkout, easy to track</span>
            <span><Icon name="check" size={16} /> Your readers, all in one place</span>
          </div>
        </div>
        <div className="auth-book-art" aria-hidden="true">
          <span className="auth-art-star star-left"><Icon name="sparkles" size={22} /></span>
          <span className="auth-art-book art-book-lilac" />
          <span className="auth-art-book art-book-orange" />
          <span className="auth-art-book art-book-mint"><Icon name="book" size={38} /></span>
          <span className="auth-art-caption">A world between<br />the covers.</span>
          <span className="auth-art-star star-right"><Icon name="sparkles" size={17} /></span>
        </div>
        <div className="auth-showcase-footer"><span /> Made for curious minds</div>
      </section>

      <section className="auth-panel">
        <div className="auth-panel-top"><span>LIBRARY ADMIN</span><span className="auth-secure"><Icon name="shield" size={15} /> Secure access</span></div>
        <div className="auth-card">
          <div className={`auth-heading-icon ${isSetup ? 'setup-icon' : isForgot || isReset ? 'reset-icon' : ''}`}>
            <Icon name={isSetup ? 'key' : isForgot || isReset ? 'lock' : 'book'} size={23} />
          </div>
          <p className="auth-eyebrow">{isSetup ? 'FIRST-TIME SETUP' : isForgot || isReset ? 'ACCOUNT RECOVERY' : 'YOUR READING ROOM'}</p>
          <h2>{title}</h2>
          <p className="auth-subtitle">{subtitle}</p>

          {error && <div className="auth-message auth-error" role="alert">{error}</div>}
          {notice && <div className="auth-message auth-success" role="status">{notice}</div>}
          {developmentResetUrl && (
            <a className="auth-dev-reset-link" href={developmentResetUrl}>
              Open password reset page <Icon name="arrow" size={16} />
            </a>
          )}

          <form className="auth-form" onSubmit={handleSubmit}>
            {!isReset && (
              <label className="auth-field">
                <span>Email address</span>
                <span className="auth-input-wrap">
                  <Icon name="mail" size={17} />
                  <input
                    type="email"
                    autoComplete="email"
                    placeholder="you@yourlibrary.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </span>
              </label>
            )}
            {needsPassword && (
              <label className="auth-field">
                <span>{isSetup ? 'Create password' : isReset ? 'New password' : 'Password'}</span>
                <span className="auth-input-wrap">
                  <Icon name="lock" size={17} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isSetup || isReset ? 'new-password' : 'current-password'}
                    placeholder="At least 8 characters"
                    minLength="8"
                    maxLength="128"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                  <button
                    className="password-visibility"
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    <Icon name={showPassword ? 'eyeOff' : 'eye'} size={17} />
                  </button>
                </span>
              </label>
            )}
            {(isSetup || isReset) && (
              <label className="auth-field">
                <span>Confirm password</span>
                <span className="auth-input-wrap">
                  <Icon name="lock" size={17} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Enter it one more time"
                    minLength="8"
                    maxLength="128"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                  />
                </span>
              </label>
            )}
            {!isSetup && !isForgot && !isReset && (
              <div className="auth-form-options">
                <span><Icon name="shield" size={14} /> Protected administrator account</span>
                <button type="button" onClick={() => switchMode('forgot')}>Forgot password?</button>
              </div>
            )}
            <button className="auth-submit" type="submit" disabled={busy}>
              <span>{busy ? 'Please wait…' : isSetup ? 'Create admin account' : isForgot ? 'Send reset link' : isReset ? 'Update password' : 'Sign in'}</span>
              {!busy && <Icon name="arrow" size={18} />}
            </button>
          </form>

          {isSetup && <p className="auth-setup-note"><Icon name="shield" size={15} /> This one-time setup creates the only administrator account.</p>}
          {(isForgot || isReset) && (
            <button className="auth-back-link" type="button" onClick={() => switchMode('login')}>← Back to sign in</button>
          )}
          {!isSetup && !isForgot && !isReset && (
            <p className="auth-help">Need access? Contact your library administrator.</p>
          )}
        </div>
        <div className="auth-panel-footer"><span>© {CURRENT_YEAR} BookNest</span><span>Thoughtfully organized reading.</span></div>
      </section>
    </main>
  );
}

export default AuthPage;
