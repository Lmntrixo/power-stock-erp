import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import {BrowserRouter} from 'react-router-dom'
import './index.css'
import App from './App.jsx'

import * as Sentry from "@sentry/react";

if (import.meta.env.VITE_SENTRY_DSN) {
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    environment: import.meta.env.MODE,
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration(),
    ],
    tracesSampleRate: 0.1,
    tracePropagationTargets: [/^https:\/\/63\.179\.5\.229\.sslip\.io\/api/],
    replaysSessionSampleRate: 0.0,
    replaysOnErrorSampleRate: 1.0,
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>

     <Sentry.ErrorBoundary
      fallback={
        <div style={{ padding: "2rem", textAlign: "center" }}>
          <h2>Une erreur inattendue est survenue</h2>
          <p>L'équipe technique a été notifiée automatiquement.</p>
          <button onClick={() => window.location.reload()}>Recharger l'application</button>
        </div>
      }
    >
  <App />
</Sentry.ErrorBoundary>

    </BrowserRouter>
  </StrictMode>,
)
