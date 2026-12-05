window.StudioBoxConfig = Object.freeze({
  siteUrl: 'https://studiobox.in',
  supabaseUrl: 'https://' + 'yiwdkjvogynsnyxqajdv' + '.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inlpd2RranZvZ3luc255eHFhamR2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ4MDAxNjgsImV4cCI6MjExMDM3NjE2OH0.Da7geeedLSQU-RxqFFxTT3NDMpTeuCvGOd5Dr7zN3MA',
  // Keep ads off until site approval, ad-unit slots, and consent handling are configured.
  adsenseConsentConfigured: false,
  adsenseClient: 'ca-pub-4824579216100935',
  adsenseSlots: {
    top: '',
    content: '',
    default: ''
  },
  // The key ID is public; the Razorpay secret belongs in Firebase Secret Manager.
  // Functions authenticate Firebase tokens and verify payment signatures server-side.
  razorpayKeyId: 'rzp_live_U8G6bYhVSVOIiN',
  razorpayOrderEndpoint: 'https://asia-south1-studiobox-ea9e8.cloudfunctions.net/razorpayCreateOrder',
  razorpayVerifyEndpoint: 'https://asia-south1-studiobox-ea9e8.cloudfunctions.net/razorpayVerifyPayment',
  razorpayStatusEndpoint: 'https://asia-south1-studiobox-ea9e8.cloudfunctions.net/razorpaySubscriptionStatus',
  aiCreditEndpoint: 'https://asia-south1-studiobox-ea9e8.cloudfunctions.net/consumeAICredit',
  // Optional HTTPS destinations; blank values use contextual search links.
  affiliateLinks: {
    ringLight: '',
    lapelMic: '',
    documentStand: '',
    studyGear: '',
    photoLight: ''
  }
});

document.addEventListener('DOMContentLoaded', () => {
  const content = document.querySelector('main.content');
  const title = content?.querySelector('h1');
  const brand = document.querySelector('.site-header .brand');
  if (!content || !title || !brand || /\/tools\/index\.html$/i.test(window.location.pathname)) return;

  const homeUrl = new URL(brand.getAttribute('href'), window.location.href);
  const actions = document.createElement('nav');
  actions.className = 'tool-page-actions';
  actions.setAttribute('aria-label', 'Tool navigation');

  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'tool-page-back';
  back.textContent = '← Back';
  back.addEventListener('click', () => {
    if (window.history.length > 1) window.history.back();
    else window.location.assign(homeUrl.href);
  });

  const home = document.createElement('a');
  home.className = 'tool-page-home';
  home.href = homeUrl.href;
  home.textContent = '🏠 Home';
  actions.append(back, home);
  title.before(actions);

  const slug = window.location.pathname.split('/').filter(Boolean).slice(-2, -1)[0] || '';
  const toolRoutes = {
    'pdf-studio': ['pdf-studio', 'pdf-merge', 'pdf-compress', 'image-pdf'],
    'pdf-merger': ['pdf-merge', 'pdf-studio', 'pdf-compress', 'pdf-ocr'],
    'image-to-pdf': ['image-pdf', 'pdf-studio', 'pdf-merge', 'pdf-compress'],
    'android-app-promo': ['android-promo', 'thumbnail', 'yt-thumb', 'qr'],
    'youtube-thumbnail': ['thumbnail', 'android-promo', 'video-mp3', 'ytinfo'],
    'image-compressor': ['compressor', 'image-format', 'remove-bg', 'student-resizer'],
    'image-format-converter': ['image-format', 'compressor', 'remove-bg', 'image-pdf'],
    'background-remover': ['remove-bg', 'compressor', 'image-format', 'image-pdf'],
    'student-photo-signature-resizer': ['student-resizer', 'student-joiner', 'student-name-date', 'image-pdf'],
    'qr-code-generator': ['qr', 'upi', 'android-promo', 'age'],
    'word-character-counter': ['counter', 'case', 'bio', 'json'],
    'json-formatter': ['json', 'base64', 'case', 'counter'],
    'base64-encoder-decoder': ['base64', 'json', 'case', 'counter'],
    'case-converter': ['case', 'counter', 'bio', 'base64'],
    'color-gradient': ['color', 'thumbnail', 'android-promo', 'image-format'],
    'bio-hashtag-generator': ['bio', 'counter', 'case', 'ytinfo'],
    'youtube-title-extractor': ['ytinfo', 'yt-thumb', 'thumbnail', 'video-mp3']
  };
  const routes = toolRoutes[slug] || ['pdf-studio', 'image-pdf', 'qr', 'counter'];
  const titles = {
    'pdf-studio': 'PDF Studio', 'pdf-merge': 'PDF Maker', 'pdf-compress': 'Compress PDF',
    'pdf-ocr': 'OCR Text Extractor', 'image-pdf': 'Document Scanner', 'android-promo': 'Android App Promo Kit',
    thumbnail: 'Creator Studio', 'yt-thumb': 'YouTube Thumbnail Downloader', ytinfo: 'YouTube Title Extractor',
    compressor: 'Image Compressor', 'image-format': 'Image Format Converter', 'remove-bg': 'Background Remover',
    'student-resizer': 'Exam Photo Resizer', 'student-joiner': 'Photo + Signature Joiner',
    'student-name-date': 'Add Name & Date on Photo', qr: 'QR Code Generator', upi: 'UPI Payment QR',
    age: 'Age Calculator', counter: 'Word & Character Counter', case: 'Case Converter',
    bio: 'Bio & Hashtag Generator', json: 'JSON Formatter', base64: 'Base64 Encoder / Decoder',
    color: 'Color & Gradient'
  };
  const toolPagePaths = {
    'pdf-studio': 'tools/pdf-studio/index.html',
    'pdf-merge': 'tools/pdf-merger/index.html',
    'pdf-compress': 'tools/pdf-compress.html',
    'pdf-ocr': 'tools/pdf-ocr.html',
    'image-pdf': 'tools/image-to-pdf/index.html',
    'android-promo': 'tools/android-app-promo/index.html',
    thumbnail: 'tools/youtube-thumbnail/index.html',
    'yt-thumb': 'tools/yt-thumb.html',
    ytinfo: 'tools/youtube-title-extractor/index.html',
    compressor: 'tools/image-compressor/index.html',
    'image-format': 'tools/image-format-converter/index.html',
    'remove-bg': 'tools/background-remover/index.html',
    'student-resizer': 'tools/student-photo-signature-resizer/index.html',
    'student-joiner': 'tools/student-joiner.html',
    'student-name-date': 'tools/student-name-date.html',
    qr: 'tools/qr-code-generator/index.html',
    upi: 'tools/upi-payment-qr/index.html',
    age: 'tools/age-calculator/index.html',
    counter: 'tools/word-character-counter/index.html',
    case: 'tools/case-converter/index.html',
    bio: 'tools/bio-hashtag-generator/index.html',
    json: 'tools/json-formatter/index.html',
    base64: 'tools/base64-encoder-decoder/index.html',
    color: 'tools/color-gradient/index.html'
  };
  const recommendations = document.createElement('section');
  recommendations.className = 'tool-page-related';
  recommendations.setAttribute('aria-labelledby', 'toolPageRelatedTitle');
  const heading = document.createElement('h2');
  heading.id = 'toolPageRelatedTitle';
  heading.textContent = 'Related & Recommended Tools';
  const cards = document.createElement('div');
  cards.className = 'tool-page-related-grid';
  routes.filter((route, index) => routes.indexOf(route) === index).forEach(route => {
    const link = document.createElement('a');
    link.href = new URL(toolPagePaths[route] || `tools/${route}.html`, homeUrl.href).href;
    link.className = 'tool-page-related-card';
    const strong = document.createElement('strong');
    strong.textContent = titles[route] || route;
    const hint = document.createElement('span');
    hint.textContent = 'Open this tool →';
    link.append(strong, hint);
    cards.appendChild(link);
  });
  recommendations.append(heading, cards);
  const ad = content.querySelector('.ad-slot');
  if (ad) content.insertBefore(recommendations, ad);
  else content.appendChild(recommendations);
});
