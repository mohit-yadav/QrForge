const state = {
  type: 'url',
  customLogoDataUri: '',
  lastSvg: '',
  bioShortUrl: '',
  baseUrl: window.location.origin,
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function debounce(fn, ms = 180) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

function buildPayloadText() {
  switch (state.type) {
    case 'url': {
      const raw = $('#url-target').value.trim();
      if (!raw) return '';
      const src = $('#utm-source').value.trim();
      const med = $('#utm-medium').value.trim();
      const camp = $('#utm-campaign').value.trim();
      if (!src && !med && !camp) return raw;
      try {
        const u = new URL(raw);
        if (src) u.searchParams.set('utm_source', src);
        if (med) u.searchParams.set('utm_medium', med);
        if (camp) u.searchParams.set('utm_campaign', camp);
        return u.toString();
      } catch {
        return raw;
      }
    }
    case 'wifi': {
      const ssid = $('#wifi-ssid').value.trim();
      const enc = $('#wifi-enc').value;
      const pass = $('#wifi-pass').value;
      const hidden = $('#wifi-hidden').checked;
      return `WIFI:T:${enc};S:${ssid};P:${enc === 'nopass' ? '' : pass};H:${hidden};;`;
    }
    case 'vcard': {
      const fn = $('#vc-first').value.trim();
      const ln = $('#vc-last').value.trim();
      return [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `N:${ln};${fn};;;`,
        `FN:${fn} ${ln}`.trim(),
        $('#vc-org').value.trim() ? `ORG:${$('#vc-org').value.trim()}` : '',
        $('#vc-title').value.trim() ? `TITLE:${$('#vc-title').value.trim()}` : '',
        $('#vc-phone').value.trim() ? `TEL:${$('#vc-phone').value.trim()}` : '',
        $('#vc-email').value.trim() ? `EMAIL:${$('#vc-email').value.trim()}` : '',
        $('#vc-url').value.trim() ? `URL:${$('#vc-url').value.trim()}` : '',
        'END:VCARD',
      ].filter(Boolean).join('\n');
    }
    case 'email': {
      const to = $('#em-to').value.trim();
      const sub = encodeURIComponent($('#em-sub').value.trim());
      const body = encodeURIComponent($('#em-body').value.trim());
      return `mailto:${to}?subject=${sub}&body=${body}`;
    }
    case 'sms': {
      return `SMSTO:${$('#sms-phone').value.trim()}:${$('#sms-msg').value.trim()}`;
    }
    case 'whatsapp': {
      const phone = $('#wa-phone').value.replace(/\D/g, '');
      const msg = encodeURIComponent($('#wa-msg').value.trim());
      return `https://wa.me/${phone}?text=${msg}`;
    }
    case 'event': {
      const fmtDate = (v) => (v ? v.replace(/[-:]/g, '') + '00' : '');
      return [
        'BEGIN:VEVENT',
        `SUMMARY:${$('#ev-title').value.trim()}`,
        $('#ev-start').value ? `DTSTART:${fmtDate($('#ev-start').value)}` : '',
        $('#ev-end').value ? `DTEND:${fmtDate($('#ev-end').value)}` : '',
        $('#ev-loc').value.trim() ? `LOCATION:${$('#ev-loc').value.trim()}` : '',
        'END:VEVENT',
      ].filter(Boolean).join('\n');
    }
    case 'upi': {
      const pa = $('#upi-pa').value.trim();
      const pn = $('#upi-pn').value.trim();
      const am = $('#upi-am').value.trim();
      const tn = $('#upi-tn').value.trim();
      const params = new URLSearchParams({ pa, pn, cu: 'INR' });
      if (am) params.set('am', am);
      if (tn) params.set('tn', tn);
      return pa ? `upi://pay?${params.toString()}` : '';
    }
    case 'geo': {
      const lat = $('#geo-lat').value.trim();
      const lng = $('#geo-lng').value.trim();
      return lat && lng ? `geo:${lat},${lng}` : '';
    }
    case 'bio':
      return state.bioShortUrl || `${state.baseUrl}/p/demo`;
    case 'text':
      return $('#txt-content').value;
    default:
      return '';
  }
}

function getDesignOptions() {
  return {
    dotStyle: $('#opt-dot').value,
    eyeStyle: $('#opt-eye').value,
    errorCorrectionLevel: $('#opt-ecl').value,
    fgColor: $('#opt-fg').value,
    bgColor: $('#opt-bg-trans').checked ? 'transparent' : $('#opt-bg').value,
    useGradient: $('#opt-grad').checked,
    fgColor2: $('#opt-fg2').value,
    eyeColor: $('#opt-eye-custom').checked ? $('#opt-eye-color').value : '',
    logoDataUri: state.customLogoDataUri || '',
    logoPosition: $('#opt-logo-pos').value || 'center',
    logoSizeRatio: Number($('#opt-logo-size').value) / 100,
    frameStyle: $('#opt-frame').value,
    frameText: $('#opt-frame-text').value,
    frameColor: $('#opt-frame-color').value,
    size: Number($('#export-size').value) || 1024,
  };
}

async function updatePreview() {
  const text = buildPayloadText();
  const stage = $('#qr-stage');
  if (!text.trim()) {
    stage.innerHTML = '<span class="muted">Enter content to generate QR</span>';
    return;
  }

  try {
    const res = await fetch('/api/qr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, format: 'json', ...getDesignOptions() }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to render QR');

    state.lastSvg = data.svg;
    stage.innerHTML = data.svg;

    const badge = $('#contrast-badge');
    const warn = $('#contrast-warning');
    if (data.contrast?.ratio) {
      badge.textContent = `Contrast ${data.contrast.ratio}:1 (${data.contrast.level})`;
      badge.className = `badge ${data.contrast.level === 'Poor' ? 'warn' : 'ok'}`;
    } else {
      badge.textContent = 'Contrast: Transparent';
      badge.className = 'badge warn';
    }

    if (data.contrast?.warning) {
      warn.textContent = data.contrast.warning;
      warn.classList.remove('hidden');
    } else {
      warn.classList.add('hidden');
    }
  } catch (err) {
    stage.innerHTML = `<span class="muted">${err.message}</span>`;
  }
}

const debouncedPreview = debounce(updatePreview, 160);

async function downloadFormat(format) {
  const text = buildPayloadText();
  if (!text.trim()) return;
  const res = await fetch('/api/qr', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      format,
      download: true,
      title: $('#dyn-title').value.trim() || 'QR Code',
      ...getDesignOptions(),
    }),
  });
  if (!res.ok) return alert('Export failed');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `qr-code.${format}`;
  a.click();
  URL.revokeObjectURL(url);
}

// Dynamic QR & Analytics
async function loadDynamicAndAnalytics() {
  const [dynRes, anaRes] = await Promise.all([
    fetch('/api/dynamic'),
    fetch('/api/analytics'),
  ]);
  const { codes } = await dynRes.json();
  const analytics = await anaRes.json();

  $('#stat-codes').textContent = analytics.totalCodes;
  $('#stat-scans').textContent = analytics.totalScans;
  $('#stat-device').textContent = analytics.byDevice[0]?.label || '—';
  $('#stat-os').textContent = analytics.byOs[0]?.label || '—';

  const tbody = $('#dynamic-table-body');
  tbody.innerHTML = codes.length
    ? codes.map((c) => `
      <tr>
        <td><strong>${escapeHtml(c.title)}</strong></td>
        <td><a href="/r/${encodeURIComponent(c.slug)}" target="_blank">/r/${escapeHtml(c.slug)}</a></td>
        <td><input class="inline-url" data-id="${c.id}" type="url" value="${escapeHtml(c.target_url)}" style="min-width:220px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px;" /></td>
        <td><strong>${c.scan_count}</strong></td>
        <td><span class="badge ${c.is_active ? 'ok' : 'warn'}">${c.is_active ? 'Active' : 'Paused'}</span></td>
        <td class="inline-row">
          <button class="btn sm primary" data-action="save-url" data-id="${c.id}">Save URL</button>
          <button class="btn sm ghost" data-action="toggle" data-id="${c.id}" data-active="${c.is_active}">${c.is_active ? 'Pause' : 'Resume'}</button>
          <button class="btn sm danger" data-action="delete" data-id="${c.id}">Delete</button>
        </td>
      </tr>
    `).join('')
    : '<tr><td colspan="6" class="muted">No dynamic QR codes yet. Enable "Dynamic" in the Studio tab to create one.</td></tr>';

  const scansBody = $('#scans-table-body');
  scansBody.innerHTML = analytics.recentScans.length
    ? analytics.recentScans.map((s) => `
      <tr>
        <td>${escapeHtml(s.scanned_at)}</td>
        <td>${escapeHtml(s.title)} (<code>/r/${escapeHtml(s.slug)}</code>)</td>
        <td>${escapeHtml(s.device_type)}</td>
        <td>${escapeHtml(s.os)}</td>
        <td>${escapeHtml(s.browser)}</td>
      </tr>
    `).join('')
    : '<tr><td colspan="5" class="muted">No scans recorded yet.</td></tr>';
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Presets (localStorage)
function loadPresets() {
  const list = JSON.parse(localStorage.getItem('qr_presets') || '[]');
  const el = $('#saved-presets-list');
  el.innerHTML = list.map((p, i) => `
    <button class="theme-chip" data-preset-idx="${i}">${escapeHtml(p.name)}</button>
  `).join('');
}

function applyTheme(opts) {
  if (opts.fgColor) $('#opt-fg').value = opts.fgColor;
  if (opts.fgColor2) $('#opt-fg2').value = opts.fgColor2;
  if (opts.bgColor && opts.bgColor !== 'transparent') {
    $('#opt-bg').value = opts.bgColor;
    $('#opt-bg-trans').checked = false;
  }
  if (opts.useGradient !== undefined) $('#opt-grad').checked = opts.useGradient;
  if (opts.dotStyle) $('#opt-dot').value = opts.dotStyle;
  if (opts.eyeStyle) $('#opt-eye').value = opts.eyeStyle;
  if (opts.frameStyle) $('#opt-frame').value = opts.frameStyle;
  if (opts.frameColor) $('#opt-frame-color').value = opts.frameColor;
  if (opts.frameText) $('#opt-frame-text').value = opts.frameText;
  debouncedPreview();
}

// Event wiring
async function init() {
  const cfg = await fetch('/api/config').then((r) => r.json());
  state.baseUrl = cfg.baseUrl || window.location.origin;
  $('#url-target').value = cfg.defaultUrl || 'https://example.com';

  // Phone mockup preview toggle
  $('#phone-toggle-btn').addEventListener('click', () => {
    const on = $('#qr-stage').classList.toggle('phone-mockup');
    $('#phone-toggle-btn').textContent = on ? 'QR Only' : 'Phone Mockup';
  });

  // Publish Link-in-Bio page
  $('#create-bio-btn').addEventListener('click', async () => {
    const links = $('#bio-links').value
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [label, ...rest] = line.split(',');
        return { label: label.trim(), url: rest.join(',').trim() };
      })
      .filter((l) => l.label && l.url);

    const res = await fetch('/api/bio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: $('#bio-title').value.trim() || 'My Links',
        subtitle: $('#bio-sub').value.trim(),
        accentColor: $('#bio-accent').value,
        links,
        options: getDesignOptions(),
      }),
    });
    const data = await res.json();
    const msg = $('#bio-created-msg');
    if (!res.ok) {
      msg.className = 'alert warn';
      msg.textContent = data.error || 'Failed to publish bio page';
      msg.classList.remove('hidden');
      return;
    }
    state.bioShortUrl = data.shortUrl;
    msg.className = 'alert success';
    msg.innerHTML = `Published! <a href="${data.pageUrl}" target="_blank">Preview Page</a> · Tracked QR: <a href="${data.shortUrl}" target="_blank">${data.shortUrl}</a>`;
    msg.classList.remove('hidden');
    updatePreview();
  });

  // Top nav
  $$('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('.nav-tab').forEach((b) => b.classList.remove('active'));
      $$('.view').forEach((v) => v.classList.remove('active'));
      btn.classList.add('active');
      $(`#view-${btn.dataset.view}`).classList.add('active');
      if (btn.dataset.view === 'dynamic') loadDynamicAndAnalytics();
    });
  });

  // QR Type pills
  $$('.type-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      $$('.type-pill').forEach((p) => p.classList.remove('active'));
      $$('.type-form').forEach((f) => f.classList.remove('active'));
      pill.classList.add('active');
      state.type = pill.dataset.type;
      $(`.type-form[data-form="${state.type}"]`).classList.add('active');
      debouncedPreview();
    });
  });

  // Design sub-tabs
  $$('.sub-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      $$('.sub-tab').forEach((t) => t.classList.remove('active'));
      $$('.design-pane').forEach((p) => p.classList.remove('active'));
      tab.classList.add('active');
      $(`.design-pane[data-dpane="${tab.dataset.dtab}"]`).classList.add('active');
    });
  });

  // Dynamic mode toggle
  $('#dynamic-mode').addEventListener('change', (e) => {
    const on = e.target.checked;
    $('#dynamic-fields').classList.toggle('hidden', !on);
    $('#dynamic-save-bar').classList.toggle('hidden', !on);
  });

  // Logo upload & clear
  $('#opt-logo-file').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.customLogoDataUri = reader.result;
      $('#clear-logo-btn').classList.remove('hidden');
      debouncedPreview();
    };
    reader.readAsDataURL(file);
  });

  $('#clear-logo-btn').addEventListener('click', () => {
    state.customLogoDataUri = '';
    $('#opt-logo-file').value = '';
    $('#clear-logo-btn').classList.add('hidden');
    debouncedPreview();
  });

  $('#opt-logo-size').addEventListener('input', (e) => {
    $('#logo-size-val').textContent = e.target.value;
    debouncedPreview();
  });

  // Live preview listeners
  $$('#view-studio input, #view-studio select, #view-studio textarea').forEach((el) => {
    el.addEventListener('input', debouncedPreview);
    el.addEventListener('change', debouncedPreview);
  });

  // Export buttons
  $$('[data-export]').forEach((btn) => {
    btn.addEventListener('click', () => downloadFormat(btn.dataset.export));
  });

  $('#copy-svg-btn').addEventListener('click', async () => {
    if (!state.lastSvg) return;
    await navigator.clipboard.writeText(state.lastSvg);
    $('#copy-svg-btn').textContent = 'Copied!';
    setTimeout(() => { $('#copy-svg-btn').textContent = 'Copy SVG'; }, 1500);
  });

  // Quick themes
  $$('.theme-chip[data-theme]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const themes = {
        ink: { fgColor: '#1c1917', bgColor: '#ffffff', useGradient: false, dotStyle: 'square', eyeStyle: 'square', frameStyle: 'none' },
        forest: { fgColor: '#0f4c45', fgColor2: '#0d9488', useGradient: true, dotStyle: 'rounded', eyeStyle: 'rounded', frameStyle: 'banner-bottom', frameColor: '#0f4c45', frameText: 'SCAN ME' },
        amber: { fgColor: '#1c1917', fgColor2: '#c2410c', useGradient: true, dotStyle: 'dots', eyeStyle: 'circle', frameStyle: 'polaroid', frameColor: '#c2410c', frameText: 'EXPLORE' },
      };
      applyTheme(themes[chip.dataset.theme]);
    });
  });

  // Presets
  $('#save-preset-btn').addEventListener('click', () => {
    const name = $('#preset-name').value.trim();
    if (!name) return;
    const list = JSON.parse(localStorage.getItem('qr_presets') || '[]');
    list.push({ name, options: getDesignOptions() });
    localStorage.setItem('qr_presets', JSON.stringify(list));
    $('#preset-name').value = '';
    loadPresets();
  });

  $('#saved-presets-list').addEventListener('click', (e) => {
    const idx = e.target.dataset.presetIdx;
    if (idx === undefined) return;
    const list = JSON.parse(localStorage.getItem('qr_presets') || '[]');
    if (list[idx]) applyTheme(list[idx].options);
  });

  // Create Dynamic QR
  $('#create-dynamic-btn').addEventListener('click', async () => {
    const targetUrl = buildPayloadText();
    const res = await fetch('/api/dynamic', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: $('#dyn-title').value.trim() || 'Dynamic QR',
        slug: $('#dyn-slug').value.trim(),
        targetUrl,
        options: getDesignOptions(),
      }),
    });
    const data = await res.json();
    const msg = $('#dynamic-created-msg');
    if (!res.ok) {
      msg.className = 'alert warn';
      msg.textContent = data.error || 'Could not create dynamic code';
      msg.classList.remove('hidden');
      return;
    }
    msg.className = 'alert success';
    msg.innerHTML = `Created! Short URL: <a href="${data.shortUrl}" target="_blank">${data.shortUrl}</a> (QR updated to short URL)`;
    msg.classList.remove('hidden');
    $('#url-target').value = data.shortUrl;
    updatePreview();
  });

  // Dynamic table actions
  $('#refresh-dynamic-btn').addEventListener('click', loadDynamicAndAnalytics);
  $('#dynamic-table-body').addEventListener('click', async (e) => {
    const { action, id, active } = e.target.dataset;
    if (!action || !id) return;

    if (action === 'save-url') {
      const input = $(`.inline-url[data-id="${id}"]`);
      await fetch(`/api/dynamic/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUrl: input.value.trim() }),
      });
    } else if (action === 'toggle') {
      await fetch(`/api/dynamic/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: active !== 'true' }),
      });
    } else if (action === 'delete') {
      await fetch(`/api/dynamic/${id}`, { method: 'DELETE' });
    }
    loadDynamicAndAnalytics();
  });

  // Batch generator
  $('#run-batch-btn').addEventListener('click', async () => {
    const lines = $('#batch-input').value.split('\n').map((l) => l.trim()).filter(Boolean);
    const grid = $('#batch-grid');
    grid.innerHTML = '';
    const opts = getDesignOptions();

    for (const line of lines) {
      const parts = line.split(',');
      const label = parts.length > 1 ? parts[0].trim() : line;
      const text = parts.length > 1 ? parts.slice(1).join(',').trim() : line;
      const res = await fetch('/api/qr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, format: 'json', ...opts }),
      });
      const data = await res.json();
      const card = document.createElement('div');
      card.className = 'batch-card';
      card.innerHTML = `
        ${data.svg || ''}
        <div class="title">${escapeHtml(label)}</div>
        <button class="btn sm primary">Download PNG</button>
      `;
      card.querySelector('button').addEventListener('click', async () => {
        const pngRes = await fetch('/api/qr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, format: 'png', download: true, ...opts }),
        });
        const blob = await pngRes.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${label.replace(/[^a-z0-9_-]/gi, '_')}.png`;
        a.click();
        URL.revokeObjectURL(url);
      });
      grid.appendChild(card);
    }
  });

  loadPresets();
  updatePreview();
}

init();
