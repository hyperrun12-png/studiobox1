(function () {
  const mockup = { image: null, objectUrl: '' };
  const thumbnailImages = { a: null, b: null };
  const mockupColors = {
    purple: ['#160c2c', '#5120a2', '#a855f7'],
    sunset: ['#601c55', '#ec6f4a', '#f4c15d'],
    mint: ['#073b35', '#14a678', '#b6ef43'],
    ocean: ['#082c52', '#1176aa', '#58d6d1'],
    mesh: ['#10132e', '#5b3baa', '#ec4899'],
    light: ['#edf7f0', '#d2e8dd', '#a4d8c0']
  };

  function node(id) {
    return document.getElementById(id);
  }

  function status(message, isError) {
    const element = node('mockupStatus');
    if (!element) return;
    element.textContent = message;
    element.classList.toggle('error', Boolean(isError));
  }

  function roundedRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  function drawCover(ctx, image, x, y, width, height, radius) {
    ctx.save();
    roundedRect(ctx, x, y, width, height, radius);
    ctx.clip();
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const drawWidth = image.naturalWidth * scale;
    const drawHeight = image.naturalHeight * scale;
    ctx.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
    ctx.restore();
  }

  function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    let line = '';
    let lines = 0;
    for (let index = 0; index < words.length; index += 1) {
      const next = line ? `${line} ${words[index]}` : words[index];
      if (line && ctx.measureText(next).width > maxWidth) {
        ctx.fillText(line, x, y + lines * lineHeight);
        lines += 1;
        line = words[index];
        if (lines >= maxLines - 1) {
          let rest = [line, ...words.slice(index + 1)].join(' ');
          while (ctx.measureText(`${rest}…`).width > maxWidth && rest.length > 4) {
            rest = rest.slice(0, -2);
          }
          ctx.fillText(`${rest}…`, x, y + lines * lineHeight);
          return;
        }
      } else {
        line = next;
      }
    }
    if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
  }

  function drawBackground(ctx, choice) {
    const colors = mockupColors[choice] || mockupColors.purple;
    const gradient = ctx.createLinearGradient(0, 0, 1200, 675);
    gradient.addColorStop(0, colors[0]);
    gradient.addColorStop(.58, colors[1]);
    gradient.addColorStop(1, colors[2]);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1200, 675);
    if (choice === 'mesh') {
      [
        [190, 130, 270, '#a78bfa'],
        [1030, 100, 330, '#fb7185'],
        [900, 590, 290, '#22d3ee']
      ].forEach(([x, y, radius, color]) => {
        const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
        glow.addColorStop(0, `${color}bb`);
        glow.addColorStop(1, `${color}00`);
        ctx.fillStyle = glow;
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      });
    } else {
      const glow = ctx.createRadialGradient(1030, 120, 10, 1030, 120, 450);
      glow.addColorStop(0, `${colors[2]}66`);
      glow.addColorStop(1, `${colors[2]}00`);
      ctx.fillStyle = glow;
      ctx.fillRect(560, 0, 640, 570);
    }
  }

  function drawDevice(ctx, device, x, y, width, height, glow, shadow) {
    ctx.save();
    ctx.shadowColor = `rgba(0, 0, 0, ${shadow / 120})`;
    ctx.shadowBlur = shadow * 1.15;
    ctx.shadowOffsetY = shadow * .32;
    ctx.fillStyle = device === 'iphone' ? '#11131a' : '#151720';
    ctx.strokeStyle = glow ? `rgba(218, 180, 255, ${glow / 100})` : '#ffffff66';
    ctx.lineWidth = glow ? 2 + glow / 30 : 1;
    const radius = device === 'iphone' ? 42 : device === 'macbook' ? 20 : 18;
    roundedRect(ctx, x, y, width, height, radius);
    ctx.fill();
    ctx.stroke();
    ctx.shadowColor = 'transparent';
    if (device === 'iphone') {
      const sx = x + 12, sy = y + 13, sw = width - 24, sh = height - 26;
      ctx.fillStyle = '#090b11';
      roundedRect(ctx, sx, sy, sw, sh, 31);
      ctx.fill();
      if (mockup.image) drawCover(ctx, mockup.image, sx + 3, sy + 3, sw - 6, sh - 6, 28);
      else drawPlaceholder(ctx, sx + 3, sy + 3, sw - 6, sh - 6, 28);
      ctx.fillStyle = '#090b11';
      roundedRect(ctx, x + width * .35, y + 10, width * .3, 17, 10);
      ctx.fill();
    } else if (device === 'macbook') {
      const sx = x + 14, sy = y + 14, sw = width - 28, sh = height - 38;
      ctx.fillStyle = '#090b11';
      roundedRect(ctx, sx, sy, sw, sh, 11);
      ctx.fill();
      if (mockup.image) drawCover(ctx, mockup.image, sx + 3, sy + 3, sw - 6, sh - 6, 8);
      else drawPlaceholder(ctx, sx + 3, sy + 3, sw - 6, sh - 6, 8);
      ctx.fillStyle = '#bac5d3';
      ctx.beginPath();
      ctx.moveTo(x - 24, y + height);
      ctx.lineTo(x + width + 24, y + height);
      ctx.lineTo(x + width + 4, y + height + 18);
      ctx.lineTo(x - 4, y + height + 18);
      ctx.closePath();
      ctx.fill();
    } else if (device === 'browser') {
      ctx.fillStyle = '#f2f4f8';
      roundedRect(ctx, x + 2, y + 2, width - 4, 33, 15);
      ctx.fill();
      ['#f87171', '#fbbf24', '#34d399'].forEach((color, index) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x + 18 + index * 17, y + 18, 5, 0, Math.PI * 2);
        ctx.fill();
      });
      if (mockup.image) drawCover(ctx, mockup.image, x + 8, y + 40, width - 16, height - 48, 7);
      else drawPlaceholder(ctx, x + 8, y + 40, width - 16, height - 48, 7);
    } else {
      if (mockup.image) drawCover(ctx, mockup.image, x, y, width, height, 20);
      else drawPlaceholder(ctx, x, y, width, height, 20);
    }
    ctx.restore();
  }

  function drawPlaceholder(ctx, x, y, width, height, radius) {
    ctx.save();
    roundedRect(ctx, x, y, width, height, radius);
    ctx.clip();
    const gradient = ctx.createLinearGradient(x, y, x + width, y + height);
    gradient.addColorStop(0, '#d1fae5');
    gradient.addColorStop(1, '#c4b5fd');
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = '#ffffffd9';
    roundedRect(ctx, x + width * .12, y + height * .18, width * .76, height * .2, 14);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    roundedRect(ctx, x + width * .12, y + height * .45, width * .58, height * .055, 5);
    ctx.fill();
    ctx.fillStyle = '#ffffffb5';
    roundedRect(ctx, x + width * .12, y + height * .56, width * .72, height * .035, 4);
    ctx.fill();
    roundedRect(ctx, x + width * .12, y + height * .63, width * .55, height * .035, 4);
    ctx.fill();
    ctx.restore();
  }

  function drawMockup(ctx) {
    drawBackground(ctx, node('mockupBackground').value);
    const padding = Number(node('mockupPadding').value);
    const shadow = Number(node('mockupShadow').value);
    const glow = Number(node('mockupGlow').value);
    const device = node('mockupDevice').value;
    const headline = node('mockupHeadline').value.trim() || 'Your product headline';
    const subheadline = node('mockupSubheadline').value.trim();
    const titleX = padding + 14;
    const maxTextWidth = device === 'none' ? 500 : 545;
    const headlineSize = headline.length > 28 ? 47 : 58;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${headlineSize}px "Space Grotesk", Arial, sans-serif`;
    wrapText(ctx, headline, titleX, 220, maxTextWidth, 67, 3);
    ctx.fillStyle = '#ffffffd6';
    ctx.font = '400 24px "Hind", Arial, sans-serif';
    wrapText(ctx, subheadline, titleX + 2, 430, maxTextWidth, 35, 3);
    ctx.fillStyle = '#ffffffa8';
    ctx.font = '500 15px "DM Mono", monospace';
    ctx.fillText('STUDIOBOX  /  CREATOR STUDIO', titleX + 2, 90);
    if (device === 'iphone') drawDevice(ctx, device, 800, 82, 280, 520, glow, shadow);
    else if (device === 'macbook') drawDevice(ctx, device, 685, 160, 455, 315, glow, shadow);
    else if (device === 'browser') drawDevice(ctx, device, 680, 150, 470, 340, glow, shadow);
    else drawDevice(ctx, device, 690, 130, 440, 410, glow, shadow);
  }

  function renderMockup() {
    const canvas = node('mockupCanvas');
    if (!canvas) return;
    drawMockup(canvas.getContext('2d'));
    node('mockupPaddingValue').value = node('mockupPadding').value;
    node('mockupShadowValue').value = node('mockupShadow').value;
    node('mockupGlowValue').value = node('mockupGlow').value;
  }

  function applyMockupPrompt() {
    const prompt = node('mockupPrompt').value.trim();
    if (!prompt) return status('Type a short prompt first.', true);
    const lower = prompt.toLowerCase();
    if (/\biphone\b|\bphone\b|\bmobile\b/.test(lower)) node('mockupDevice').value = 'iphone';
    else if (/\bmacbook\b|\blaptop\b/.test(lower)) node('mockupDevice').value = 'macbook';
    else if (/\bbrowser\b|\bwebsite frame\b|\bchrome\b/.test(lower)) node('mockupDevice').value = 'browser';
    else if (/\bno frame\b|\bno device\b|\bwithout frame\b/.test(lower)) node('mockupDevice').value = 'none';
    if (/\bmesh\b|\bmesh gradient\b/.test(lower)) node('mockupBackground').value = 'mesh';
    else if (/purple|violet|lavender/.test(lower)) node('mockupBackground').value = 'purple';
    else if (/sunset|orange|coral|pink/.test(lower)) node('mockupBackground').value = 'sunset';
    else if (/mint|green|emerald/.test(lower)) node('mockupBackground').value = 'mint';
    else if (/ocean|blue|cyan|teal/.test(lower)) node('mockupBackground').value = 'ocean';
    else if (/light|white|cream|bright/.test(lower)) node('mockupBackground').value = 'light';
    if (/strong|deep|dramatic shadow/.test(lower)) node('mockupShadow').value = '88';
    else if (/no shadow|flat design/.test(lower)) node('mockupShadow').value = '0';
    if (/glowing|glow/.test(lower)) node('mockupGlow').value = '82';
    else if (/no glow|without glow/.test(lower)) node('mockupGlow').value = '0';
    if (/spacious|wide padding|lots of padding/.test(lower)) node('mockupPadding').value = '90';
    else if (/tight padding|compact/.test(lower)) node('mockupPadding').value = '30';
    const headline = prompt.match(/headline\s*[:=]?\s*["'“]([^"'”]+)["'”]/i);
    if (headline) node('mockupHeadline').value = headline[1].trim().slice(0, 80);
    const subheadline = prompt.match(/(?:subheadline|subtitle)\s*[:=]?\s*["'“]([^"'”]+)["'”]/i);
    if (subheadline) node('mockupSubheadline').value = subheadline[1].trim().slice(0, 120);
    renderMockup();
    status('Prompt applied locally. Adjust any setting with the controls.');
  }

  async function loadMockupImage(event) {
    const file = event.target.files[0];
    if (!file) {
      mockup.image = null;
      renderMockup();
      return;
    }
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 20 * 1024 * 1024) {
      event.target.value = '';
      return status('Choose a PNG, JPEG, or WebP image up to 20 MB.', true);
    }
    if (mockup.objectUrl) URL.revokeObjectURL(mockup.objectUrl);
    mockup.objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      mockup.image = image;
      renderMockup();
      status(`Screenshot loaded (${image.naturalWidth} × ${image.naturalHeight}). It stays on this device.`);
    };
    image.onerror = () => {
      URL.revokeObjectURL(mockup.objectUrl);
      mockup.objectUrl = '';
      mockup.image = null;
      event.target.value = '';
      status('This image could not be opened. Try another file.', true);
    };
    image.src = mockup.objectUrl;
  }

  function downloadMockupPNG() {
    const isPro = window.StudioBoxMembership?.isPro() === true;
    const width = isPro ? 3840 : 2400;
    const height = isPro ? 2160 : 1350;
    const output = document.createElement('canvas');
    output.width = width;
    output.height = height;
    const context = output.getContext('2d');
    if (!context) return status('High-resolution canvas export is unavailable in this browser.', true);
    context.scale(width / 1200, height / 675);
    drawMockup(context);
    output.toBlob(blob => {
      if (!blob) return status('Could not export the PNG. Try again.', true);
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.href = url;
      link.download = 'StudioBox-mockup-2x.png';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      status(`Downloaded a ${width} × ${height} ${isPro ? 'Pro 4K' : '2×'} PNG.`);
    }, 'image/png');
  }

  function drawPreviewImage(ctx, image, x, y, width, height) {
    if (!image) {
      ctx.fillStyle = '#64748b';
      ctx.fillRect(x, y, width, height);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 16px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Upload a thumbnail', x + width / 2, y + height / 2);
      return;
    }
    drawCover(ctx, image, x, y, width, height, 8);
  }

  function drawThumbnailPreview(canvas, image, side) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dark = node('thumbnailPreviewMode').value === 'dark';
    const mobile = node('thumbnailPreviewLayout').value === 'mobile';
    const bg = dark ? '#0f1115' : '#f8fafc';
    const card = dark ? '#1c1f24' : '#ffffff';
    const ink = dark ? '#f1f5f9' : '#0f172a';
    const muted = dark ? '#a1a1aa' : '#64748b';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (mobile) {
      ctx.fillStyle = '#08090b';
      roundedRect(ctx, 116, 5, 288, 350, 28);
      ctx.fill();
      ctx.fillStyle = card;
      roundedRect(ctx, 124, 13, 272, 334, 23);
      ctx.fill();
      ctx.fillStyle = ink;
      ctx.font = '700 17px Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('YouTube', 144, 39);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(374, 39, 10, 0, Math.PI * 2);
      ctx.fill();
      drawPreviewImage(ctx, image, 137, 64, 246, 139);
      ctx.fillStyle = ink;
      ctx.font = '600 14px Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`Creator video · Option ${side.toUpperCase()}`, 138, 214);
      ctx.fillStyle = muted;
      ctx.font = '12px Arial, sans-serif';
      ctx.fillText('StudioBox Creator · 18K views · 2 days ago', 138, 238);
      ctx.beginPath();
      ctx.arc(151, 283, 14, 0, Math.PI * 2);
      ctx.fillStyle = '#10b981';
      ctx.fill();
      ctx.fillStyle = ink;
      ctx.font = '13px Arial, sans-serif';
      ctx.fillText('StudioBox Creator', 176, 283);
      return;
    }
    ctx.fillStyle = card;
    ctx.fillRect(0, 0, 520, 48);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(20, 15);
    ctx.lineTo(39, 24);
    ctx.lineTo(20, 33);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.font = '700 16px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('YouTube', 47, 24);
    ctx.fillStyle = dark ? '#33363d' : '#e5e7eb';
    roundedRect(ctx, 225, 11, 222, 26, 13);
    ctx.fill();
    drawPreviewImage(ctx, image, 14, 63, 492, 209);
    ctx.fillStyle = ink;
    ctx.textBaseline = 'top';
    ctx.font = '600 17px Arial, sans-serif';
    ctx.fillText(`A creator’s guide · Option ${side.toUpperCase()}`, 14, 283);
    ctx.fillStyle = muted;
    ctx.font = '13px Arial, sans-serif';
    ctx.fillText('StudioBox Creator · 18K views · 2 days ago', 14, 309);
    ctx.beginPath();
    ctx.arc(27, 342, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#10b981';
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.font = '12px Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('StudioBox Creator', 49, 342);
  }

  function renderThumbnailPreviews() {
    drawThumbnailPreview(node('thumbnailPreviewCanvasA'), thumbnailImages.a?.image || null, 'a');
    drawThumbnailPreview(node('thumbnailPreviewCanvasB'), thumbnailImages.b?.image || null, 'b');
  }

  function loadThumbnailImage(event, side) {
    const file = event.target.files[0];
    if (!file) {
      thumbnailImages[side] = null;
      renderThumbnailPreviews();
      return;
    }
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 20 * 1024 * 1024) {
      event.target.value = '';
      const message = node('thumbnailPreviewStatus');
      if (message) {
        message.textContent = 'Choose a PNG, JPEG, or WebP thumbnail up to 20 MB.';
        message.classList.add('error');
      }
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      if (thumbnailImages[side]?.url) URL.revokeObjectURL(thumbnailImages[side].url);
      thumbnailImages[side] = { image, url };
      const message = node('thumbnailPreviewStatus');
      if (message) {
        message.textContent = `Thumbnail ${side.toUpperCase()} is ready. Both previews are rendered locally.`;
        message.classList.remove('error');
      }
      renderThumbnailPreviews();
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      event.target.value = '';
      const message = node('thumbnailPreviewStatus');
      if (message) {
        message.textContent = 'Could not open that thumbnail image. Try another file.';
        message.classList.add('error');
      }
    };
    image.src = url;
  }

  function setup() {
    if (!node('mockupCanvas')) return;
    ['mockupDevice', 'mockupBackground', 'mockupPadding', 'mockupShadow', 'mockupGlow', 'mockupHeadline', 'mockupSubheadline']
      .forEach(id => node(id).addEventListener('input', renderMockup));
    node('mockupImageFile').addEventListener('change', loadMockupImage);
    node('thumbnailPreviewA').addEventListener('change', event => loadThumbnailImage(event, 'a'));
    node('thumbnailPreviewB').addEventListener('change', event => loadThumbnailImage(event, 'b'));
    node('thumbnailPreviewMode').addEventListener('change', renderThumbnailPreviews);
    node('thumbnailPreviewLayout').addEventListener('change', renderThumbnailPreviews);
    renderMockup();
    renderThumbnailPreviews();
    window.addEventListener('beforeunload', () => {
      if (mockup.objectUrl) URL.revokeObjectURL(mockup.objectUrl);
      ['a', 'b'].forEach(side => {
        if (thumbnailImages[side]?.url) URL.revokeObjectURL(thumbnailImages[side].url);
      });
    });
  }

  Object.assign(window, { applyMockupPrompt, downloadMockupPNG });
  window.addEventListener('DOMContentLoaded', setup);
})();
