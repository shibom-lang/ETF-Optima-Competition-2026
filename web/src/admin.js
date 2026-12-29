const status = document.querySelector('#status');
const report = document.querySelector('#report');
const refresh = document.querySelector('#refresh');
const cards = document.querySelector('#cards');
const table = document.querySelector('tbody');

function clear() {
    report.hidden = true;
    cards.replaceChildren();
    table.replaceChildren();
    document.querySelector('#mail').textContent = '';
    document.querySelector('#summary').textContent = '';
    status.textContent = 'Checking access…';
}

function render(data) {
    const days = data.days.filter(day => data.first_day && day.day >= data.first_day);
    const views = d => d.home + d.dashboard + d.compare;
    const peak = Math.max(1, ...days.map(views));
    const totals = [
        ['Registered accounts', data.registered], ['Synced profiles', data.profiles],
        ['Saved portfolios', data.portfolios], ['Active users · 30 days', data.active],
    ];
    for (const [label, value] of totals) {
        const card = document.createElement('article');
        const name = document.createElement('small');
        name.textContent = label;
        const number = document.createElement('strong');
        number.textContent = value?.toLocaleString('en-IN') ?? 'Unavailable';
        card.append(name, number);
        cards.append(card);
    }
    document.querySelector('#mail').textContent = data.welcomeConfigured
        ? 'Welcome email settings present. Delivery requires a separate inbox check.'
        : 'Welcome email disabled. Sender settings are missing.';
    document.querySelector('#summary').textContent = days.length
        ? days.reduce((sum,d) => sum + views(d),0) + ' page views since ' + days.at(-1).day + ' · Last 30 days at most'
        : 'No recorded activity yet.';
    for (const day of days) {
        const row = table.insertRow();
        for (const value of [day.day, views(day), day.visits, day.logins, day.active, day.home, day.dashboard, day.compare]) {
            row.insertCell().textContent = value;
        }
        row.style.setProperty('--share', (100 * views(day) / peak) + '%');
    }
    report.hidden = false;
    status.textContent = 'Updated ' + new Date().toLocaleString('en-IN', { timeZone:'Asia/Kolkata' }) + ' IST';
}

let pending;
async function load() {
    clear();
    pending?.abort();
    const request = pending = new AbortController();
    refresh.disabled = true;
    try {
        const res = await fetch('/api/activity', {cache:'no-store', signal:request.signal});
        if (res.status === 401) {
            status.textContent = 'Sign in with your administrator account on the ';
            const link = document.createElement('a');
            link.href = '/';
            link.textContent = 'home page';
            status.append(link, ', then return here.');
        } else if (res.status === 403) {
            status.textContent = 'Access restricted to the verified administrator.';
        } else if (res.ok) {
            const data = await res.json();
            if (!request.signal.aborted) render(data);
        } else throw Error();
    } catch {
        if (!request.signal.aborted) status.textContent = 'Statistics unavailable. Try again later.';
    } finally {
        if (pending === request) refresh.disabled = false;
    }
}
refresh.onclick = load;
window.addEventListener('pageshow', load);
window.addEventListener('pagehide', () => { pending?.abort(); clear(); });
document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pending?.abort(); clear(); }
    else load();
});
