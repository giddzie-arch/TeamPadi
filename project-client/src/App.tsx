import React, { useEffect, useState } from 'react';
import { Auth } from './components/Authcard';
import { Dashboard } from './components/Dashboard';
import { AcceptInvite } from './components/AcceptInvite';

const getInviteToken = (): boolean => {
  return window.location.pathname.endsWith('/accept-invite') &&
    Boolean(new URLSearchParams(window.location.search).get('token'));
};

export const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return Boolean(localStorage.getItem('auth_token')) && !getInviteToken();
  });
  const [inviteToken, setInviteToken] = useState<string>(() => {
    return getInviteToken()
      ? (new URLSearchParams(window.location.search).get('token') ?? '')
      : '';
  });

  useEffect(() => {
    const onUnauthorized = () => setIsAuthenticated(false);
    window.addEventListener('auth:unauthorized', onUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', onUnauthorized);
  }, []);

  if (inviteToken) {
    return (
      <AcceptInvite
        token={inviteToken}
        onSuccess={() => {
          setInviteToken('');
          setIsAuthenticated(true);
        }}
      />
    );
  }

  return (
    <div>
      {isAuthenticated ? (
        <Dashboard onLogout={() => setIsAuthenticated(false)} />
      ) : (
        <Auth onSuccess={() => setIsAuthenticated(true)} />
      )}
    </div>
  );
};

export default App;
