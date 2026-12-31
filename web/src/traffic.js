// One visit per browser tab per Indian calendar day. No cross-site identifiers.
const page = location.pathname.includes('dashboard') ? 'dashboard'
    : location.pathname.includes('compare') ? 'compare' : 'home';
try {
    if (import.meta.env.VITE_PUBLIC_DEMO !== '1' && navigator.doNotTrack !== '1' && !navigator.globalPrivacyControl) {
        const day = new Date(Date.now() + 19800000).toISOString().slice(0,10);
        let visit = sessionStorage.getItem('etf-visit');
        if (!visit?.startsWith(day + '/')) {
            visit = day + '/' + crypto.randomUUID().replaceAll('-', '');
            sessionStorage.setItem('etf-visit', visit);
        }
        fetch('/api/activity', {
            method:'POST', headers:{'Content-Type':'application/json'},
            body:JSON.stringify({page,visit:visit.split('/')[1]}), keepalive:true,
        }).catch(() => {});
    }
} catch { /* Storage restrictions must never prevent access to the app. */ }
