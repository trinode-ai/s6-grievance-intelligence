import React, { useEffect, useState } from 'react';
import {
  apiFetch,
  getConsumerToken,
  getProviderToken,
  setConsumerToken,
  setProviderToken,
} from './api';
import { LandingGateway } from './components/LandingGateway';
import { ConsumerAuth } from './components/ConsumerAuth';
import { ProviderAuth } from './components/ProviderAuth';
import { ConsumerPortal } from './components/ConsumerPortal';
import { ProviderPortal } from './components/ProviderPortal';

type AppView =
  | 'gateway'
  | 'consumer-auth'
  | 'provider-auth'
  | 'consumer-portal'
  | 'provider-portal';

function initialViewFromPath(): AppView {
  const p = window.location.pathname.toLowerCase();
  if (p.startsWith('/consumer')) {
    return getConsumerToken() ? 'consumer-portal' : 'consumer-auth';
  }
  if (p.startsWith('/provider') || p.startsWith('/department')) {
    return getProviderToken() ? 'provider-portal' : 'provider-auth';
  }
  return 'gateway';
}

export const App: React.FC = () => {
  const [view, setView] = useState<AppView>(initialViewFromPath);
  const [consumer, setConsumer] = useState<any>(null);
  const [employee, setEmployee] = useState<any>(null);
  const [hydrating, setHydrating] = useState(true);

  const navigate = (next: AppView) => {
    setView(next);
    const pathMap: Record<AppView, string> = {
      gateway: '/',
      'consumer-auth': '/consumer/login',
      'consumer-portal': '/consumer/portal',
      'provider-auth': '/provider/login',
      'provider-portal': '/provider/dashboard',
    };
    window.history.pushState({}, '', pathMap[next]);
  };

  useEffect(() => {
    const onPop = () => setView(initialViewFromPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Restore independent sessions on load
  useEffect(() => {
    (async () => {
      try {
        if (getConsumerToken()) {
          const c = await apiFetch('/api/auth/consumer/me', {}, 'consumer').catch(() => {
            setConsumerToken(null);
            return null;
          });
          setConsumer(c);
        }
        if (getProviderToken()) {
          const e = await apiFetch('/api/auth/provider/me', {}, 'provider').catch(() => {
            setProviderToken(null);
            return null;
          });
          setEmployee(e);
        }
      } finally {
        setHydrating(false);
      }
    })();
  }, []);

  if (hydrating) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm font-semibold text-slate-600">
        Initializing Electricity Complaint Management System...
      </div>
    );
  }

  if (view === 'consumer-auth' || (view === 'consumer-portal' && !consumer)) {
    return (
      <ConsumerAuth
        onAuthenticated={(c) => {
          setConsumer(c);
          navigate('consumer-portal');
        }}
        onBackToGateway={() => navigate('gateway')}
        onSwitchToProviderAuth={() => navigate('provider-auth')}
      />
    );
  }

  if (view === 'provider-auth' || (view === 'provider-portal' && !employee)) {
    return (
      <ProviderAuth
        onAuthenticated={(e) => {
          setEmployee(e);
          navigate('provider-portal');
        }}
        onBackToGateway={() => navigate('gateway')}
        onSwitchToConsumerAuth={() => navigate('consumer-auth')}
      />
    );
  }

  if (view === 'consumer-portal' && consumer) {
    return (
      <ConsumerPortal
        consumer={consumer}
        onLogout={() => {
          setConsumer(null);
          navigate('consumer-auth');
        }}
        onBackToGateway={() => navigate('gateway')}
      />
    );
  }

  if (view === 'provider-portal' && employee) {
    return (
      <ProviderPortal
        employee={employee}
        onLogout={() => {
          setEmployee(null);
          navigate('provider-auth');
        }}
        onBackToGateway={() => navigate('gateway')}
      />
    );
  }

  return (
    <LandingGateway
      onNavigate={navigate}
      hasConsumerSession={Boolean(consumer)}
      hasProviderSession={Boolean(employee)}
    />
  );
};
