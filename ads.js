(function () {
  const config = window.StudioBoxConfig || {};
  const client = String(config.adsenseClient || '').trim();
  const slots = config.adsenseSlots || {};
  const hasPublisher = /^ca-pub-\d{10,}$/.test(client);
  const consentApi = window.StudioBoxAdsConsent;
  const hasConsent = config.adsenseConsentConfigured === true
    && consentApi
    && typeof consentApi.canLoadAds === 'function'
    && consentApi.canLoadAds() === true;
  let scriptPromise = null;
  const rendered = new WeakSet();

  function renderFallback(placement) {
    placement.setAttribute('aria-label', 'StudioBox app promotion');
    let fallback = placement.querySelector('.ad-fallback');
    if (fallback) return fallback;
    fallback = document.createElement('div');
    fallback.className = 'ad-fallback';
    const copy = document.createElement('div');
    copy.className = 'ad-fallback-copy';
    const heading = document.createElement('strong');
    heading.textContent = 'StudioBox on Android';
    const detail = document.createElement('span');
    detail.textContent = 'Take your free everyday tools with you. Explore the StudioBox app on Google Play.';
    const link = document.createElement('a');
    link.className = 'ad-fallback-cta';
    link.href = 'https://play.google.com/store/search?q=StudioBox&c=apps';
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'Get the app →';
    copy.append(heading, detail);
    fallback.append(copy, link);
    placement.replaceChildren(fallback);
    return fallback;
  }

  function loadAdScript() {
    if (scriptPromise) return scriptPromise;
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error('AdSense could not be loaded.'));
      };
      document.head.appendChild(script);
    }).catch(error => {
      scriptPromise = null;
      throw error;
    });
    return scriptPromise;
  }

  function renderSlot(placement) {
    if (!(placement instanceof Element)) return;
    if (window.StudioBoxMembership?.isPro()) {
      placement.hidden = true;
      return;
    }
    const fallback = renderFallback(placement);
    if (rendered.has(placement) || !hasConsent || !hasPublisher) return;
    const key = placement.dataset.adPlacement || 'content';
    const slot = String(slots[key] || slots.default || '').trim();
    if (!/^\d+$/.test(slot)) return;
    rendered.add(placement);
    placement.setAttribute('aria-label', 'Advertisement');

    const label = document.createElement('span');
    label.className = 'ad-slot-label';
    label.textContent = 'Advertisement';
    const ad = document.createElement('ins');
    ad.className = 'adsbygoogle';
    ad.style.display = 'block';
    ad.dataset.adClient = client;
    ad.dataset.adSlot = slot;
    ad.dataset.adFormat = 'auto';
    ad.dataset.fullWidthResponsive = 'true';
    placement.append(label, ad);
    const observer = new MutationObserver(() => {
      const status = ad.getAttribute('data-ad-status');
      if (status === 'filled') {
        window.clearTimeout(statusTimeout);
        fallback.remove();
        observer.disconnect();
      } else if (status === 'unfilled') {
        window.clearTimeout(statusTimeout);
        placement.setAttribute('aria-label', 'StudioBox app promotion');
        label.remove();
        ad.remove();
        observer.disconnect();
      }
    });
    const statusTimeout = window.setTimeout(() => {
      if (ad.getAttribute('data-ad-status') !== 'filled') {
        placement.setAttribute('aria-label', 'StudioBox app promotion');
        label.remove();
        ad.remove();
        observer.disconnect();
      }
    }, 7000);
    observer.observe(ad, { attributes: true, attributeFilter: ['data-ad-status'] });
    loadAdScript().then(() => {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    }).catch(error => {
      console.warn('AdSense was unavailable; keeping the StudioBox promotion visible.', error);
      window.clearTimeout(statusTimeout);
      placement.setAttribute('aria-label', 'StudioBox app promotion');
      label.remove();
      ad.remove();
      observer.disconnect();
    });
  }

  window.StudioBoxAds = { renderSlot };
  window.addEventListener('StudioBoxMembershipChanged', event => {
    document.querySelectorAll('.ad-slot').forEach(slot => { slot.hidden = Boolean(event.detail?.isPro); });
  });
  document.querySelectorAll('.ad-slot').forEach(renderSlot);
})();
