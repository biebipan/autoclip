import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import { AppModeContext } from './AppContext';
import { detectMode } from './api/client';
import type { AppMode } from './types';
import './styles/base.css';
import './styles/layout.css';
import './styles/a11y.css';

async function bootstrap(): Promise<void> {
  const mode: AppMode = await detectMode();
  const root = document.getElementById('root');
  if (!root) throw new Error('root_not_found');
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <AppModeContext.Provider value={mode}>
        <HashRouter>
          <App />
        </HashRouter>
      </AppModeContext.Provider>
    </React.StrictMode>,
  );
}

void bootstrap();
