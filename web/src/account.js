const modes = {
    signin: ['Sign in to ETF Optima', 'Sign in', 'sign-in/email'],
    signup: ['Create your account', 'Create account', 'sign-up/email'],
    forgot: ['Forgot password?', 'Send reset code', 'forget-password/email-otp'],
    reset: ['Reset your password', 'Update password', 'email-otp/reset-password'],
    resend: ['Verify your email', 'Send verification email', 'email-otp/send-verification-otp'],
    verify: ['Verify your email', 'Verify code', 'email-otp/verify-email'],
};

export function setupAccount({ notify, refresh, onSuccess }) {
    const byId = id => document.getElementById('auth-' + id);
    const modal = byId('modal');
    const email = byId('email-input');
    const password = byId('password-input');
    const code = byId('code-input');
    const links = import.meta.env?.VITE_NEON_VERIFICATION === 'link';
    let mode = 'signin';
    let busy = false;
    let generation = 0;

    function show(next, message = '') {
        mode = next;
        const login = next === 'signin';
        const signup = next === 'signup';
        const reset = next === 'reset';
        const verify = next === 'verify';
        const [title, submit] = modes[next];
        byId('modal-title').textContent = title;
        byId('submit-btn').textContent = submit;
        byId('name-field').style.display = signup ? 'block' : 'none';
        byId('password-field').hidden = password.disabled = !(login || signup || reset);
        password.required = !password.disabled;
        password.autocomplete = login ? 'current-password' : 'new-password';
        password.placeholder = login ? 'Your password' : 'At least 8 characters';
        password.minLength = login ? 1 : 8;
        password.labels[0].textContent = reset ? 'New password' : 'Password';
        byId('code-field').hidden = code.disabled = !(verify || reset);
        code.required = !code.disabled;
        code.value = password.value = '';
        byId('forgot').hidden = !login;
        byId('resend').hidden = !(login || verify || reset);
        byId('resend').textContent = reset ? 'Resend reset code' : 'Resend verification';
        byId('mode-prompt').textContent = login ? 'New here?' : '';
        byId('mode-toggle').textContent = login ? 'Create free account' : 'Back to sign in';
        document.getElementById('google-signin-btn').hidden = !(login || signup);
        modal.querySelector('.auth-divider').hidden = !(login || signup);
        notify(message);
        if (modal.open) (verify || reset ? code : email).focus();
    }

    function setBusy(value) {
        busy = value;
        for (const button of modal.querySelectorAll('.modal-body button')) button.disabled = value;
        email.readOnly = value;
    }

    function verification() {
        if (links) show('signin', 'Check your inbox for a verification link, then sign in.');
        else show('verify', 'Enter the code from your email. If you received a link, open it and return to sign in.');
    }

    async function submit(step = mode) {
        if (busy || !email.reportValidity()) return;
        const current = generation;
        const address = email.value.trim();
        const body = { email: address };
        if (step === 'signup') body.name = byId('name-input').value.trim() || address.split('@')[0];
        if (['signup', 'signin', 'reset'].includes(step)) body.password = password.value;
        if (['verify', 'reset'].includes(step)) body.otp = code.value.trim();
        const action = links && step === 'resend' ? 'send-verification-email' : modes[step][2];
        setBusy(true);
        notify('Please wait…');
        try {
            const res = await fetch('/api/auth?action=' + action, {
                method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            const data = await res.json();
            if (current !== generation) return;
            if (res.status === 429) return notify('Too many requests. Wait a minute and try again.', true);
            if (data?.code === 'EMAIL_NOT_VERIFIED') return show('resend', 'Verify your email before signing in.');
            if (!res.ok || !data || data.error || data.code || data.success === false) {
                return notify(data?.message || 'Could not complete this request. Please try again.', true);
            }
            if (step === 'forgot') return show('reset', 'If the account exists, check your email for a reset code.');
            if (step === 'reset') return show('signin', 'Password updated. Sign in with your new password.');
            if (step === 'resend' || (step === 'signup' && data.user && !data.token)) return verification();
            const signedIn = await refresh(address);
            if (current !== generation) return;
            if (!signedIn) {
                if (step === 'verify') return show('signin', 'Email verified. Sign in to continue.');
                return notify('Could not confirm your session. Please sign in again.', true);
            }
            modal.close();
            await onSuccess();
        } catch {
            if (current === generation) notify('Connection failed. Please try again.', true);
        } finally {
            if (current === generation) setBusy(false);
        }
    }
    byId('forgot').onclick = () => show('forgot');
    byId('resend').onclick = () => {
        if (mode === 'signin') show('resend');
        else submit(mode === 'reset' ? 'forgot' : 'resend');
    };
    window.toggleAuthMode = () => show(mode === 'signin' ? 'signup' : 'signin');
    window.handleEmailAuth = () => submit();
    modal.addEventListener('close', () => {
        generation++;
        setBusy(false);
        document.getElementById('email-auth-form').reset();
        show('signin');
    });
    show('signin');
}
