(function () {
  const config = window.StudioBoxConfig || {};
  let supabaseClient = null;
  let session = null;

  function isConfigured() {
    return Boolean(
      config.supabaseUrl
      && config.supabaseAnonKey
      && window.supabase
      && typeof window.supabase.createClient === 'function'
    );
  }

  function setAccountUi() {
    const signedOut = document.getElementById('signedOutActions');
    const signedIn = document.getElementById('signedInActions');
    const summary = document.getElementById('accountSummary');
    if (!signedOut || !signedIn || !summary) return;
    signedOut.hidden = Boolean(session);
    signedIn.hidden = !session;
    summary.textContent = session
      ? `Signed in as ${session.user.email || session.user.phone || 'StudioBox user'}. Every tool remains free.`
      : 'Every StudioBox tool is free to use. Your favorites and recent tools stay on this device.';
  }

  async function signOut() {
    if (!supabaseClient) return;
    const { error } = await supabaseClient.auth.signOut();
    if (error) {
      setAccountMessage(`Could not sign out: ${error.message}`, true);
      return;
    }
    window.location.reload();
  }

  function setAccountMessage(message, isError) {
    const summary = document.getElementById('accountSummary');
    if (summary) {
      summary.textContent = message;
      summary.classList.toggle('error', Boolean(isError));
    }
  }

  function returnToSite() {
    const target = new URLSearchParams(window.location.search).get('return') || 'index.html';
    const home = new URL('index.html', window.location.href);
    let destination;
    try {
      destination = new URL(target, window.location.href);
    } catch {
      window.location.assign(home.href);
      return;
    }
    if (destination.origin !== window.location.origin || destination.pathname !== home.pathname) {
      window.location.assign(home.href);
      return;
    }
    window.location.assign(`${destination.pathname}${destination.search}${destination.hash}`);
  }

  function setAuthMessage(form, message, isError) {
    const node = form.querySelector('[data-auth-message]');
    if (!node) return;
    node.textContent = message;
    node.classList.toggle('error', Boolean(isError));
  }

  function setAuthBusy(form, busy) {
    form.querySelectorAll('button').forEach(button => { button.disabled = busy; });
  }

  function setupAuthForm(form) {
    const method = form.querySelector('[name="authMethod"]');
    const identifier = form.querySelector('[name="identifier"]');
    const fullName = form.querySelector('[name="fullName"]');
    const otpStep = form.querySelector('[data-otp-step]');
    const otpInput = form.querySelector('[name="otp"]');
    const mode = form.dataset.authMode;
    const sendButton = form.querySelector('[data-send-otp]');
    const verifyButton = form.querySelector('[data-verify-otp]');
    let requestedMethod = '';
    let requestedIdentifier = '';

    form.addEventListener('submit', event => {
      event.preventDefault();
      (otpStep.hidden ? sendButton : verifyButton).click();
    });

    method.addEventListener('change', () => {
      identifier.type = method.value === 'email' ? 'email' : 'tel';
      identifier.placeholder = method.value === 'email' ? 'name@example.com' : '+919876543210';
      identifier.autocomplete = method.value === 'email' ? 'email' : 'tel';
      form.querySelector(`label[for="${identifier.id}"]`).textContent =
        method.value === 'email' ? 'Email address' : 'Phone number (include country code)';
    });

    sendButton.addEventListener('click', async () => {
      if (!supabaseClient) {
        setAuthMessage(form, 'Authentication is not configured. Add the Supabase project URL and public anon key to site-config.js, then configure email and SMS OTP delivery.', true);
        return;
      }
      if (mode === 'signup' && !form.querySelector('[name="acceptTerms"]').checked) {
        setAuthMessage(form, 'Accept the Terms of Service and Privacy Policy to create an account.', true);
        return;
      }
      if (mode === 'signup' && fullName && !fullName.value.trim()) {
        setAuthMessage(form, 'Enter your full name.', true);
        fullName.focus();
        return;
      }
      requestedMethod = method.value;
      requestedIdentifier = identifier.value.trim();
      if (requestedMethod === 'email') {
        requestedIdentifier = requestedIdentifier.toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requestedIdentifier)) {
          setAuthMessage(form, 'Enter a valid email address.', true);
          return;
        }
      } else if (!/^\+[1-9]\d{7,14}$/.test(requestedIdentifier)) {
        setAuthMessage(form, 'Enter a phone number in international format, for example +919876543210.', true);
        return;
      }
      setAuthBusy(form, true);
      setAuthMessage(form, 'Sending your one-time code…');
      try {
        const options = { shouldCreateUser: mode === 'signup' };
        if (mode === 'signup' && fullName) options.data = { full_name: fullName.value.trim() };
        const credentials = requestedMethod === 'email'
          ? { email: requestedIdentifier, options }
          : { phone: requestedIdentifier, options };
        const { error } = await supabaseClient.auth.signInWithOtp(credentials);
        if (error) throw error;
        otpStep.hidden = false;
        otpInput.focus();
        setAuthMessage(form, `A verification code was sent to ${requestedIdentifier}.`);
      } catch (error) {
        setAuthMessage(form, error.message || 'The verification code could not be sent.', true);
      } finally {
        setAuthBusy(form, false);
      }
    });

    verifyButton.addEventListener('click', async () => {
      if (!supabaseClient || !requestedIdentifier || !requestedMethod) {
        setAuthMessage(form, 'Request a verification code first.', true);
        return;
      }
      const token = otpInput.value.trim();
      if (!/^\d{6,8}$/.test(token)) {
        setAuthMessage(form, 'Enter the verification code.', true);
        return;
      }
      setAuthBusy(form, true);
      setAuthMessage(form, 'Verifying your code…');
      const credentials = {
        token,
        type: requestedMethod === 'email' ? 'email' : 'sms',
        ...(requestedMethod === 'email' ? { email: requestedIdentifier } : { phone: requestedIdentifier })
      };
      try {
        const { error } = await supabaseClient.auth.verifyOtp(credentials);
        if (error) throw error;
        setAuthMessage(form, mode === 'signup' ? 'Account verified. Redirecting…' : 'Access verified. Redirecting…');
        window.setTimeout(returnToSite, 400);
      } catch (error) {
        setAuthMessage(form, error.message || 'That code could not be verified. Request a new one and try again.', true);
      } finally {
        setAuthBusy(form, false);
      }
    });
  }

  function init() {
    if (isConfigured()) supabaseClient = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
    document.querySelectorAll('[data-auth-form]').forEach(setupAuthForm);
    document.querySelectorAll('[data-google-signin]').forEach(button => {
      button.addEventListener('click', async () => {
        const form = document.querySelector('[data-auth-form]');
        if (!supabaseClient) {
          if (form) setAuthMessage(form, 'Google sign-in is not configured. Add the Supabase project URL and public anon key to site-config.js.', true);
          return;
        }
        button.disabled = true;
        if (form) setAuthMessage(form, 'Connecting to Google…');
        try {
          const { error } = await supabaseClient.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: new URL('index.html', window.location.href).href }
          });
          if (error) throw error;
        } catch (error) {
          if (form) setAuthMessage(form, `Google sign-in could not start: ${error.message || 'connection error'}`, true);
          button.disabled = false;
        }
      });
    });
    if (!supabaseClient) {
      setAccountUi();
      return;
    }
    supabaseClient.auth.onAuthStateChange((_event, nextSession) => {
      session = nextSession;
      setAccountUi();
    });
    supabaseClient.auth.getSession().then(({ data, error }) => {
      if (error) {
        setAccountMessage(`Could not restore your sign-in: ${error.message}`, true);
        return;
      }
      session = data.session;
      setAccountUi();
    });
  }

  window.StudioBoxAuth = { signOut };
  document.addEventListener('DOMContentLoaded', init);
})();
