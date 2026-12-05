(function () {
  const config = window.StudioBoxConfig || {};
  const configuredUrl = String(config.siteUrl || '').trim();
  const origin = configuredUrl || (['http:', 'https:'].includes(window.location.protocol) ? window.location.origin : '');
  if (!origin) return;
  const seoScript = document.querySelector('script[src$="seo.js"]');
  const siteRoot = seoScript ? new URL('./', seoScript.src) : new URL('/', origin);

  const app = document.querySelector('.app');
  const current = new URL(window.location.href);
  let canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.appendChild(canonical);
  }
  const declaredCanonical = canonical.href;
  canonical.href = declaredCanonical || current.href;

  let openGraphUrl = document.querySelector('meta[property="og:url"]');
  if (!openGraphUrl) {
    openGraphUrl = document.createElement('meta');
    openGraphUrl.setAttribute('property', 'og:url');
    document.head.appendChild(openGraphUrl);
  }

  let manifestLink = document.querySelector('link[rel="manifest"]');
  if (!manifestLink) {
    manifestLink = document.createElement('link');
    manifestLink.rel = 'manifest';
    document.head.appendChild(manifestLink);
  }
  manifestLink.href = new URL('manifest.json', siteRoot).href;

  if (!document.querySelector('.app') && 'serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register(new URL('sw.js', siteRoot), { scope: siteRoot.pathname })
      .catch(error => console.error('StudioBox offline support could not be registered.', error));
  }

  let structuredData = document.getElementById('StudioBox-webpage-schema');
  if (!structuredData) {
    structuredData = document.createElement('script');
    structuredData.id = 'StudioBox-webpage-schema';
    structuredData.type = 'application/ld+json';
    document.head.appendChild(structuredData);
  }
  const updatePageIdentity = () => {
    const pageUrl = new URL(window.location.href);
    pageUrl.hash = '';
    if (!app) pageUrl.search = '';
    current.href = pageUrl.href;
    canonical.href = declaredCanonical || current.href;
    openGraphUrl.content = canonical.href;
    const title = document.title;
    const description = document.querySelector('meta[name="description"]')?.content || '';
    structuredData.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description,
      url: current.href,
      isPartOf: {
        '@type': 'WebSite',
        name: 'StudioBox',
        url: new URL('/', origin).href
      }
    });
  };
  updatePageIdentity();
  window.addEventListener('StudioBoxRouteChanged', updatePageIdentity);
  const title = document.title;
  const description = document.querySelector('meta[name="description"]')?.content || '';

  const buildToolSchema = () => {
    const app = document.querySelector('.app');
    const activeSection = app ? document.querySelector('.tool-section.active:not(#tool-dashboard)') : null;
    const guideContainer = app ? activeSection : document.querySelector('main');
    const guide = guideContainer?.querySelector('.seo-guide');
    if (!guide) {
      if (app) document.getElementById('StudioBox-tool-schema')?.remove();
      return;
    }

    const toolName = guideContainer.querySelector('h1')?.textContent.trim() || title;
    const toolDescription = document.querySelector('meta[name="description"]')?.content || description;
    const toolUrl = app ? window.location.href : current.href;
    const toolSchema = {
      '@type': 'SoftwareApplication',
      name: toolName,
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Any',
      description: toolDescription,
      url: toolUrl,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'INR'
      }
    };
    const faqItems = Array.from(guideContainer.querySelectorAll('.seo-guide-faq details')).map(item => {
      const question = item.querySelector('summary')?.textContent.trim();
      const answer = item.querySelector('p')?.textContent.trim();
      if (!question || !answer) return null;
      return {
        '@type': 'Question',
        name: question,
        acceptedAnswer: { '@type': 'Answer', text: answer }
      };
    }).filter(Boolean);
    const graph = [toolSchema];
    if (faqItems.length) {
      graph.push({
        '@type': 'FAQPage',
        mainEntity: faqItems
      });
    }

    let applicationData = document.getElementById('StudioBox-tool-schema');
    if (!applicationData) {
      applicationData = document.createElement('script');
      applicationData.id = 'StudioBox-tool-schema';
      applicationData.type = 'application/ld+json';
      document.head.appendChild(applicationData);
    }
    applicationData.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph });
  };
  document.addEventListener('DOMContentLoaded', buildToolSchema, { once: true });
  document.addEventListener('StudioBoxSeoGuideReady', buildToolSchema);
  window.addEventListener('StudioBoxRouteChanged', buildToolSchema);
})();
