import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applyInitialTheme } from './engine/storage';
import './styles/base.css';
import './styles/board.css';
import './styles/guided.css';
import './styles/flash.css';
import './styles/learn.css';
import './styles/progress.css';
import './styles/responsive.css';
import './styles/redesign.css';

applyInitialTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
