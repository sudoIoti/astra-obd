import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { getSetting } from './db';
import { applyTheme, type ThemePref } from './theme';

applyTheme('system');
getSetting<ThemePref>('theme', 'system').then(applyTheme).catch(() => {});
// Pede ao navegador para não apagar os dados em caso de pouco espaço.
navigator.storage?.persist?.().catch(() => {});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
