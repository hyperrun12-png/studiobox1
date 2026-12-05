(function () {
  const rawTextTags = new Set(['script', 'style', 'textarea', 'title', 'pre']);
  const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
  const inlineTags = new Set(['a', 'abbr', 'b', 'br', 'code', 'em', 'i', 'label', 'small', 'span', 'strong', 'sub', 'sup']);
  const webToolAssets = new Map();

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function setPreviewDocument(frame, html) {
    const parsed = new DOMParser().parseFromString(String(html), 'text/html');
    parsed.querySelectorAll('script,iframe,object,embed,base,link[rel="stylesheet"],meta[http-equiv]').forEach(node => node.remove());
    parsed.querySelectorAll('*').forEach(element => {
      Array.from(element.attributes).forEach(attribute => {
        const name = attribute.name.toLowerCase();
        const value = attribute.value.trim();
        if (name.startsWith('on') || name === 'srcset' || name === 'formaction') {
          element.removeAttribute(attribute.name);
        } else if (['src', 'poster', 'action'].includes(name) && value && !/^(data:image\/|blob:)/i.test(value)) {
          element.removeAttribute(attribute.name);
        } else if ((name === 'href' || name === 'xlink:href') && /^\s*javascript:/i.test(value)) {
          element.removeAttribute(attribute.name);
        }
      });
    });
    const styles = Array.from(parsed.head.querySelectorAll('style')).map(style => style.textContent).join('\n');
    const body = parsed.body.innerHTML;
    const previewStyles = `body{margin:20px;color:#17231b;font:15px/1.6 Arial,sans-serif;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%;border-collapse:collapse}pre{white-space:pre-wrap;overflow-wrap:anywhere}`;
    frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; connect-src 'none'; img-src data: blob:; media-src data: blob:; font-src data:; style-src 'unsafe-inline'"><style>${previewStyles}\n${styles}</style></head><body>${body}</body></html>`;
  }

  function renderMarkdownInline(source) {
    const placeholders = [];
    const hold = html => {
      const marker = `\u0000${placeholders.length}\u0000`;
      placeholders.push(html);
      return marker;
    };
    let text = String(source).replace(/`([^`]+)`/g, (_, code) => hold(`<code>${escapeHTML(code)}</code>`));
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label, href) => {
      let safeHref = '';
      try {
        const url = new URL(href, window.location.href);
        if (url.protocol === 'https:' || url.protocol === 'http:' || url.protocol === 'mailto:') safeHref = url.href;
      } catch (error) {
        safeHref = '';
      }
      return safeHref ? hold(`<a href="${escapeHTML(safeHref)}" rel="noopener noreferrer">${escapeHTML(label)}</a>`) : match;
    });
    text = escapeHTML(text)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/__(.+?)__/g, '<strong>$1</strong>')
      .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>')
      .replace(/_([^_\n]+)_/g, '<em>$1</em>')
      .replace(/~~(.+?)~~/g, '<del>$1</del>');
    return text.replace(/\u0000(\d+)\u0000/g, (_, index) => placeholders[Number(index)]);
  }

  function markdownToHTML(markdown) {
    const lines = String(markdown).replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    let paragraph = [];
    let listItems = [];
    let listType = '';
    let codeLines = [];
    let inCode = false;
    const flushParagraph = () => {
      if (paragraph.length) blocks.push(`<p>${paragraph.map(renderMarkdownInline).join('<br>')}</p>`);
      paragraph = [];
    };
    const flushList = () => {
      if (listItems.length) blocks.push(`<${listType}>${listItems.map(item => `<li>${renderMarkdownInline(item)}</li>`).join('')}</${listType}>`);
      listItems = [];
      listType = '';
    };
    const flushCode = () => {
      blocks.push(`<pre><code>${escapeHTML(codeLines.join('\n'))}</code></pre>`);
      codeLines = [];
    };
    lines.forEach(line => {
      if (/^\s*```/.test(line)) {
        flushParagraph();
        flushList();
        if (inCode) flushCode();
        inCode = !inCode;
        return;
      }
      if (inCode) {
        codeLines.push(line);
        return;
      }
      if (!line.trim()) {
        flushParagraph();
        flushList();
        return;
      }
      const heading = line.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
      if (heading) {
        flushParagraph();
        flushList();
        const level = heading[1].length;
        blocks.push(`<h${level}>${renderMarkdownInline(heading[2])}</h${level}>`);
        return;
      }
      if (/^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
        flushParagraph();
        flushList();
        blocks.push('<hr>');
        return;
      }
      const listMatch = line.match(/^\s*(?:[-*+]\s+|(\d+)[.)]\s+)(.+)$/);
      if (listMatch) {
        flushParagraph();
        const nextType = listMatch[1] ? 'ol' : 'ul';
        if (listType && listType !== nextType) flushList();
        listType = nextType;
        listItems.push(listMatch[2] || listMatch[0].replace(/^\s*[-*+]\s+/, ''));
        return;
      }
      if (/^\s*>/.test(line)) {
        flushParagraph();
        flushList();
        blocks.push(`<blockquote><p>${renderMarkdownInline(line.replace(/^\s*>\s?/, ''))}</p></blockquote>`);
        return;
      }
      flushList();
      paragraph.push(line);
    });
    flushParagraph();
    flushList();
    if (inCode) flushCode();
    return blocks.join('\n');
  }

  function htmlToMarkdown(html) {
    const documentNode = new DOMParser().parseFromString(String(html), 'text/html');
    const ignored = new Set(['SCRIPT', 'STYLE', 'SVG', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE']);
    const visit = node => {
      if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || '';
      if (node.nodeType !== Node.ELEMENT_NODE || ignored.has(node.tagName)) return '';
      const content = Array.from(node.childNodes).map(visit).join('');
      const tag = node.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) return `\n\n${'#'.repeat(Number(tag[1]))} ${content.trim()}\n\n`;
      if (tag === 'br') return '\n';
      if (tag === 'hr') return '\n\n---\n\n';
      if (tag === 'pre') return `\n\n\`\`\`\n${node.textContent.trim()}\n\`\`\`\n\n`;
      if (tag === 'code') return `\`${content.trim()}\``;
      if (tag === 'strong' || tag === 'b') return `**${content}**`;
      if (tag === 'em' || tag === 'i') return `*${content}*`;
      if (tag === 'del' || tag === 's') return `~~${content}~~`;
      if (tag === 'a') {
        const href = node.getAttribute('href') || '';
        return href ? `[${content}](${href})` : content;
      }
      if (tag === 'img') return `![${node.getAttribute('alt') || ''}](${node.getAttribute('src') || ''})`;
      if (tag === 'li') {
        const parent = node.parentElement;
        const ordered = parent?.tagName === 'OL';
        const index = parent ? Array.from(parent.children).indexOf(node) + 1 : 1;
        return `${ordered ? `${index}.` : '-'} ${content.trim()}\n`;
      }
      if (tag === 'ul' || tag === 'ol') return `\n${content}\n`;
      if (tag === 'blockquote') return `\n\n${content.trim().split('\n').map(line => `> ${line}`).join('\n')}\n\n`;
      if (['p', 'div', 'section', 'article', 'header', 'footer'].includes(tag)) return `\n\n${content.trim()}\n\n`;
      return content;
    };
    return Array.from(documentNode.body.childNodes).map(visit).join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function convertMarkup() {
    const direction = document.getElementById('markupDirection').value;
    const input = document.getElementById('markupInput').value;
    const output = document.getElementById('markupOutput');
    if (!input.trim()) {
      output.value = '';
      setPreviewDocument(document.getElementById('markupPreview'), '<p>Enter Markdown or HTML to see a preview.</p>');
      return setToolStatus('markupStatus', 'Enter some content to convert.', true);
    }
    if (direction === 'markdown-to-html') {
      const html = markdownToHTML(input);
      output.value = html;
      setPreviewDocument(document.getElementById('markupPreview'), html);
    } else {
      output.value = htmlToMarkdown(input);
      setPreviewDocument(document.getElementById('markupPreview'), input);
    }
    setToolStatus('markupStatus', direction === 'markdown-to-html' ? 'Markdown converted to HTML.' : 'HTML converted to Markdown.');
  }

  function loadMarkupSample() {
    const markdown = document.getElementById('markupDirection').value === 'markdown-to-html';
    document.getElementById('markupInput').value = markdown
      ? '# StudioBox\n\nCreate a **clean table** or `HTML` snippet in your browser.\n\n- Private local processing\n- [Open StudioBox](https://studiobox.in)'
      : '<h1>StudioBox</h1><p>Create a <strong>clean table</strong> in your browser.</p><ul><li>Private local processing</li><li><a href="https://studiobox.in">Open StudioBox</a></li></ul>';
    convertMarkup();
  }

  function downloadMarkupOutput() {
    const markdown = document.getElementById('markupDirection').value === 'html-to-markdown';
    downloadWebToolOutput('markupOutput', markdown ? 'studiobox-markdown.md' : 'studiobox-markup.html', markdown ? 'text/markdown' : 'text/html', 'markupStatus');
  }

  function parseDelimitedText(source, delimiter) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    for (let index = 0; index < source.length; index += 1) {
      const character = source[index];
      if (character === '"') {
        if (quoted && source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = !quoted;
        }
      } else if (character === delimiter && !quoted) {
        row.push(cell);
        cell = '';
      } else if ((character === '\n' || character === '\r') && !quoted) {
        if (character === '\r' && source[index + 1] === '\n') index += 1;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += character;
      }
    }
    if (quoted) throw new Error('The CSV has an unclosed quoted field.');
    row.push(cell);
    rows.push(row);
    return rows.filter(item => item.some(value => value.trim() !== ''));
  }

  function detectTableDelimiter(source) {
    const firstLine = String(source).split(/\r?\n/, 1)[0] || '';
    const scores = [',', '\t', ';'].map(delimiter => {
      let quoted = false;
      let count = 0;
      for (let index = 0; index < firstLine.length; index += 1) {
        if (firstLine[index] === '"') quoted = !quoted;
        else if (firstLine[index] === delimiter && !quoted) count += 1;
      }
      return { delimiter, count };
    });
    return scores.sort((left, right) => right.count - left.count)[0].delimiter;
  }

  function escapeTableCell(value) {
    return escapeHTML(value).replace(/\r\n?|\n/g, '<br>');
  }

  function buildHTMLTable(rows) {
    if (!rows.length) throw new Error('Add CSV text, paste Excel cells, or choose a spreadsheet file first.');
    const useHeader = document.getElementById('tableFirstRowHeader').checked;
    const columns = Math.max(...rows.map(row => row.length));
    const normalized = rows.map(row => Array.from({ length: columns }, (_, index) => row[index] ?? ''));
    const headers = useHeader ? normalized.shift() : Array.from({ length: columns }, (_, index) => `Column ${index + 1}`);
    const style = document.getElementById('tableStyle').value;
    const tableClass = `studiobox-table studiobox-table-${style}`;
    const css = `.studiobox-table{width:100%;border-collapse:collapse;font:14px/1.5 Arial,sans-serif;color:#17231b}.studiobox-table th,.studiobox-table td{padding:9px 12px;text-align:left;vertical-align:top}.studiobox-table th{background:#eaf7ed;font-weight:700}.studiobox-table-clean th,.studiobox-table-clean td{border-bottom:1px solid #dfe8df}.studiobox-table-striped tbody tr:nth-child(even){background:#f3f8f3}.studiobox-table-striped th,.studiobox-table-striped td{border-bottom:1px solid #dfe8df}.studiobox-table-bordered th,.studiobox-table-bordered td{border:1px solid #d5ded5}`;
    const head = useHeader ? `<thead><tr>${headers.map(value => `<th scope="col">${escapeTableCell(value)}</th>`).join('')}</tr></thead>` : '';
    const bodyRows = normalized.map(row => `<tr>${row.map(value => `<td>${escapeTableCell(value)}</td>`).join('')}</tr>`).join('');
    return `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<style>${css}</style>\n</head>\n<body>\n<table class="${tableClass}">${head}<tbody>${bodyRows}</tbody></table>\n</body>\n</html>`;
  }

  function generateHTMLTable() {
    try {
      const rows = parseDelimitedText(document.getElementById('tableSourceInput').value, detectTableDelimiter(document.getElementById('tableSourceInput').value));
      const html = buildHTMLTable(rows);
      document.getElementById('tableHTML').value = html;
      const preview = document.getElementById('tablePreview');
      preview.innerHTML = html.match(/<table[\s\S]*?<\/table>/i)[0];
      preview.className = `web-tool-table-preview ${document.getElementById('tableStyle').value}`;
      setToolStatus('tableStatus', `HTML table created from ${rows.length} row(s).`);
    } catch (error) {
      setToolStatus('tableStatus', error.message || 'Could not generate the HTML table.', true);
    }
  }

  function loadTableSample() {
    document.getElementById('tableSourceInput').value = 'Product,Price,In stock\nNotebook,4.50,Yes\n"Pen, blue",1.25,No';
    document.getElementById('tableFirstRowHeader').checked = true;
    generateHTMLTable();
  }

  async function loadTableFile() {
    const file = document.getElementById('tableSourceFile').files[0];
    if (!file) return;
    try {
      if (/\.xlsx?$/i.test(file.name)) {
        setToolStatus('tableStatus', 'Loading the Excel reader…');
        const XLSX = await ensureExternalLibrary('xlsx');
        const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
        const sheetName = workbook.SheetNames[0];
        if (!sheetName) throw new Error('This workbook does not contain a worksheet.');
        const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: '', raw: false });
        document.getElementById('tableSourceInput').value = rows.map(row => row.map(value => String(value).replace(/\t/g, ' ')).join('\t')).join('\n');
      } else {
        document.getElementById('tableSourceInput').value = await file.text();
      }
      generateHTMLTable();
    } catch (error) {
      setToolStatus('tableStatus', error.message || 'Could not read this spreadsheet file.', true);
    }
  }

  function tokenizeHTML(source) {
    const tokens = [];
    let position = 0;
    while (position < source.length) {
      if (source[position] !== '<') {
        const nextTag = source.indexOf('<', position);
        const end = nextTag < 0 ? source.length : nextTag;
        tokens.push({ type: 'text', value: source.slice(position, end) });
        position = end;
        continue;
      }
      if (source.startsWith('<!--', position)) {
        const end = source.indexOf('-->', position + 4);
        const limit = end < 0 ? source.length : end + 3;
        tokens.push({ type: 'comment', value: source.slice(position, limit) });
        position = limit;
        continue;
      }
      let end = position + 1;
      let quote = '';
      while (end < source.length) {
        const character = source[end];
        if (quote) {
          if (character === quote) quote = '';
        } else if (character === '"' || character === "'") {
          quote = character;
        } else if (character === '>') {
          break;
        }
        end += 1;
      }
      if (end >= source.length) {
        tokens.push({ type: 'text', value: source.slice(position) });
        break;
      }
      const value = source.slice(position, end + 1);
      const match = value.match(/^<\s*(\/?)\s*([a-z][\w:-]*)/i);
      const closing = Boolean(match && match[1]);
      const name = match ? match[2].toLowerCase() : '';
      if (match && !closing && rawTextTags.has(name)) {
        const contentStart = end + 1;
        const closePattern = new RegExp(`<\\s*\\/\\s*${name}\\s*>`, 'i');
        const closeMatch = closePattern.exec(source.slice(contentStart));
        if (closeMatch) {
          const rawEnd = contentStart + closeMatch.index + closeMatch[0].length;
          tokens.push({ type: 'rawElement', value: source.slice(position, rawEnd) });
          position = rawEnd;
        } else {
          tokens.push({ type: 'rawElement', value: source.slice(position) });
          position = source.length;
        }
        continue;
      }
      tokens.push({ type: match ? 'tag' : 'text', value, name, closing });
      position = end + 1;
    }
    return tokens;
  }

  function formatHTML(minify) {
    const source = document.getElementById('htmlFormatInput').value.trim();
    const output = document.getElementById('htmlFormatOutput');
    if (!source) {
      output.value = '';
      return setToolStatus('htmlFormatStatus', 'Paste HTML to format first.', true);
    }
    const tokens = tokenizeHTML(source);
    if (minify) {
      output.value = tokens.map((token, index) => {
        if (token.type === 'text' && !token.value.trim()) {
          const previous = tokens[index - 1];
          const next = tokens[index + 1];
          return previous?.type === 'tag' && next?.type === 'tag' && inlineTags.has(previous.name) && inlineTags.has(next.name) ? ' ' : '';
        }
        return token.type === 'tag' ? token.value.trim() : token.value;
      }).join('');
      setToolStatus('htmlFormatStatus', 'HTML minified.');
      return;
    }
    const lines = [];
    let depth = 0;
    tokens.forEach(token => {
      if (token.type === 'text') {
        if (!token.value.trim()) return;
        lines.push(`${'  '.repeat(Math.max(0, depth))}${token.value.trim()}`);
        return;
      }
      if (token.type === 'rawElement') {
        lines.push(`${'  '.repeat(Math.max(0, depth))}${token.value}`);
        return;
      }
      const value = token.value.trim();
      if (token.type === 'tag' && token.closing) depth = Math.max(0, depth - 1);
      lines.push(`${'  '.repeat(Math.max(0, depth))}${value}`);
      if (token.type === 'tag' && !token.closing && !voidTags.has(token.name) && !/\/\s*>$/.test(value)) depth += 1;
    });
    output.value = lines.join('\n');
    setToolStatus('htmlFormatStatus', 'HTML beautified.');
  }

  function loadHTMLFormatSample() {
    document.getElementById('htmlFormatInput').value = '<!doctype html><html><head><title>Sample</title></head><body><main><h1>Hello, StudioBox!</h1><p>Format <strong>HTML</strong> in your browser.</p><pre>  keep   spacing  </pre></main></body></html>';
    formatHTML(false);
  }

  function previewHTMLExport() {
    const source = document.getElementById('htmlExportInput').value.trim();
    if (!source) return setToolStatus('htmlExportStatus', 'Paste HTML to preview and export.', true);
    window.clearTimeout(setupWebTools.previewTimer);
    setPreviewDocument(document.getElementById('htmlExportPreview'), source);
    setToolStatus('htmlExportStatus', 'Preview updated. Scripts and external resources are blocked.');
  }

  function loadHTMLExportSample() {
    document.getElementById('htmlExportInput').value = '<main style="max-width:680px;margin:40px auto;padding:32px;border:1px solid #dfe8df;border-radius:20px;background:#ffffff"><p style="color:#4a7621;font-weight:700">STUDIOBOX · WEB TOOLS</p><h1 style="font:700 36px Arial,sans-serif">A simple HTML card</h1><p>Paste a page or a small snippet, preview it safely, then export a PNG or PDF snapshot.</p><ul><li>Runs in your browser</li><li>No content upload</li><li>Clean green-and-white styling</li></ul></main>';
    previewHTMLExport();
  }

  async function exportHTMLSnapshot(format) {
    const source = document.getElementById('htmlExportInput').value.trim();
    if (!source) return setToolStatus('htmlExportStatus', 'Paste HTML before exporting.', true);
    try {
      previewHTMLExport();
      setToolStatus('htmlExportStatus', 'Preparing the rendered snapshot…');
      await new Promise(resolve => setTimeout(resolve, 120));
      const frame = document.getElementById('htmlExportPreview');
      const frameDocument = frame.contentDocument;
      if (!frameDocument?.body) throw new Error('The HTML preview is not ready yet. Try updating it again.');
      const width = Math.max(frameDocument.body.scrollWidth, frame.clientWidth);
      const height = Math.max(frameDocument.body.scrollHeight, frameDocument.documentElement.scrollHeight);
      if (width * height > 18000000 || width > 18000 || height > 18000) throw new Error('This page is too large to export safely. Reduce its size and try again.');
      const html2canvas = await ensureExternalLibrary('html2canvas');
      const canvas = await html2canvas(frameDocument.body, {
        backgroundColor: '#ffffff',
        scale: 1,
        logging: false,
        useCORS: false,
        windowWidth: width,
        windowHeight: height
      });
      const pngBlob = await new Promise((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not create the PNG image.')), 'image/png');
      });
      let blob = pngBlob;
      let filename = 'studiobox-html-export.png';
      if (format === 'pdf') {
        const PDFLib = await ensurePDFLib();
        const pdf = await PDFLib.PDFDocument.create();
        const image = await pdf.embedPng(await pngBlob.arrayBuffer());
        const pageWidth = image.width * 0.75;
        const pageHeight = image.height * 0.75;
        const page = pdf.addPage([pageWidth, pageHeight]);
        page.drawImage(image, { x: 0, y: 0, width: pageWidth, height: pageHeight });
        blob = new Blob([await pdf.save()], { type: 'application/pdf' });
        filename = 'studiobox-html-export.pdf';
        webToolAssets.delete('html-export-png');
        document.getElementById('htmlExportCopyPNG').hidden = true;
      } else {
        webToolAssets.set('html-export-png', pngBlob);
        document.getElementById('htmlExportCopyPNG').hidden = false;
      }
      showDownload('htmlExportOutput', filename, blob);
      setToolStatus('htmlExportStatus', `${format.toUpperCase()} export is ready to download.`);
    } catch (error) {
      console.error('StudioBox HTML export failed.', error);
      setToolStatus('htmlExportStatus', error.message || 'Could not export this HTML preview.', true);
    }
  }

  async function copyHTMLExportAsset(button) {
    const blob = webToolAssets.get('html-export-png');
    if (!blob) return setToolStatus('htmlExportStatus', 'Export a PNG first.', true);
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('Image clipboard access is unavailable in this browser.');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showCopied(button, 'htmlExportStatus', 'PNG copied to clipboard.');
    } catch (error) {
      setToolStatus('htmlExportStatus', error.message || 'Could not copy the PNG. Use the download link instead.', true);
    }
  }

  async function copyWebToolOutput(outputId, statusId, button) {
    const output = document.getElementById(outputId);
    const value = output?.value ?? output?.textContent ?? '';
    if (!value.trim()) return setToolStatus(statusId, 'Nothing to copy yet.', true);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable in this browser.');
      await navigator.clipboard.writeText(value);
      showCopied(button, statusId);
    } catch (error) {
      setToolStatus(statusId, error.message || 'Could not copy the output.', true);
    }
  }

  function downloadWebToolOutput(outputId, filename, mimeType, statusId) {
    const output = document.getElementById(outputId);
    const value = output?.value ?? output?.textContent ?? '';
    if (!value.trim()) return setToolStatus(statusId, 'Create some output before downloading.', true);
    const url = URL.createObjectURL(new Blob([value], { type: `${mimeType};charset=utf-8` }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setToolStatus(statusId, 'Download started.');
  }

  function setupWebTools() {
    const markupInput = document.getElementById('markupInput');
    markupInput.addEventListener('input', convertMarkup);
    document.getElementById('markupDirection').addEventListener('change', convertMarkup);
    document.getElementById('tableSourceFile').addEventListener('change', loadTableFile);
    document.getElementById('htmlExportInput').addEventListener('input', () => {
      const output = document.getElementById('htmlExportOutput');
      if (!output.hidden) deleteGeneratedFile('htmlExportOutput');
      webToolAssets.delete('html-export-png');
      document.getElementById('htmlExportCopyPNG').hidden = true;
      window.clearTimeout(setupWebTools.previewTimer);
      setupWebTools.previewTimer = window.setTimeout(() => {
        if (document.getElementById('htmlExportInput').value.trim()) previewHTMLExport();
      }, 350);
    });
    document.getElementById('tableStyle').addEventListener('change', () => {
      if (document.getElementById('tableHTML').value) generateHTMLTable();
    });
    document.getElementById('tableFirstRowHeader').addEventListener('change', () => {
      if (document.getElementById('tableSourceInput').value) generateHTMLTable();
    });
  }

  window.setupWebTools = setupWebTools;
  window.convertMarkup = convertMarkup;
  window.loadMarkupSample = loadMarkupSample;
  window.downloadMarkupOutput = downloadMarkupOutput;
  window.generateHTMLTable = generateHTMLTable;
  window.loadTableSample = loadTableSample;
  window.loadTableFile = loadTableFile;
  window.formatHTML = formatHTML;
  window.loadHTMLFormatSample = loadHTMLFormatSample;
  window.previewHTMLExport = previewHTMLExport;
  window.loadHTMLExportSample = loadHTMLExportSample;
  window.exportHTMLSnapshot = exportHTMLSnapshot;
  window.copyHTMLExportAsset = copyHTMLExportAsset;
  window.copyWebToolOutput = copyWebToolOutput;
  window.downloadWebToolOutput = downloadWebToolOutput;
})();
