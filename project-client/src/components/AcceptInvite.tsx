import React, { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import api from '../api/client';
import type { AuthResponse } from '../types/index';

interface AcceptInviteProps {
  token: string;
  onSuccess: () => void;
}

interface InvitationPreview {
  email: string;
  role: 'owner' | 'admin' | 'member';
  organization_name: string;
  registered: boolean;
}

const MailIcon: React.FC = () => (
  <div className="mx-auto h-12 w-12 rounded-full bg-blue-100 flex items-center justify-center mb-4">
    <svg className="h-6 w-6 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
    </svg>
  </div>
);

export const AcceptInvite: React.FC<AcceptInviteProps> = ({ token, onSuccess }) => {
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [previewError, setPreviewError] = useState('');
  const [isLogin, setIsLogin] = useState<boolean>(false);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [validationErrors, setValidationErrors] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(false);

  // Load invitation details (public endpoint)
  useEffect(() => {
    api
      .get<InvitationPreview>(`/organization/invitations/${token}`)
      .then((res) => {
        setPreview(res.data);
      })
      .catch((err: any) => {
        setPreviewError(err.response?.data?.message || 'This invitation is invalid or has expired.');
      });
  }, [token]);

  // Already signed in? Just accept the invitation and go to the dashboard
  useEffect(() => {
    if (!localStorage.getItem('auth_token') || !preview) return;

    api
      .post('/organization/invitations/accept', { token })
      .then(() => {
        window.history.replaceState({}, '', '/'); // clean ?token out of the URL
        onSuccess();
      })
      .catch((err: any) => {
        // If the signed-in account doesn't match the invite email, force sign-out flow
        if (err.response?.status === 403) {
          localStorage.removeItem('auth_token');
          window.dispatchEvent(new Event('auth:unauthorized'));
          setIsLogin(true);
        } else {
          setPreviewError(err.response?.data?.message || 'Failed to accept the invitation.');
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview]);

  const handleAfterAuth = async (accessToken: string) => {
    localStorage.setItem('auth_token', accessToken);
    try {
      await api.post('/organization/invitations/accept', { token });
    } catch (err: any) {
      // Registration already attaches the user; a mismatch means something changed server-side
      setPreviewError(err.response?.data?.message || 'Failed to accept the invitation.');
      localStorage.removeItem('auth_token');
      return;
    }
    window.history.replaceState({}, '', '/');
    onSuccess();
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage('');
    setValidationErrors({});
    setLoading(true);

    try {
      const alreadyRegistered = preview?.registered ?? false;
      const endpoint = isLogin || alreadyRegistered ? '/login' : '/register';

      const payload = isLogin || alreadyRegistered
        ? { email: preview?.email, password }
        : {
            name,
            email: preview?.email,
            password,
            password_confirmation: passwordConfirmation,
            invitation_token: token,
          };

      const { data } = await api.post<AuthResponse>(endpoint, payload);
      await handleAfterAuth(data.token);
    } catch (err: any) {
      if (err.response?.status === 422) {
        setErrorMessage(err.response.data.message || 'Validation error.');
        setValidationErrors(err.response.data.errors || {});
      } else if (err.response?.status === 401 || err.response?.status === 404) {
        setErrorMessage(err.response.data.message || 'Invalid credentials.');
      } else {
        setErrorMessage('Unable to connect to the server. Please verify the API container is running.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (previewError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="max-w-md w-full bg-white p-8 rounded-xl shadow-md border border-gray-100 text-center">
          <MailIcon />
          <h2 className="text-xl font-bold text-gray-900">Invitation Unavailable</h2>
          <p className="mt-2 text-sm text-gray-600">{previewError}</p>
          <button
            onClick={() => (window.location.href = '/')}
            className="mt-6 px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-semibold hover:bg-blue-700"
          >
            Go to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-6 bg-white p-8 rounded-xl shadow-md border border-gray-100">
        <div className="text-center">
          <MailIcon />
          <h2 className="text-2xl font-extrabold text-gray-900 tracking-tight mb-1">
            Invitation to join {preview?.organization_name || 'a workspace'}
          </h2>
          <p className="text-sm text-gray-600">
            {preview ? (
              <>
                You’ve been invited as{' '}
                <span className="font-semibold text-blue-700 capitalize">{preview.role}</span> using{' '}
                <span className="font-semibold">{preview.email}</span>
              </>
            ) : (
              'Verifying invitation...'
            )}
          </p>
        </div>

        {errorMessage && (
          <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-md">
            <p className="text-sm text-red-700">{errorMessage}</p>
          </div>
        )}

        {preview && Object.keys(validationErrors).length > 0 && (
          <div className="text-xs text-red-600 space-y-1">
            {Object.entries(validationErrors).map(([field, errors]) => (
              <p key={field}>{errors[0]}</p>
            ))}
          </div>
        )}

        {preview && (
          <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
            {!isLogin && !preview.registered && (
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-gray-700">
                  Full Name
                </label>
                <input
                  id="name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Mercer"
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-sm"
                />
              </div>
            )}

            {/* Email is fixed to the invited address */}
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                Email Address
              </label>
              <input
                id="email"
                type="email"
                disabled
                value={preview.email}
                className="mt-1 block w-full px-3 py-2 border border-gray-200 rounded-md shadow-sm bg-gray-100 text-gray-500 text-sm"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                {isLogin || preview.registered ? 'Password' : 'Choose a Password'}
              </label>
              <div className="relative mt-1">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="block w-full px-3 py-2 pr-10 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-gray-400 hover:text-gray-700"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {!isLogin && !preview.registered && (
              <div>
                <label htmlFor="password_confirmation" className="block text-sm font-medium text-gray-700">
                  Confirm Password
                </label>
                <input
                  id="password_confirmation"
                  type="password"
                  required
                  value={passwordConfirmation}
                  onChange={(e) => setPasswordConfirmation(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-sm"
                />
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                {loading
                  ? 'Processing...'
                  : isLogin || preview.registered
                  ? 'Sign In & Join Team'
                  : 'Create Account & Join Team'}
              </button>
            </div>
          </form>
        )}

        {preview && preview.registered && !isLogin && (
          <p className="text-center text-xs text-gray-500">
            An account already exists for this email — you’ll sign in with your existing password.
          </p>
        )}

        {preview && !preview.registered && (
          <div className="text-center pt-2">
            <button
              type="button"
              onClick={() => setIsLogin((prev) => !prev)}
              className="text-sm text-blue-600 hover:text-blue-500 font-medium"
            >
              {isLogin ? 'New here? Create an account instead' : 'Already have an account? Sign in'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default AcceptInvite;
