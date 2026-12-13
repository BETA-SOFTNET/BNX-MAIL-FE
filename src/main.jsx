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
    try {
        sessionStorage.removeItem('bnx_boot_retry_count');
        sessionStorage.removeItem('bnx_boot_retry_ts');
        sessionStorage.removeItem('bnx_chunk_reload');
        sessionStorage.removeItem('bnx_asset_reload');
    } catch {}
}

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>
);