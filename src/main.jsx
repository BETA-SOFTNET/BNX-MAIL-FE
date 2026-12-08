import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

if (typeof window !== 'undefined') {
    window.__BNX_BOOT_COMPLETE = true;
    if (window.__bnxBootTimer) {
        clearTimeout(window.__bnxBootTimer);
        window.__bnxBootTimer = null;
    }
}

// Automatically reload if Vite dynamic chunk fails to load due to a new deployment
window.addEventListener('vite:preloadError', (event) => {
    console.warn('[Vite] Preload error detected. Reloading page...', event);
    window.location.reload();
});

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>
);