(function () {
  const FREE_DAILY_CREDITS = 5;
  const STORAGE_PREFIX = 'StudioBox-membership-v1:';
  const plans = {
    monthly: { name: 'Pro Monthly', label: '₹99 / month' },
    yearly: { name: 'Pro Yearly', label: '₹499 / year' }
  };
  let user = { uid: 'guest', displayName: 'Guest', email: '', phoneNumber: '', photoURL: '' };
  let checkoutScriptPromise = null;
  let verifiedPro = false;
  let verifiedPlan = 'Free';
  let subscriptionRequestId = 0;

  function localDateKey() {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  }

  function storageKey() {
    return `${STORAGE_PREFIX}${user.uid || 'guest'}`;
  }

  function freshRecord() {
    return { date: localDateKey(), credits: FREE_DAILY_CREDITS, isPro: false, plan: 'Free' };
  }

  function readRecord() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey()) || 'null');
      if (!saved || typeof saved !== 'object') return freshRecord();
      const record = {
        date: typeof saved.date === 'string' ? saved.date : localDateKey(),
        credits: Number.isInteger(saved.credits) ? Math.min(FREE_DAILY_CREDITS, Math.max(0, saved.credits)) : FREE_DAILY_CREDITS,
        isPro: saved.isPro === true,
        plan: typeof saved.plan === 'string' ? saved.plan : 'Free'
      };
      if (record.date !== localDateKey()) {
        record.date = localDateKey();
        record.credits = FREE_DAILY_CREDITS;
      }
      record.isPro = verifiedPro;
      record.plan = verifiedPro ? verifiedPlan : 'Free';
      return record;
    } catch (error) {
      console.warn('Could not read StudioBox membership settings.', error);
      return freshRecord();
    }
  }

  function writeRecord(record) {
    try {
      localStorage.setItem(storageKey(), JSON.stringify(record));
    } catch (error) {
      console.error('Could not save StudioBox membership settings.', error);
      setStatus('accountDashboardStatus', 'Account settings could not be saved in this browser.', true);
    }
    renderMembership();
  }

  function setStatus(id, message, isError) {
    const element = document.getElementById(id);
    if (!element) return;
    element.textContent = message;
    element.classList.toggle('error', Boolean(isError));
  }

  function dispatchMembership(record) {
    window.dispatchEvent(new CustomEvent('StudioBoxMembershipChanged', {
      detail: { isPro: record.isPro, plan: record.plan, credits: record.credits }
    }));
  }

  function isPro() {
    return verifiedPro;
  }

  function remainingCredits() {
    const record = readRecord();
    return record.isPro ? Infinity : record.credits;
  }

  async function consumeAI() {
    const record = readRecord();
    if (record.isPro) return { allowed: true, unlimited: true };
    if (user.uid && user.uid !== 'guest') {
      const endpoint = window.StudioBoxConfig?.aiCreditEndpoint;
      if (!validEndpoint(endpoint)) {
        return { allowed: false, message: 'Account AI credits are not configured. Please try again later or contact support.' };
      }
      try {
        const getIdToken = window.StudioBoxAuth?.getIdToken;
        const token = typeof getIdToken === 'function' ? await getIdToken() : '';
        if (!token) return { allowed: false, message: 'Your sign-in session expired. Sign in again to use AI credits.' };
        const result = await authorizedRequest(endpoint, {}, token);
        if (result.isPro === true) {
          verifiedPro = true;
          verifiedPlan = result.plan || 'Pro';
        }
        if (Number.isInteger(result.remainingCredits)) {
          record.date = localDateKey();
          record.credits = Math.min(FREE_DAILY_CREDITS, Math.max(0, result.remainingCredits));
        }
        record.isPro = verifiedPro;
        record.plan = verifiedPro ? verifiedPlan : 'Free';
        writeRecord(record);
        return {
          allowed: result.allowed === true,
          unlimited: result.unlimited === true,
          remaining: result.remainingCredits,
          message: result.allowed === true ? '' : 'You have used all 5 free AI credits for today. Credits refresh daily, or upgrade to Pro for unlimited AI tools.'
        };
      } catch (error) {
        console.error('Could not verify or consume an account AI credit.', error);
        return { allowed: false, message: 'Could not verify your AI credits. Check your connection and try again.' };
      }
    }
    if (record.credits <= 0) {
      renderMembership();
      return { allowed: false, remaining: 0, message: 'You have used all 5 free AI credits for today. Credits refresh daily, or upgrade to Pro for unlimited AI tools.' };
    }
    record.credits -= 1;
    writeRecord(record);
    return { allowed: true, unlimited: false, remaining: record.credits };
  }

  async function refreshVerifiedSubscription() {
    const requestId = ++subscriptionRequestId;
    verifiedPro = false;
    verifiedPlan = 'Free';
    renderMembership();
    const endpoint = window.StudioBoxConfig?.razorpayStatusEndpoint;
    if (!user.uid || user.uid === 'guest' || !validEndpoint(endpoint)) return;
    try {
      const getIdToken = window.StudioBoxAuth?.getIdToken;
      const token = typeof getIdToken === 'function' ? await getIdToken() : '';
      if (!token || requestId !== subscriptionRequestId) return;
      const status = await authorizedRequest(endpoint, {}, token);
      if (requestId !== subscriptionRequestId) return;
      verifiedPro = status.verified === true && status.isPro === true;
      verifiedPlan = verifiedPro ? status.plan || 'Pro' : 'Free';
      const record = readRecord();
      record.isPro = verifiedPro;
      record.plan = verifiedPlan;
      record.date = localDateKey();
      if (Number.isInteger(status.remainingCredits)) {
        record.credits = Math.min(FREE_DAILY_CREDITS, Math.max(0, status.remainingCredits));
      }
      writeRecord(record);
    } catch (error) {
      console.warn('Could not refresh the verified StudioBox subscription.', error);
    }
  }

  function renderMembership() {
    const record = readRecord();
    const creditLabel = record.isPro ? 'Unlimited AI · Pro' : `${record.credits}/${FREE_DAILY_CREDITS} Free AI Credits`;
    const creditText = document.getElementById('headerCreditText');
    const avatar = document.getElementById('headerCreditAvatar');
    const name = document.getElementById('headerCreditName');
    const proButton = document.getElementById('headerProButton');
    if (creditText) creditText.textContent = creditLabel;
    if (name) name.textContent = user.displayName || user.email || 'Your account';
    if (avatar) {
      const initial = (user.displayName || user.email || 'S').trim().charAt(0).toUpperCase() || 'S';
      avatar.textContent = record.isPro ? '👑' : initial;
      avatar.style.backgroundImage = '';
    }

    if (proButton) {
      proButton.textContent = record.isPro ? '👑 Pro active' : '👑 Pro';
      proButton.setAttribute('aria-label', record.isPro ? `Pro active: ${record.plan}` : 'View Pro plans');
    }
    const dashboardCredits = document.getElementById('dashboardCreditCount');
    const dashboardPlan = document.getElementById('dashboardPlanName');
    const dashboardUser = document.getElementById('dashboardUserName');
    if (dashboardCredits) dashboardCredits.textContent = record.isPro ? '∞' : `${record.credits}/${FREE_DAILY_CREDITS}`;
    if (dashboardPlan) dashboardPlan.textContent = record.plan;
    if (dashboardUser) dashboardUser.textContent = user.displayName || user.email || 'Guest';
    dispatchMembership(record);
  }

  function closeMembershipDialog(id) {
    const dialog = document.getElementById(id);
    if (dialog?.open) dialog.close();
  }

  function openProModal() {
    const dialog = document.getElementById('proUpgradeDialog');
    setStatus('proCheckoutStatus', '');
    if (!dialog.open) dialog.showModal();
  }

  function renderHistory() {
    const list = document.getElementById('membershipToolHistory');
    if (!list) return;
    let history = [];
    try {
      const saved = JSON.parse(localStorage.getItem('StudioBox-recent-tools') || '[]');
      history = Array.isArray(saved) ? saved.filter(value => typeof value === 'string').slice(0, 8) : [];
    } catch (error) {
      console.warn('Could not read recent StudioBox tools.', error);
      setStatus('accountDashboardStatus', 'Recent tool history could not be read.', true);
    }
    const friendlyNames = {
      'mockup-studio': 'AI Prompt-to-Screenshot & Mockup Studio',
      'youtube-ab-preview': 'YouTube Thumbnail A/B Previewer',
      thumbnail: 'Creator Studio'
    };
    list.replaceChildren();
    if (!history.length) {
      const empty = document.createElement('li');
      empty.className = 'tool-note';
      empty.textContent = 'Your recently opened tools will appear here.';
      list.appendChild(empty);
      return;
    }
    history.forEach(value => {
      const [toolId, mode] = value.split(':');
      const title = friendlyNames[toolId] || friendlyNames[mode] || toolId.replace(/-/g, ' ').replace(/\b\w/g, char => char.toUpperCase());
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = title;
      button.addEventListener('click', () => {
        closeMembershipDialog('accountDashboardDialog');
        if (toolId === 'thumbnail' && mode) window.openCreativeStudio?.(mode);
        else window.switchTool?.(toolId);
      });
      item.appendChild(button);
      list.appendChild(item);
    });
  }

  function openAccountDashboard() {
    renderMembership();
    renderHistory();
    const dialog = document.getElementById('accountDashboardDialog');
    if (!dialog.open) dialog.showModal();
  }

  function validEndpoint(value) {
    if (!value) return false;
    try {
      const url = new URL(value, window.location.href);
      return url.protocol === 'https:' || url.origin === window.location.origin;
    } catch (error) {
      return false;
    }
  }

  function loadRazorpay() {
    if (window.Razorpay) return Promise.resolve();
    if (!checkoutScriptPromise) {
      checkoutScriptPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.async = true;
        script.onload = () => window.Razorpay ? resolve() : reject(new Error('Razorpay Checkout loaded without its API.'));
        script.onerror = () => {
          script.remove();
          reject(new Error('Could not load Razorpay Checkout. Check your connection and try again.'));
        };
        document.head.appendChild(script);
      }).catch(error => {
        checkoutScriptPromise = null;
        throw error;
      });
    }
    return checkoutScriptPromise;
  }

  async function authorizedRequest(endpoint, payload, token) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Payment service returned HTTP ${response.status}.`);
    return result;
  }

  async function startProCheckout(planId) {
    const plan = plans[planId];
    if (!plan) return setStatus('proCheckoutStatus', 'Choose a valid Pro plan.', true);
    const config = window.StudioBoxConfig || {};
    if (!user.uid || user.uid === 'guest') {
      return setStatus('proCheckoutStatus', 'Sign in before starting checkout so your verified subscription can be attached to your account.', true);
    }
    if (!/^rzp_(test|live)_[A-Za-z0-9]+$/.test(String(config.razorpayKeyId || '')) || config.razorpayKeyId === 'rzp_test_YOUR_KEY_ID') {
      return setStatus('proCheckoutStatus', 'Set a valid Razorpay key ID in site-config.js before checkout.', true);
    }
    if (!validEndpoint(config.razorpayOrderEndpoint) || !validEndpoint(config.razorpayVerifyEndpoint) || !validEndpoint(config.razorpayStatusEndpoint)) {
      return setStatus('proCheckoutStatus', 'Checkout is not enabled yet. Configure authenticated order-creation, signature-verification, and subscription-status endpoints in site-config.js first.', true);
    }
    const getIdToken = window.StudioBoxAuth?.getIdToken;
    if (typeof getIdToken !== 'function') {
      return setStatus('proCheckoutStatus', 'Could not access a signed-in session. Please refresh and try again.', true);
    }
    setStatus('proCheckoutStatus', 'Creating a secure checkout order…');
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Your sign-in session has expired. Sign in again before checkout.');
      const order = await authorizedRequest(config.razorpayOrderEndpoint, { planId }, token);
      if (!order.orderId || !Number.isInteger(order.amount) || order.amount <= 0) {
        throw new Error('The order service returned an invalid order. No payment was started.');
      }
      await loadRazorpay();
      const checkout = new window.Razorpay({
        key: config.razorpayKeyId,
        amount: order.amount,
        currency: order.currency || 'INR',
        name: 'StudioBox',
        description: plan.label,
        order_id: order.orderId,
        handler: async payment => {
          setStatus('proCheckoutStatus', 'Payment received. Verifying securely…');
          try {
            const currentToken = await getIdToken();
            const verified = await authorizedRequest(config.razorpayVerifyEndpoint, { planId, orderId: order.orderId, payment }, currentToken);
            if (verified.verified !== true || verified.isPro !== true) {
              throw new Error('The payment could not be verified. Pro access has not been enabled.');
            }
            verifiedPro = true;
            verifiedPlan = verified.plan || plan.name;
            const current = readRecord();
            current.isPro = true;
            current.plan = verifiedPlan;
            current.subscriptionId = verified.subscriptionId || '';
            writeRecord(current);
            setStatus('proCheckoutStatus', 'Payment verified. Pro is now active on this account.');
          } catch (error) {
            console.error('Razorpay payment verification failed.', error);
            setStatus('proCheckoutStatus', `${error.message || 'Payment verification failed.'} Contact support with your payment ID; access remains unchanged until verified.`, true);
          }
        },
        prefill: {
          name: user.displayName || '',
          email: user.email || '',
          contact: user.phoneNumber || ''
        },
        theme: { color: '#059669' },
        modal: { ondismiss: () => setStatus('proCheckoutStatus', 'Checkout was closed. No subscription was activated.') }
      });
      checkout.on('payment.failed', event => {
        const message = event.error?.description || 'Payment failed. Please try again.';
        setStatus('proCheckoutStatus', message, true);
      });
      checkout.open();
      setStatus('proCheckoutStatus', 'Complete payment in the secure Razorpay window.');
    } catch (error) {
      console.error('Could not start Razorpay checkout.', error);
      setStatus('proCheckoutStatus', error.message || 'Could not start checkout.', true);
    }
  }

  window.StudioBoxMembership = { isPro, remainingCredits, consumeAI };
  window.addEventListener('StudioBoxAuthChanged', event => {
    user = event.detail ? { ...user, ...event.detail } : { uid: 'guest', displayName: 'Guest', email: '', phoneNumber: '', photoURL: '' };
    refreshVerifiedSubscription();
  });
  window.addEventListener('DOMContentLoaded', renderMembership);
  window.addEventListener('storage', event => {
    if (event.key === storageKey()) renderMembership();
  });
  Object.assign(window, { openProModal, closeMembershipDialog, openAccountDashboard, startProCheckout });
})();
