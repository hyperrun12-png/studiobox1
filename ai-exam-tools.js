(function () {
  let scanImage = null;
  let scanCanvasContext = null;
  let scanPreviewSource = null;
  let scanPreviewTransform = null;
  let scanCorners = [];
  let scanDraggingCorner = -1;
  let thumbPreviewUrl = null;
  let upscaleUrl = null;

  try {
    localStorage.removeItem('StudioBox-gemini-api-key');
  } catch (error) {
    console.warn('Could not remove the retired Gemini API key from localStorage.', error);
  }

  function setStatus(id, message, isError) {
    const element = document.getElementById(id);
    if (!element) return;
    element.textContent = message;
    element.classList.toggle('error', Boolean(isError));
  }

  async function callGeminiAPI(prompt, fileData) {
    const creditStatus = await window.StudioBoxMembership?.consumeAI();
    if (creditStatus && !creditStatus.allowed) {
      return { text: creditStatus.message || 'You have used all 5 free AI credits for today. Credits refresh daily, or upgrade to Pro for unlimited AI tools.', mode: 'limit' };
    }
    let requestTimeout;
    try {
      const controller = new AbortController();
      requestTimeout = window.setTimeout(() => controller.abort(), 60000);
      const response = await fetch('/api/gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: String(prompt || ''), fileData: fileData || null }),
        signal: controller.signal
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(result?.error || `AI request failed (HTTP ${response.status}).`);
      }
      if (typeof result?.text !== 'string' || !result.text.trim()) {
        throw new Error('The AI service returned an empty response. Please try again.');
      }
      return { text: result.text.trim(), mode: 'gemini' };
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('The AI request timed out. Please try again.');
      if (error instanceof TypeError) {
        throw new Error('Could not reach StudioBox AI. Check the Cloudflare deployment and your internet connection, then try again.');
      }
      throw error;
    } finally {
      window.clearTimeout(requestTimeout);
    }
  }

  function setAIOutput(outputId, statusId, result, successMessage) {
    document.getElementById(outputId).value = result.text;
    if (result.mode === 'limit') return setStatus(statusId, result.text, true);
    setStatus(statusId, successMessage);
  }

  async function loadPDFText(file) {
    if (!window.pdfjsLib) {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
        script.onload = () => window.pdfjsLib ? resolve() : reject(new Error('PDF.js loaded without its API.'));
        script.onerror = () => reject(new Error('Could not load PDF.js. Check your internet connection.'));
        document.head.appendChild(script);
      });
    }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const pdf = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const pages = [];
    const pageLimit = Math.min(pdf.numPages, 30);
    for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber += 1) {
      setStatus('aiSummaryStatus', `Reading PDF page ${pageNumber} of ${pageLimit}…`);
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(content.items.map(item => item.str || '').join(' '));
      page.cleanup();
    }
    if (pdf.numPages > pageLimit) pages.push(`[Only the first ${pageLimit} pages of ${pdf.numPages} were read.]`);
    return pages.join('\n').trim();
  }

  async function summarizeWithGemini() {
    const file = document.getElementById('aiSummaryFile').files[0];
    let text = document.getElementById('aiSummaryInput').value.trim();
    if (file) {
      if (file.size > 25 * 1024 * 1024) return setStatus('aiSummaryStatus', 'Choose a PDF smaller than 25 MB.', true);
      try {
        text = await loadPDFText(file);
      } catch (error) {
        return setStatus('aiSummaryStatus', error.message || 'Could not read this PDF.', true);
      }
    }
    if (!text) return setStatus('aiSummaryStatus', 'Choose a PDF or paste document text first.', true);
    if (text.length > 40000) text = text.slice(0, 40000);
    setStatus('aiSummaryStatus', 'Preparing the summary…');
    try {
      const result = await callGeminiAPI(`Summarize the following document accurately. Use a short overview and concise key points. Do not invent facts.\n\nDOCUMENT TEXT:\n${text}`);
      setAIOutput('aiSummaryOutput', 'aiSummaryStatus', result, 'Summary generated with Gemini.');
    } catch (error) {
      setStatus('aiSummaryStatus', error.message || 'The AI request failed. Please try again.', true);
    }
  }

  async function fileToBase64(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    const chunkSize = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
    }
    return btoa(binary);
  }

  function mediaMimeType(file) {
    if (/^(audio|video)\//i.test(file.type)) return file.type;
    const extension = file.name.split('.').pop().toLowerCase();
    const mimeTypes = {
      aac: 'audio/aac',
      flac: 'audio/flac',
      m4a: 'audio/mp4',
      mp3: 'audio/mpeg',
      mp4: 'video/mp4',
      mov: 'video/quicktime',
      ogg: 'audio/ogg',
      wav: 'audio/wav',
      webm: 'video/webm'
    };
    return Object.prototype.hasOwnProperty.call(mimeTypes, extension) ? mimeTypes[extension] : 'audio/mpeg';
  }

  async function transcribeWithGemini() {
    const file = document.getElementById('aiSpeechFile').files[0];
    if (!file) return setStatus('aiSpeechStatus', 'Choose an audio or video file first.', true);
    if (file.size > 15 * 1024 * 1024) return setStatus('aiSpeechStatus', 'Audio and video files must be 15 MB or smaller.', true);
    const language = document.getElementById('aiSpeechLanguage').value;
    try {
      const fileData = { mimeType: mediaMimeType(file), data: await fileToBase64(file) };
      setStatus('aiSpeechStatus', 'Sending media securely to Gemini for transcription…');
      const result = await callGeminiAPI(`Transcribe the spoken words in the attached audio or video accurately. Preserve the spoken language and punctuation. Requested language: ${language}. Return only the transcript.`, fileData);
      setAIOutput('aiSpeechOutput', 'aiSpeechStatus', result, 'Audio transcribed with Gemini.');
    } catch (error) {
      setStatus('aiSpeechStatus', error.message || 'Could not prepare this audio file.', true);
    }
  }

  async function generateYoutubeSEO() {
    const topic = document.getElementById('aiYoutubeTopic').value.trim();
    if (!topic) return setStatus('aiYoutubeStatus', 'Enter a video topic first.', true);
    const audience = document.getElementById('aiYoutubeAudience').value.trim() || 'general viewers';
    const language = document.getElementById('aiYoutubeLanguage').value;
    const details = document.getElementById('aiYoutubeDetails').value.trim() || 'No extra points supplied.';
    setStatus('aiYoutubeStatus', 'Drafting video metadata…');
    const prompt = `Create an accurate YouTube SEO draft in ${language}. Suggest three clear, non-misleading titles, a concise description, and 10 relevant keyword phrases. Avoid claims of guaranteed views or ranking. Adapt to the target audience and details below.\nVIDEO TOPIC: ${topic}\nAUDIENCE: ${audience}\nKEY POINTS: ${details}`;
    try {
      const result = await callGeminiAPI(prompt);
      setAIOutput('aiYoutubeOutput', 'aiYoutubeStatus', result, 'SEO draft generated with Gemini.');
    } catch (error) {
      setStatus('aiYoutubeStatus', error.message || 'The AI request failed. Please try again.', true);
    }
  }

  async function copyAIOutput(outputId, statusId, button) {
    const text = document.getElementById(outputId).value.trim();
    if (!text) return setStatus(statusId, 'There is no output to copy yet.', true);
    try {
      await navigator.clipboard.writeText(text);
      setStatus(statusId, 'Copied to clipboard.');
    } catch (error) {
      setStatus(statusId, 'Clipboard access failed. Select the output and copy it manually.', true);
    }
  }

  async function extractImageTextWithOCR() {
    const file = document.getElementById('imageOcrFile').files[0];
    if (!file) return setStatus('imageOcrStatus', 'Choose an image first.', true);
    if (file.size > 20 * 1024 * 1024) return setStatus('imageOcrStatus', 'Choose an image smaller than 20 MB.', true);
    setStatus('imageOcrStatus', 'Loading Tesseract.js OCR…');
    try {
      const tesseract = window.Tesseract || await window.ensureTesseract();
      const worker = await tesseract.createWorker('eng', 1, {
        logger: progress => {
          if (progress.status === 'recognizing text') {
            setStatus('imageOcrStatus', `Recognizing image text… ${Math.round((progress.progress || 0) * 100)}%`);
          }
        }
      });
      try {
        const result = await worker.recognize(file);
        document.getElementById('imageOcrOutput').value = result.data.text.trim();
      } finally {
        await worker.terminate();
      }
      setStatus('imageOcrStatus', 'OCR finished. Review the text and correct any recognition errors.');
    } catch (error) {
      setStatus('imageOcrStatus', error.message || 'OCR could not process this image.', true);
    }
  }

  async function copyOCRText() {
    const text = document.getElementById('imageOcrOutput').value.trim();
    if (!text) return setStatus('imageOcrStatus', 'Extract text from an image before copying.', true);
    try {
      await navigator.clipboard.writeText(text);
      setStatus('imageOcrStatus', 'Recognized text copied.');
    } catch (error) {
      setStatus('imageOcrStatus', 'Clipboard access failed. Select the text and copy it manually.', true);
    }
  }

  async function upscaleImage() {
    const file = document.getElementById('aiUpscaleFile').files[0];
    if (!file) return setStatus('aiUpscaleStatus', 'Choose an image first.', true);
    const creditStatus = await window.StudioBoxMembership?.consumeAI();
    if (creditStatus && !creditStatus.allowed) return setStatus('aiUpscaleStatus', creditStatus.message || 'You have used all 5 free AI credits for today. Credits refresh daily, or upgrade to Pro for unlimited AI tools.', true);
    try {
      const image = await createImageBitmap(file);
      const scale = Number(document.getElementById('aiUpscaleFactor').value);
      const width = image.width * scale;
      const height = image.height * scale;
      if (width > 8000 || height > 8000 || width * height > 40000000) {
        image.close();
        return setStatus('aiUpscaleStatus', 'The selected scale would exceed the 40-megapixel output limit.', true);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas is unavailable in this browser.');
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, width, height);
      image.close();
      const blob = await new Promise((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error('Could not encode the upscaled image.')), 'image/png'));
      if (upscaleUrl) URL.revokeObjectURL(upscaleUrl);
      upscaleUrl = URL.createObjectURL(blob);
      const preview = document.getElementById('aiUpscaleOutput');
      preview.replaceChildren();
      const outputImage = document.createElement('img');
      outputImage.className = 'thumbnail-preview';
      outputImage.src = upscaleUrl;
      outputImage.alt = 'Upscaled image preview';
      preview.appendChild(outputImage);
      preview.hidden = false;
      const link = document.getElementById('aiUpscaleDownload');
      link.href = upscaleUrl;
      link.hidden = false;
      setStatus('aiUpscaleStatus', `Created a ${width} × ${height} pixel PNG.`);
    } catch (error) {
      setStatus('aiUpscaleStatus', error.message || 'Could not upscale this image.', true);
    }
  }

  const examRules = {
    'ssc-cgl': { name: 'SSC CGL', min: 18, max: { general: 32, obc: 35, scst: 37, pwd: 42 }, attempts: { general: null, obc: null, scst: null, pwd: null } },
    'upsc-cse': { name: 'UPSC CSE', min: 21, max: { general: 32, obc: 35, scst: 37, pwd: 42 }, attempts: { general: 6, obc: 9, scst: Infinity, pwd: 9 } },
    'rrb-ntpc': { name: 'RRB NTPC', min: 18, max: { general: 33, obc: 36, scst: 38, pwd: 43 }, attempts: { general: null, obc: null, scst: null, pwd: null } },
    'ibps-po': { name: 'IBPS PO', min: 20, max: { general: 30, obc: 33, scst: 35, pwd: 40 }, attempts: { general: null, obc: null, scst: null, pwd: null } }
  };
  const categoryNames = { general: 'General', obc: 'OBC', scst: 'SC/ST', pwd: 'PwBD' };

  function parseDate(value) {
    if (!value) return null;
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function ageOn(birth, cutoff) {
    let years = cutoff.getFullYear() - birth.getFullYear();
    let months = cutoff.getMonth() - birth.getMonth();
    let days = cutoff.getDate() - birth.getDate();
    if (days < 0) {
      months -= 1;
      const daysInPreviousMonth = new Date(cutoff.getFullYear(), cutoff.getMonth(), 0).getDate();
      days += daysInPreviousMonth;
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    return { years, months, days };
  }

  function calculateExamEligibility() {
    const birth = parseDate(document.getElementById('examDob').value);
    const cutoff = parseDate(document.getElementById('examCutoff').value);
    if (!birth || !cutoff) return setStatus('examAgeStatus', 'Enter both the date of birth and cut-off date.', true);
    if (birth > cutoff) return setStatus('examAgeStatus', 'Date of birth cannot be after the cut-off date.', true);
    const preset = document.getElementById('examPreset').value;
    const category = document.getElementById('examCategory').value;
    const rule = examRules[preset];
    const age = ageOn(birth, cutoff);
    const maximum = rule.max[category];
    const isEligible = age.years >= rule.min && age.years <= maximum;
    const attemptsLimit = rule.attempts[category];
    const attemptsUsed = Number(document.getElementById('examAttemptsUsed').value);
    if (!Number.isInteger(attemptsUsed) || attemptsUsed < 0) return setStatus('examAgeStatus', 'Attempts used must be a non-negative whole number.', true);
    let attemptsMessage = attemptsLimit === null
      ? 'No separate attempt cap in this estimate; age limit applies.'
      : attemptsLimit === Infinity
        ? 'Unlimited attempts under this category estimate, subject to age and other rules.'
        : `${Math.max(0, attemptsLimit - attemptsUsed)} remaining of ${attemptsLimit} estimated attempts.`;
    const result = document.getElementById('examAgeOutput');
    result.innerHTML = `<div class="metric-result-row"><strong>Exam / category</strong><span>${rule.name} · ${categoryNames[category]}</span></div><div class="metric-result-row"><strong>Age on cut-off</strong><span>${age.years} years, ${age.months} months, ${age.days} days</span></div><div class="metric-result-row"><strong>Estimated eligibility</strong><span>${isEligible ? 'Within the displayed age range' : 'Outside the displayed age range'}</span></div><div class="metric-result-row"><strong>Age range used</strong><span>${rule.min} through ${maximum} completed years</span></div><div class="metric-result-row"><strong>Attempts</strong><span>${attemptsMessage}</span></div>`;
    setStatus('examAgeStatus', 'Estimate calculated. Verify the official notification for this recruitment cycle.');
  }

  function imageFromFile(file) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      const url = URL.createObjectURL(file);
      image.onload = () => {
        URL.revokeObjectURL(url);
        resolve(image);
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Could not read this image.'));
      };
      image.src = url;
    });
  }

  async function makeThumbImage() {
    const file = document.getElementById('thumbFile').files[0];
    if (!file) return setStatus('thumbStatus', 'Choose an image first.', true);
    try {
      const image = await imageFromFile(file);
      if (image.naturalWidth * image.naturalHeight > 40000000) return setStatus('thumbStatus', 'Image exceeds the 40-megapixel limit.', true);
      const zoom = Number(document.getElementById('thumbZoom').value) / 100;
      const sourceSide = Math.min(image.naturalWidth, image.naturalHeight) / zoom;
      const maxX = Math.max(0, image.naturalWidth - sourceSide);
      const maxY = Math.max(0, image.naturalHeight - sourceSide);
      const sx = maxX * Number(document.getElementById('thumbCropX').value) / 100;
      const sy = maxY * Number(document.getElementById('thumbCropY').value) / 100;
      const canvas = document.createElement('canvas');
      canvas.width = 240;
      canvas.height = 240;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('Canvas is unavailable in this browser.');
      context.drawImage(image, sx, sy, sourceSide, sourceSide, 0, 0, 240, 240);
      if (document.getElementById('thumbThreshold').checked) {
        const pixels = context.getImageData(0, 0, 240, 240);
        const threshold = Number(document.getElementById('thumbThresholdLevel').value);
        for (let index = 0; index < pixels.data.length; index += 4) {
          const gray = pixels.data[index] * 0.299 + pixels.data[index + 1] * 0.587 + pixels.data[index + 2] * 0.114;
          const value = gray >= threshold ? 255 : 0;
          pixels.data[index] = pixels.data[index + 1] = pixels.data[index + 2] = value;
          pixels.data[index + 3] = 255;
        }
        context.putImageData(pixels, 0, 0);
      }
      let blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      for (let quality = 0.82; blob && blob.size > 50 * 1024 && quality >= 0.42; quality -= 0.1) {
        blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      }
      if (!blob) throw new Error('Could not encode the output image.');
      if (thumbPreviewUrl) URL.revokeObjectURL(thumbPreviewUrl);
      thumbPreviewUrl = URL.createObjectURL(blob);
      const preview = document.getElementById('thumbPreview');
      preview.replaceChildren();
      const outputImage = document.createElement('img');
      outputImage.className = 'thumbnail-preview';
      outputImage.src = thumbPreviewUrl;
      outputImage.alt = 'Prepared 240 by 240 pixel thumb impression or declaration image';
      preview.appendChild(outputImage);
      preview.hidden = false;
      const link = document.getElementById('thumbDownload');
      link.href = thumbPreviewUrl;
      link.hidden = false;
      const sizeKB = (blob.size / 1024).toFixed(1);
      const sizeNote = blob.size < 20 * 1024 ? ' Below the example 20 KB minimum; check the current form requirements.' : blob.size > 50 * 1024 ? ' Above the example 50 KB maximum; try reducing image detail or choosing another source.' : ' Within the example 20–50 KB range.';
      setStatus('thumbStatus', `Output: 240 × 240 px, ${sizeKB} KB.${sizeNote}`);
    } catch (error) {
      setStatus('thumbStatus', error.message || 'Could not prepare this image.', true);
    }
  }

  function orientedScanSource() {
    if (!scanImage) return null;
    const degrees = Number(document.getElementById('scanRotation').value);
    const rotated = document.createElement('canvas');
    const swap = degrees === 90 || degrees === 270;
    const originalWidth = swap ? scanImage.naturalHeight : scanImage.naturalWidth;
    const originalHeight = swap ? scanImage.naturalWidth : scanImage.naturalHeight;
    const sourceScale = Math.min(1, 1600 / Math.max(originalWidth, originalHeight));
    rotated.width = Math.max(1, Math.round(originalWidth * sourceScale));
    rotated.height = Math.max(1, Math.round(originalHeight * sourceScale));
    const context = rotated.getContext('2d');
    if (!context) return null;
    context.translate(rotated.width / 2, rotated.height / 2);
    context.rotate(degrees * Math.PI / 180);
    context.scale(sourceScale, sourceScale);
    context.drawImage(scanImage, -scanImage.naturalWidth / 2, -scanImage.naturalHeight / 2);
    const preview = document.createElement('canvas');
    const scale = Math.min(1, 1200 / Math.max(rotated.width, rotated.height));
    preview.width = Math.max(1, Math.round(rotated.width * scale));
    preview.height = Math.max(1, Math.round(rotated.height * scale));
    const previewContext = preview.getContext('2d');
    if (!previewContext) return null;
    previewContext.drawImage(rotated, 0, 0, preview.width, preview.height);
    return preview;
  }

  function paintScanPreview() {
    const canvas = document.getElementById('scanCanvas');
    if (!canvas || !scanImage) return;
    const source = orientedScanSource();
    if (!source) return;
    const scale = Math.min(canvas.width / source.width, canvas.height / source.height);
    const width = Math.round(source.width * scale);
    const height = Math.round(source.height * scale);
    const left = Math.round((canvas.width - width) / 2);
    const top = Math.round((canvas.height - height) / 2);
    scanCanvasContext.clearRect(0, 0, canvas.width, canvas.height);
    scanCanvasContext.fillStyle = '#dce4dc';
    scanCanvasContext.fillRect(0, 0, canvas.width, canvas.height);
    scanCanvasContext.drawImage(source, left, top, width, height);
    if (!scanCorners.length) {
      scanCorners = [[left + width * .08, top + height * .08], [left + width * .92, top + height * .08], [left + width * .92, top + height * .92], [left + width * .08, top + height * .92]];
    }
    scanCorners = scanCorners.map(([x, y]) => [Math.max(left, Math.min(left + width, x)), Math.max(top, Math.min(top + height, y))]);
    scanCanvasContext.beginPath();
    scanCanvasContext.moveTo(...scanCorners[0]);
    scanCorners.slice(1).forEach(point => scanCanvasContext.lineTo(...point));
    scanCanvasContext.closePath();
    scanCanvasContext.fillStyle = 'rgba(182, 239, 67, .18)';
    scanCanvasContext.fill();
    scanCanvasContext.strokeStyle = '#047857';
    scanCanvasContext.lineWidth = 3;
    scanCanvasContext.stroke();
    scanCorners.forEach(([x, y], index) => {
      scanCanvasContext.beginPath();
      scanCanvasContext.arc(x, y, 10, 0, Math.PI * 2);
      scanCanvasContext.fillStyle = '#fff';
      scanCanvasContext.fill();
      scanCanvasContext.strokeStyle = '#047857';
      scanCanvasContext.lineWidth = 3;
      scanCanvasContext.stroke();
      scanCanvasContext.fillStyle = '#17231b';
      scanCanvasContext.font = 'bold 12px Arial';
      scanCanvasContext.fillText(String(index + 1), x - 3, y + 4);
    });
    scanPreviewSource = source;
    scanPreviewTransform = { left, top, scale };
  }

  function onScanPointerDown(event) {
    if (!scanImage) return;
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * canvas.width / rect.width;
    const y = (event.clientY - rect.top) * canvas.height / rect.height;
    scanDraggingCorner = scanCorners.reduce((nearest, point, index) => {
      const distance = Math.hypot(point[0] - x, point[1] - y);
      return distance < nearest.distance ? { index, distance } : nearest;
    }, { index: -1, distance: 28 }).index;
    if (scanDraggingCorner >= 0) {
      canvas.setPointerCapture(event.pointerId);
      onScanPointerMove(event);
    }
  }

  function onScanPointerMove(event) {
    if (scanDraggingCorner < 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    scanCorners[scanDraggingCorner] = [
      (event.clientX - rect.left) * event.currentTarget.width / rect.width,
      (event.clientY - rect.top) * event.currentTarget.height / rect.height
    ];
    paintScanPreview();
  }

  function onScanPointerUp() {
    scanDraggingCorner = -1;
  }

  function resetScanCorners() {
    scanCorners = [];
    paintScanPreview();
  }

  function perspectiveCorrect(source, corners) {
    const [topLeft, topRight, bottomRight, bottomLeft] = corners;
    const width = Math.max(1, Math.round(Math.max(
      Math.hypot(topRight[0] - topLeft[0], topRight[1] - topLeft[1]),
      Math.hypot(bottomRight[0] - bottomLeft[0], bottomRight[1] - bottomLeft[1])
    )));
    const height = Math.max(1, Math.round(Math.max(
      Math.hypot(bottomLeft[0] - topLeft[0], bottomLeft[1] - topLeft[1]),
      Math.hypot(bottomRight[0] - topRight[0], bottomRight[1] - topRight[1])
    )));
    const outputWidth = Math.min(width, 1800);
    const outputHeight = Math.min(height, 2400);
    const sourceData = source.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, source.width, source.height);
    const output = document.createElement('canvas');
    output.width = outputWidth;
    output.height = outputHeight;
    const outputContext = output.getContext('2d', { willReadFrequently: true });
    if (!outputContext) throw new Error('Canvas is unavailable in this browser.');
    const targetData = outputContext.createImageData(outputWidth, outputHeight);
    for (let y = 0; y < outputHeight; y += 1) {
      const v = outputHeight === 1 ? 0 : y / (outputHeight - 1);
      for (let x = 0; x < outputWidth; x += 1) {
        const u = outputWidth === 1 ? 0 : x / (outputWidth - 1);
        const sourceX = (1 - u) * (1 - v) * topLeft[0] + u * (1 - v) * topRight[0] + u * v * bottomRight[0] + (1 - u) * v * bottomLeft[0];
        const sourceY = (1 - u) * (1 - v) * topLeft[1] + u * (1 - v) * topRight[1] + u * v * bottomRight[1] + (1 - u) * v * bottomLeft[1];
        const from = (Math.floor(sourceY) * source.width + Math.floor(sourceX)) * 4;
        const to = (y * outputWidth + x) * 4;
        targetData.data[to] = sourceData.data[from];
        targetData.data[to + 1] = sourceData.data[from + 1];
        targetData.data[to + 2] = sourceData.data[from + 2];
        targetData.data[to + 3] = 255;
      }
    }
    outputContext.putImageData(targetData, 0, 0);
    if (document.getElementById('scanEnhance').checked) {
      const cleaned = document.createElement('canvas');
      cleaned.width = output.width;
      cleaned.height = output.height;
      const context = cleaned.getContext('2d');
      if (!context) throw new Error('Canvas is unavailable in this browser.');
      context.filter = 'grayscale(0.18) contrast(1.18) brightness(1.03)';
      context.drawImage(output, 0, 0);
      return cleaned;
    }
    return output;
  }

  async function exportScannedDocument() {
    if (!scanImage || !scanPreviewSource || !scanPreviewTransform || scanCorners.length !== 4) return setStatus('scanStatus', 'Choose a document photo and adjust its four corners first.', true);
    setStatus('scanStatus', 'Correcting the document perspective…');
    try {
      const sourceCorners = scanCorners.map(([x, y]) => [
        (x - scanPreviewTransform.left) / scanPreviewTransform.scale,
        (y - scanPreviewTransform.top) / scanPreviewTransform.scale
      ]);
      const corrected = perspectiveCorrect(scanPreviewSource, sourceCorners);
      const imageData = corrected.toDataURL('image/jpeg', 0.78);
      if (!window.jspdf) {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
          script.onload = () => window.jspdf ? resolve() : reject(new Error('jsPDF loaded without its API.'));
          script.onerror = () => reject(new Error('Could not load jsPDF. Check your internet connection.'));
          document.head.appendChild(script);
        });
      }
      const { jsPDF } = window.jspdf;
      const landscape = corrected.width > corrected.height;
      const pdf = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'mm', format: 'a4', compress: true });
      const pageWidth = landscape ? 297 : 210;
      const pageHeight = landscape ? 210 : 297;
      const ratio = Math.min(pageWidth / corrected.width, pageHeight / corrected.height);
      const width = corrected.width * ratio;
      const height = corrected.height * ratio;
      pdf.addImage(imageData, 'JPEG', (pageWidth - width) / 2, (pageHeight - height) / 2, width, height, undefined, 'FAST');
      const blob = pdf.output('blob');
      const url = URL.createObjectURL(blob);
      const output = document.getElementById('scanOutput');
      output.replaceChildren();
      const link = document.createElement('a');
      link.href = url;
      link.download = 'StudioBox-scanned-document.pdf';
      link.className = 'btn-primary';
      link.textContent = `Download PDF (${(blob.size / 1024).toFixed(0)} KB)`;
      output.appendChild(link);
      output.hidden = false;
      setStatus('scanStatus', `Single-page PDF ready (${(blob.size / 1024).toFixed(0)} KB).`);
    } catch (error) {
      setStatus('scanStatus', error.message || 'Could not export this document.', true);
    }
  }

  function calculateExamMarks() {
    const total = Number(document.getElementById('marksTotal').value);
    const attempted = Number(document.getElementById('marksAttempted').value);
    const right = Number(document.getElementById('marksRight').value);
    const wrong = Number(document.getElementById('marksWrong').value);
    const marksPerCorrect = Number(document.getElementById('marksPerCorrect').value);
    const penalty = Number(document.getElementById('marksNegative').value);
    if (![total, attempted, right, wrong].every(Number.isInteger) || total < 1 || attempted < 0 || right < 0 || wrong < 0 || attempted > total || right + wrong !== attempted) {
      return setStatus('marksStatus', 'Use whole numbers: correct + wrong must equal attempted, and attempted cannot exceed total.', true);
    }
    if (!Number.isFinite(marksPerCorrect) || marksPerCorrect <= 0) return setStatus('marksStatus', 'Marks per correct answer must be greater than zero.', true);
    const unattempted = total - attempted;
    const score = right * marksPerCorrect - wrong * penalty;
    const accuracy = attempted ? right / attempted * 100 : 0;
    const output = document.getElementById('marksOutput');
    const rightPercent = right / total * 100;
    const wrongPercent = wrong / total * 100;
    const blankPercent = unattempted / total * 100;
    output.innerHTML = `<div class="metric-result-row"><strong>Final score</strong><span>${score.toFixed(2)} marks</span></div><div class="metric-result-row"><strong>Accuracy</strong><span>${accuracy.toFixed(2)}%</span></div><div class="metric-result-row"><strong>Correct / wrong / unattempted</strong><span>${right} / ${wrong} / ${unattempted}</span></div><div class="metric-result-row"><strong>Question breakdown</strong><span>${rightPercent.toFixed(1)}% correct · ${wrongPercent.toFixed(1)}% wrong · ${blankPercent.toFixed(1)}% unattempted</span></div><div role="img" aria-label="Visual breakdown of correct, incorrect, and unattempted questions" style="display:flex;height:18px;margin-top:12px;overflow:hidden;border-radius:9px;background:#e2e8e1"><span style="width:${rightPercent}%;background:#16a34a"></span><span style="width:${wrongPercent}%;background:#ef4444"></span><span style="width:${blankPercent}%;background:#cbd5e1"></span></div><p class="tool-note">Score = correct × ${marksPerCorrect} − wrong × ${penalty}. Confirm the marking scheme in your exam notification.</p>`;
    setStatus('marksStatus', 'Practice score calculated.');
  }

  function setupExamTools() {
    const cutoff = document.getElementById('examCutoff');
    if (cutoff && !cutoff.value) {
      const today = new Date();
      cutoff.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    }
    const attempts = document.getElementById('examAttemptsUsed');
    if (attempts) attempts.value = '0';
    const fileInput = document.getElementById('thumbFile');
    [fileInput, ...['thumbCropX', 'thumbCropY', 'thumbZoom', 'thumbThreshold', 'thumbThresholdLevel'].map(id => document.getElementById(id))]
      .filter(Boolean).forEach(input => input.addEventListener('change', () => {
        document.getElementById('thumbDownload').hidden = true;
        document.getElementById('thumbPreview').hidden = true;
      }));
    const scanCanvas = document.getElementById('scanCanvas');
    scanCanvasContext = scanCanvas.getContext('2d');
    if (!scanCanvasContext) throw new Error('Canvas is unavailable for document scanning.');
    scanCanvas.addEventListener('pointerdown', onScanPointerDown);
    document.getElementById('scanCanvas').addEventListener('pointermove', onScanPointerMove);
    document.getElementById('scanCanvas').addEventListener('pointerup', onScanPointerUp);
    document.getElementById('scanCanvas').addEventListener('pointercancel', onScanPointerUp);
    document.getElementById('scanRotation').addEventListener('change', resetScanCorners);
    document.getElementById('scanFile').addEventListener('change', async event => {
      const file = event.target.files[0];
      scanImage = null;
      scanCorners = [];
      document.getElementById('scanOutput').hidden = true;
      if (!file) return;
      try {
        scanImage = await imageFromFile(file);
        if (scanImage.naturalWidth * scanImage.naturalHeight > 40000000) {
          scanImage = null;
          return setStatus('scanStatus', 'Image exceeds the 40-megapixel limit.', true);
        }
        paintScanPreview();
        setStatus('scanStatus', 'Image ready. Drag the four numbered corner handles onto the document edges.');
      } catch (error) {
        setStatus('scanStatus', error.message || 'Could not load the document photo.', true);
      }
    });
    window.addEventListener('resize', paintScanPreview);
  }

  Object.assign(window, {
    callGeminiAPI,
    summarizeWithGemini,
    transcribeWithGemini,
    generateYoutubeSEO,
    copyAIOutput,
    extractImageTextWithOCR,
    copyOCRText,
    upscaleImage,
    calculateExamEligibility,
    makeThumbImage,
    exportScannedDocument,
    calculateExamMarks
  });

  setupExamTools();
})();
