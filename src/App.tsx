import { useCallback, useEffect, useState } from 'react';
import { AdminPortal } from './components/AdminPortal';
import { AuthViews } from './components/AuthViews';
import { LandingPage } from './components/LandingPage';
import { SpecialistPortal } from './components/SpecialistPortal';
import { UserPortal } from './components/UserPortal';
import { apiRequest, setAuthToken } from './lib/api';
import type { AppRoute, AuthUser } from './types';

function normalizePath(pathname: string): AppRoute {
  if (pathname === '/admin' || pathname === '/panel') return pathname;
  if (pathname === '/login') return '/login';
  if (pathname === '/register') return '/register';
  if (pathname === '/forgot-password') return '/forgot-password';
  if (pathname === '/portal') return '/portal';
  if (pathname === '/specialist') return '/specialist';
  return '/';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => normalizePath(window.location.pathname));
  const [user, setUser] = useState<AuthUser | null>(null);

  const navigate = useCallback((nextRoute: AppRoute) => {
    window.history.pushState({}, '', nextRoute);
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  async function refreshCurrentUser() {
    try {
      const res = await apiRequest<{ user: AuthUser }>('/auth/me');
      setUser(res.user);
    } catch {
      // Ignore if session expired
    }
  }

  function handleLogout() {
    setAuthToken(null);
    setUser(null);
    if (route === '/admin' || route === '/panel') {
      navigate('/');
    } else {
      navigate('/login');
    }
  }

  function handleUserAuthenticated(loggedUser: AuthUser) {
    setUser(loggedUser);
    if (loggedUser.role === 'super_admin') {
      navigate('/admin');
    } else if (['specialist', 'intake_officer', 'org_manager'].includes(loggedUser.role)) {
      navigate('/specialist');
    } else {
      navigate('/portal');
    }
  }

  // Strictly isolated admin routes (/admin or /panel)
  if (route === '/admin' || route === '/panel') {
    return (
      <AdminPortal
        currentUser={user}
        onAuthenticated={handleUserAuthenticated}
        onLogout={handleLogout}
      />
    );
  }

  if (route === '/portal') {
    if (!user) {
      return <AuthViews mode="login" onNavigate={navigate} onAuthenticated={handleUserAuthenticated} />;
    }
    return <UserPortal user={user} onLogout={handleLogout} onUserRefresh={refreshCurrentUser} />;
  }

  if (route === '/specialist') {
    if (!user || !['specialist', 'intake_officer', 'org_manager', 'super_admin'].includes(user.role)) {
      return <AuthViews mode="login" onNavigate={navigate} onAuthenticated={handleUserAuthenticated} />;
    }
    return <SpecialistPortal user={user} onLogout={handleLogout} />;
  }

  if (route === '/login') {
    return <AuthViews mode="login" onNavigate={navigate} onAuthenticated={handleUserAuthenticated} />;
  }

  if (route === '/register') {
    return <AuthViews mode="register" onNavigate={navigate} onAuthenticated={handleUserAuthenticated} />;
  }

  if (route === '/forgot-password') {
    return <AuthViews mode="forgot-password" onNavigate={navigate} onAuthenticated={handleUserAuthenticated} />;
  }

  return <LandingPage onNavigate={navigate} />;
}
