import React from 'react';
import ReactDOM from 'react-dom/client';
import * as alphaTab from '@coderline/alphatab';
import './styles/theme.css';
import { App } from './App';

// Explicitly route alphaTab Worker & AudioWorklet to real hierarchical URLs under /alphatab/
// so Vite never inlines the 1.5KB worklet entry into a data: URL (which breaks relative ./alphaTab.core.mjs imports).
alphaTab.Environment.initializeMain(
  () =>
    new Worker(new URL('./alphatab/alphaTab.worker.mjs', window.location.href), {
      type: 'module',
    }),
  (context) =>
    context.audioWorklet.addModule(
      new URL('./alphatab/alphaTab.worklet.mjs', window.location.href).href
    )
);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
