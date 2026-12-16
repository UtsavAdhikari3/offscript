import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
const ControlDashboard = lazy(() => import('./pages/ControlDashboard'));
const Scoreboard = lazy(() => import('./pages/Scoreboard'));
import './styles/app.css';
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Suspense fallback={null}>
      {location.pathname === '/scoreboard' ? <Scoreboard /> : <ControlDashboard />}
    </Suspense>
  </React.StrictMode>,
);
