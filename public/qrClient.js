(function (global) {
  function escapeXml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function hexToRgb(hex) {
    const clean = String(hex || '').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }

  function relativeLuminance({ r, g, b }) {
    const toLinear = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  }

  function checkContrast(fgHex, bgHex) {
    if (!bgHex || bgHex === 'transparent') {
      return { ratio: null, level: 'Unknown', warning: 'Transparent background depends on surface color.' };
    }
    const fg = hexToRgb(fgHex);
    const bg = hexToRgb(bgHex);
    if (!fg || !bg) {
      return { ratio: null, level: 'Unknown', warning: null };
    }
    const l1 = relativeLuminance(fg);
    const l2 = relativeLuminance(bg);
    const ratio = Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));

    if (ratio < 3) {
      return { ratio, level: 'Poor', warning: `Low contrast (${ratio}:1). Scanners may fail; aim for >= 4.5:1.` };
    }
    if (ratio < 4.5) {
      return { ratio, level: 'Fair', warning: `Moderate contrast (${ratio}:1). Darker foreground improves reliability.` };
    }
    return { ratio, level: 'Excellent', warning: null };
  }

  function isInFinderPattern(row, col, size) {
    const inTopLeft = row < 7 && col < 7;
    const inTopRight = row < 7 && col >= size - 7;
    const inBottomLeft = row >= size - 7 && col < 7;
    return inTopLeft || inTopRight || inBottomLeft;
  }

  function renderFinderEye(x, y, eyeStyle, color) {
    if (eyeStyle === 'circle') {
      const cx = x + 3.5;
      const cy = y + 3.5;
      return [
        `<circle cx="${cx}" cy="${cy}" r="3" fill="none" stroke="${color}" stroke-width="1"/>`,
        `<circle cx="${cx}" cy="${cy}" r="1.5" fill="${color}"/>`,
      ].join('');
    }
    if (eyeStyle === 'rounded') {
      return [
        `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="1.6" ry="1.6" fill="none" stroke="${color}" stroke-width="1"/>`,
        `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="0.9" ry="0.9" fill="${color}"/>`,
      ].join('');
    }
    return [
      `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" fill="none" stroke="${color}" stroke-width="1"/>`,
      `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="${color}"/>`,
    ].join('');
  }

  function renderDot(x, y, dotStyle) {
    if (dotStyle === 'dots') {
      return `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.43"/>`;
    }
    if (dotStyle === 'rounded') {
      return `<rect x="${x + 0.06}" y="${y + 0.06}" width="0.88" height="0.88" rx="0.28" ry="0.28"/>`;
    }
    if (dotStyle === 'diamond') {
      const cx = x + 0.5;
      const cy = y + 0.5;
      return `<polygon points="${cx},${y + 0.04} ${x + 0.96},${cy} ${cx},${y + 0.96} ${x + 0.04},${cy}"/>`;
    }
    return `<rect x="${x}" y="${y}" width="1" height="1"/>`;
  }

  function renderQrSvg(text, options = {}) {
    if (!text || !String(text).trim()) {
      throw new Error('QR content cannot be empty.');
    }
    if (!global.QRCode || typeof global.QRCode.create !== 'function') {
      throw new Error('QR library failed to load. Please check your internet connection.');
    }

    const {
      errorCorrectionLevel = 'H',
      margin = 2,
      dotStyle = 'square',
      eyeStyle = 'square',
      fgColor = '#0f172a',
      fgColor2 = '#2563eb',
      useGradient = false,
      gradientAngle = 45,
      eyeColor = '',
      bgColor = '#ffffff',
      logoDataUri = '',
      logoPosition = 'center',
      logoSizeRatio = 0.22,
      frameStyle = 'none',
      frameText = 'SCAN ME',
      frameColor = '#0f172a',
    } = options;

    const qr = global.QRCode.create(String(text), {
      errorCorrectionLevel: ['L', 'M', 'Q', 'H'].includes(errorCorrectionLevel)
        ? errorCorrectionLevel
        : 'H',
    });

    const moduleCount = qr.modules.size;
    const qrSize = moduleCount + margin * 2;
    const safeFg = escapeXml(fgColor);
    const safeFg2 = escapeXml(fgColor2);
    const safeEye = escapeXml(eyeColor || fgColor);
    const safeBg = bgColor === 'transparent' ? 'none' : escapeXml(bgColor);

    const defs = [];
    let dotFill = safeFg;
    if (useGradient) {
      const rad = (Number(gradientAngle) || 45) * (Math.PI / 180);
      const x2 = (0.5 + 0.5 * Math.cos(rad)).toFixed(3);
      const y2 = (0.5 + 0.5 * Math.sin(rad)).toFixed(3);
      const x1 = (0.5 - 0.5 * Math.cos(rad)).toFixed(3);
      const y1 = (0.5 - 0.5 * Math.sin(rad)).toFixed(3);
      defs.push(
        `<linearGradient id="qrGrad" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">` +
          `<stop offset="0%" stop-color="${safeFg}"/>` +
          `<stop offset="100%" stop-color="${safeFg2}"/>` +
        `</linearGradient>`
      );
      dotFill = 'url(#qrGrad)';
    }

    const dots = [];
    for (let r = 0; r < moduleCount; r++) {
      for (let c = 0; c < moduleCount; c++) {
        if (!qr.modules.get(r, c)) continue;
        if (isInFinderPattern(r, c, moduleCount)) continue;
        dots.push(renderDot(c + margin, r + margin, dotStyle));
      }
    }

    const eyes = [
      renderFinderEye(margin, margin, eyeStyle, eyeColor ? safeEye : dotFill),
      renderFinderEye(margin + moduleCount - 7, margin, eyeStyle, eyeColor ? safeEye : dotFill),
      renderFinderEye(margin, margin + moduleCount - 7, eyeStyle, eyeColor ? safeEye : dotFill),
    ].join('');

    let logoLayer = '';
    if (logoDataUri) {
      const ratio = Math.min(0.28, Math.max(0.12, Number(logoSizeRatio) || 0.22));
      const logoBox = qrSize * ratio;
      const pad = qrSize * 0.02;
      const bgBox = logoBox + pad * 2;
      const edgeOffset = margin + qrSize * 0.04;
      const centerPos = (qrSize - bgBox) / 2;

      const positions = {
        center: [centerPos, centerPos],
        'top-center': [centerPos, edgeOffset],
        'bottom-center': [centerPos, qrSize - bgBox - edgeOffset],
        'left-center': [edgeOffset, centerPos],
        'right-center': [qrSize - bgBox - edgeOffset, centerPos],
        'bottom-right': [qrSize - bgBox - edgeOffset, qrSize - bgBox - edgeOffset],
      };
      const [bgX, bgY] = positions[logoPosition] || positions.center;
      const logoX = bgX + pad;
      const logoY = bgY + pad;
      const radius = qrSize * 0.025;
      const safeLogoBg = safeBg === 'none' ? '#ffffff' : safeBg;

      logoLayer = [
        `<rect x="${bgX}" y="${bgY}" width="${bgBox}" height="${bgBox}" rx="${radius}" ry="${radius}" fill="${safeLogoBg}"/>`,
        `<image x="${logoX}" y="${logoY}" width="${logoBox}" height="${logoBox}" href="${escapeXml(logoDataUri)}" preserveAspectRatio="xMidYMid meet"/>`,
      ].join('');
    }

    const innerQr = [
      safeBg !== 'none' ? `<rect width="${qrSize}" height="${qrSize}" fill="${safeBg}"/>` : '',
      `<g fill="${dotFill}">${dots.join('')}</g>`,
      eyes,
      logoLayer,
    ].join('');

    const safeFrameColor = escapeXml(frameColor || '#0f172a');
    const safeFrameText = escapeXml(String(frameText || 'SCAN ME').slice(0, 32));

    if (frameStyle === 'banner-bottom') {
      const pad = qrSize * 0.06;
      const bannerH = qrSize * 0.16;
      const totalW = qrSize + pad * 2;
      const totalH = qrSize + pad * 2 + bannerH;
      const fontSize = qrSize * 0.085;
      return [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="1024" height="${Math.round(1024 * (totalH / totalW))}">`,
        defs.length ? `<defs>${defs.join('')}</defs>` : '',
        `<rect width="${totalW}" height="${totalH}" rx="${qrSize * 0.05}" fill="${safeFrameColor}"/>`,
        `<svg x="${pad}" y="${pad}" width="${qrSize}" height="${qrSize}" viewBox="0 0 ${qrSize} ${qrSize}">${innerQr}</svg>`,
        `<text x="${totalW / 2}" y="${qrSize + pad + bannerH * 0.66}" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-weight="700" font-size="${fontSize}" fill="#ffffff" letter-spacing="1.2">${safeFrameText}</text>`,
        `</svg>`,
      ].join('');
    }

    if (frameStyle === 'badge') {
      const pad = qrSize * 0.08;
      const bannerH = qrSize * 0.15;
      const totalW = qrSize + pad * 2;
      const totalH = qrSize + pad * 2 + bannerH;
      const fontSize = qrSize * 0.075;
      return [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="1024" height="${Math.round(1024 * (totalH / totalW))}">`,
        defs.length ? `<defs>${defs.join('')}</defs>` : '',
        `<rect x="1" y="1" width="${totalW - 2}" height="${totalH - 2}" rx="${qrSize * 0.06}" fill="#ffffff" stroke="${safeFrameColor}" stroke-width="${qrSize * 0.025}"/>`,
        `<svg x="${pad}" y="${pad * 0.8}" width="${qrSize}" height="${qrSize}" viewBox="0 0 ${qrSize} ${qrSize}">${innerQr}</svg>`,
        `<rect x="${pad}" y="${qrSize + pad * 1.1}" width="${qrSize}" height="${bannerH * 0.85}" rx="${qrSize * 0.03}" fill="${safeFrameColor}"/>`,
        `<text x="${totalW / 2}" y="${qrSize + pad * 1.1 + bannerH * 0.56}" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-weight="700" font-size="${fontSize}" fill="#ffffff">${safeFrameText}</text>`,
        `</svg>`,
      ].join('');
    }

    if (frameStyle === 'banner-top') {
      const pad = qrSize * 0.06;
      const bannerH = qrSize * 0.16;
      const totalW = qrSize + pad * 2;
      const totalH = qrSize + pad * 2 + bannerH;
      const fontSize = qrSize * 0.085;
      return [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="1024" height="${Math.round(1024 * (totalH / totalW))}">`,
        defs.length ? `<defs>${defs.join('')}</defs>` : '',
        `<rect width="${totalW}" height="${totalH}" rx="${qrSize * 0.05}" fill="${safeFrameColor}"/>`,
        `<text x="${totalW / 2}" y="${pad + bannerH * 0.62}" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-weight="700" font-size="${fontSize}" fill="#ffffff" letter-spacing="1.2">${safeFrameText}</text>`,
        `<svg x="${pad}" y="${pad + bannerH}" width="${qrSize}" height="${qrSize}" viewBox="0 0 ${qrSize} ${qrSize}">${innerQr}</svg>`,
        `</svg>`,
      ].join('');
    }

    if (frameStyle === 'bubble-bottom') {
      const pad = qrSize * 0.06;
      const bannerH = qrSize * 0.16;
      const arrowH = qrSize * 0.06;
      const totalW = qrSize + pad * 2;
      const totalH = qrSize + pad * 2 + bannerH + arrowH;
      const fontSize = qrSize * 0.08;
      const cx = totalW / 2;
      const boxY = qrSize + pad * 1.4 + arrowH;
      return [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="1024" height="${Math.round(1024 * (totalH / totalW))}">`,
        defs.length ? `<defs>${defs.join('')}</defs>` : '',
        `<rect x="1" y="1" width="${totalW - 2}" height="${qrSize + pad * 1.3}" rx="${qrSize * 0.05}" fill="#ffffff" stroke="${safeFrameColor}" stroke-width="${qrSize * 0.02}"/>`,
        `<svg x="${pad}" y="${pad * 0.65}" width="${qrSize}" height="${qrSize}" viewBox="0 0 ${qrSize} ${qrSize}">${innerQr}</svg>`,
        `<polygon points="${cx - arrowH},${boxY + 1} ${cx + arrowH},${boxY + 1} ${cx},${boxY - arrowH}" fill="${safeFrameColor}"/>`,
        `<rect x="${pad}" y="${boxY}" width="${qrSize}" height="${bannerH * 0.85}" rx="${qrSize * 0.035}" fill="${safeFrameColor}"/>`,
        `<text x="${cx}" y="${boxY + bannerH * 0.56}" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-weight="700" font-size="${fontSize}" fill="#ffffff">${safeFrameText}</text>`,
        `</svg>`,
      ].join('');
    }

    if (frameStyle === 'polaroid') {
      const pad = qrSize * 0.07;
      const footerH = qrSize * 0.2;
      const totalW = qrSize + pad * 2;
      const totalH = qrSize + pad + footerH;
      const fontSize = qrSize * 0.08;
      return [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="1024" height="${Math.round(1024 * (totalH / totalW))}">`,
        defs.length ? `<defs>${defs.join('')}</defs>` : '',
        `<rect x="1" y="1" width="${totalW - 2}" height="${totalH - 2}" rx="${qrSize * 0.03}" fill="#ffffff" stroke="#e2e8f0" stroke-width="${qrSize * 0.015}"/>`,
        `<svg x="${pad}" y="${pad}" width="${qrSize}" height="${qrSize}" viewBox="0 0 ${qrSize} ${qrSize}">${innerQr}</svg>`,
        `<text x="${totalW / 2}" y="${qrSize + pad + footerH * 0.6}" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-weight="700" font-size="${fontSize}" fill="${safeFrameColor}">${safeFrameText}</text>`,
        `</svg>`,
      ].join('');
    }

    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${qrSize} ${qrSize}" width="1024" height="1024">`,
      defs.length ? `<defs>${defs.join('')}</defs>` : '',
      innerQr,
      `</svg>`,
    ].join('');
  }

  function svgToCanvas(svgString, size, fillWhiteBg) {
    return new Promise((resolve, reject) => {
      const targetSize = Math.min(4096, Math.max(256, Number(size) || 1024));
      const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();
      img.onload = () => {
        const aspect = img.naturalHeight && img.naturalWidth ? img.naturalHeight / img.naturalWidth : 1;
        const canvas = document.createElement('canvas');
        canvas.width = targetSize;
        canvas.height = Math.round(targetSize * aspect);
        const ctx = canvas.getContext('2d');
        if (fillWhiteBg) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Failed to rasterize SVG.'));
      };
      img.src = url;
    });
  }

  async function renderQrRasterBlob(text, options = {}, format = 'png') {
    const svg = renderQrSvg(text, options);
    const isJpg = format === 'jpg' || format === 'jpeg';
    const canvas = await svgToCanvas(svg, options.size || 1024, isJpg);
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Failed to encode image.'))),
        isJpg ? 'image/jpeg' : 'image/png',
        0.95
      );
    });
  }

  async function renderQrPdfBlob(text, options = {}) {
    if (!global.jspdf || !global.jspdf.jsPDF) {
      throw new Error('PDF library failed to load. Please check your internet connection.');
    }
    const svg = renderQrSvg(text, options);
    const canvas = await svgToCanvas(svg, 1500, true);
    const imgData = canvas.toDataURL('image/png');
    const aspect = canvas.height / canvas.width;

    const { jsPDF } = global.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const qrWidth = 340;
    const qrHeight = qrWidth * aspect;
    const x = (pageWidth - qrWidth) / 2;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor('#0f172a');
    doc.text(options.title || 'QR Code', pageWidth / 2, 70, { align: 'center' });

    doc.addImage(imgData, 'PNG', x, 100, qrWidth, qrHeight);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor('#475569');
    doc.text(String(text), pageWidth / 2, 100 + qrHeight + 28, {
      align: 'center',
      maxWidth: pageWidth - 100,
    });

    return doc.output('blob');
  }

  global.QrClient = {
    checkContrast,
    renderQrSvg,
    renderQrRasterBlob,
    renderQrPdfBlob,
  };
})(window);
