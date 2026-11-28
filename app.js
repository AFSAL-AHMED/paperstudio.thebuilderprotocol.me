/**
 * PaperFrame Studio — app.js
 * Modular ES6 single-file application entry point.
 *
 * Architecture:
 *   State      — single source of truth object
 *   Canvas     — rendering engine (draws everything onto HTMLCanvasElement)
 *   Controls   — wires all sidebar inputs to state mutations + re-render
 *   Upload     — handles drag-drop / file picker
 *   Export     — PDF and PNG download logic
 *   Modals     — instructions / legend dialogs
 */

'use strict';

/* ═══════════════════════════════════════════════════════════════
   CONSTANTS
═══════════════════════════════════════════════════════════════ */

/** A4 dimensions in millimetres */
const A4 = { w: 210, h: 297 };

/** Physical DPI target for export (300 DPI) */
const EXPORT_DPI = 300;

/** 1 inch = 25.4 mm → pixels per mm at 300 DPI */
const PX_PER_MM = EXPORT_DPI / 25.4; // ≈ 11.811 px/mm

/** Full A4 canvas resolution at 300 DPI */
const FULL_W = Math.round(A4.w * PX_PER_MM); // 2480
const FULL_H = Math.round(A4.h * PX_PER_MM); // 3508

/** Border segment count for fold lines */
const FOLD_SEGMENTS = 4;

/* ═══════════════════════════════════════════════════════════════
   STATE
═══════════════════════════════════════════════════════════════ */

const state = {
  orientation: 'portrait',   // 'portrait' | 'landscape'
  borderMM: 40,              // border width in mm: 32 | 40 | 48
  frameColor: '#FFFFFF',     // CSS colour string

  // Photo state
  photo: null,               // HTMLImageElement or null
  zoom: 1.0,                 // 1.0 → 2.5
  panX: 0,                   // –100 → +100 (relative offset units)
  panY: 0,
  innerMat: true,            // subtle inner mat shadow

  // Guide line toggles
  showFoldLines: true,
  showCutLines: true,
  showCornerTabs: true,
  showLabels: true,

  // Drag state for canvas pan
  _dragging: false,
  _dragStartX: 0,
  _dragStartY: 0,
  _dragStartPanX: 0,
  _dragStartPanY: 0,
};

/** Returns the effective canvas dimensions in px at 300 DPI */
function getCanvasDims() {
  if (state.orientation === 'portrait') {
    return { W: FULL_W, H: FULL_H, wMM: A4.w, hMM: A4.h };
  }
  return { W: FULL_H, H: FULL_W, wMM: A4.h, hMM: A4.w };
}

/* ═══════════════════════════════════════════════════════════════
   CANVAS RENDERING ENGINE
═══════════════════════════════════════════════════════════════ */

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('main-canvas'));
const ctx    = canvas.getContext('2d');

/**
 * Scale the canvas display size to fit the workspace,
 * while keeping the internal resolution at 300 DPI.
 */
function scaleCanvas() {
  const { W, H } = getCanvasDims();
  canvas.width  = W;
  canvas.height = H;

  const wrapper = document.getElementById('canvas-wrapper');
  const availW  = wrapper.clientWidth  - 48;
  const availH  = wrapper.clientHeight - 48;
  const scale   = Math.min(availW / W, availH / H, 1);

  canvas.style.width  = Math.round(W * scale) + 'px';
  canvas.style.height = Math.round(H * scale) + 'px';
}

/** Convert mm to pixels at 300 DPI */
const mm = (v) => v * PX_PER_MM;

/**
 * Master render — called any time state changes.
 */
function render() {
  const { W, H, wMM, hMM } = getCanvasDims();
  const borderPx = mm(state.borderMM);

  // ── 1. Frame background ──────────────────────────────────────
  ctx.fillStyle = state.frameColor;
  ctx.fillRect(0, 0, W, H);

  // Subtle paper texture noise (lightweight)
  drawPaperTexture(W, H);

  // ── 2. Photo area (inner poster) ────────────────────────────
  const innerX = borderPx;
  const innerY = borderPx;
  const innerW = W - borderPx * 2;
  const innerH = H - borderPx * 2;

  // Inner mat (optional soft shadow band)
  if (state.innerMat) {
    const matSize = mm(4);
    const matGrad = ctx.createLinearGradient(innerX, innerY, innerX + matSize, innerY + matSize);
    matGrad.addColorStop(0, 'rgba(0,0,0,0.12)');
    matGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.beginPath();
    ctx.rect(innerX, innerY, innerW, innerH);
    ctx.clip();
    // top shadow
    const tg = ctx.createLinearGradient(0, innerY, 0, innerY + matSize);
    tg.addColorStop(0, 'rgba(0,0,0,0.13)');
    tg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = tg;
    ctx.fillRect(innerX, innerY, innerW, matSize);
    // left shadow
    const lg = ctx.createLinearGradient(innerX, 0, innerX + matSize, 0);
    lg.addColorStop(0, 'rgba(0,0,0,0.10)');
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(innerX, innerY, matSize, innerH);
    // right shadow
    const rg = ctx.createLinearGradient(innerX + innerW, 0, innerX + innerW - matSize, 0);
    rg.addColorStop(0, 'rgba(0,0,0,0.10)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(innerX + innerW - matSize, innerY, matSize, innerH);
    // bottom shadow
    const bg2 = ctx.createLinearGradient(0, innerY + innerH, 0, innerY + innerH - matSize);
    bg2.addColorStop(0, 'rgba(0,0,0,0.10)');
    bg2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg2;
    ctx.fillRect(innerX, innerY + innerH - matSize, innerW, matSize);
    ctx.restore();
  }

  // ── 3. Draw photo ───────────────────────────────────────────
  if (state.photo) {
    drawPhoto(innerX, innerY, innerW, innerH);
  } else {
    drawPlaceholder(innerX, innerY, innerW, innerH);
  }

  // ── 4. Guide lines overlay ──────────────────────────────────
  drawGuideLines(W, H, borderPx, innerX, innerY, innerW, innerH, wMM, hMM);

  // ── 5. Outer sheet border ───────────────────────────────────
  ctx.strokeStyle = '#AAAAAA';
  ctx.lineWidth   = mm(0.3);
  ctx.strokeRect(0.5, 0.5, W - 1, H - 1);

  updateInfo(wMM, hMM);
}

/* ── Paper texture ── */
function drawPaperTexture(W, H) {
  // Very lightweight: draw faint random dots
  const imgData = ctx.getImageData(0, 0, Math.min(W, 800), Math.min(H, 1000));
  // skip for perf — just add a subtle overlay rectangle
  ctx.save();
  ctx.globalAlpha = 0.025;
  ctx.fillStyle = '#5C3D1E';
  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * W;
    const y = Math.random() * H;
    ctx.fillRect(x, y, 1, 1);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/* ── Draw uploaded photo with zoom + pan ── */
function drawPhoto(ix, iy, iw, ih) {
  const img   = state.photo;
  const zoom  = state.zoom;

  // Scale to cover the inner area, then apply zoom
  const imgAR   = img.naturalWidth / img.naturalHeight;
  const areaAR  = iw / ih;

  let baseW, baseH;
  if (imgAR > areaAR) {
    baseH = ih;
    baseW = ih * imgAR;
  } else {
    baseW = iw;
    baseH = iw / imgAR;
  }

  const dw = baseW * zoom;
  const dh = baseH * zoom;

  // Pan: panX/panY are –100..+100, map to actual pixel offsets
  const maxPanX = (dw - iw) / 2;
  const maxPanY = (dh - ih) / 2;
  const offsetX = (state.panX / 100) * maxPanX;
  const offsetY = (state.panY / 100) * maxPanY;

  const dx = ix + (iw - dw) / 2 - offsetX;
  const dy = iy + (ih - dh) / 2 - offsetY;

  ctx.save();
  ctx.beginPath();
  ctx.rect(ix, iy, iw, ih);
  ctx.clip();
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

/* ── Placeholder when no photo ── */
function drawPlaceholder(ix, iy, iw, ih) {
  ctx.save();
  ctx.fillStyle = '#F0EDE8';
  ctx.fillRect(ix, iy, iw, ih);

  // dashed border
  ctx.strokeStyle = '#C8C0B4';
  ctx.lineWidth   = mm(0.4);
  ctx.setLineDash([mm(4), mm(3)]);
  ctx.strokeRect(ix + mm(3), iy + mm(3), iw - mm(6), ih - mm(6));
  ctx.setLineDash([]);

  // icon text
  ctx.fillStyle = '#B0A898';
  ctx.font = `${mm(16)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🖼️', ix + iw / 2, iy + ih / 2 - mm(8));

  ctx.font = `600 ${mm(5)}px sans-serif`;
  ctx.fillStyle = '#9A9088';
  ctx.fillText('Upload your photo', ix + iw / 2, iy + ih / 2 + mm(8));

  ctx.font = `${mm(3.5)}px sans-serif`;
  ctx.fillStyle = '#B0A898';
  ctx.fillText('JPG · PNG · WebP', ix + iw / 2, iy + ih / 2 + mm(16));

  ctx.restore();
}

/* ── Guide Lines ── */
function drawGuideLines(W, H, borderPx, ix, iy, iw, ih, wMM, hMM) {
  if (!state.showFoldLines && !state.showCutLines && !state.showCornerTabs && !state.showLabels) return;

  const seg       = borderPx / FOLD_SEGMENTS; // 1cm per segment (at standard 4cm)
  const segMM     = state.borderMM / FOLD_SEGMENTS;

  // ── FOLD LINES (dashed blue) ──
  if (state.showFoldLines) {
    ctx.save();
    ctx.strokeStyle = '#3A86C8';
    ctx.lineWidth   = mm(0.35);
    ctx.setLineDash([mm(3), mm(2)]);
    // Draw fold lines spanning full width/height on each side
    drawSideFoldLines(W, H, seg, borderPx);
    ctx.restore();
  }

  // ── CUT LINES (solid red) ──
  if (state.showCutLines) {
    ctx.save();
    ctx.strokeStyle = '#C0392B';
    ctx.lineWidth   = mm(0.4);
    ctx.setLineDash([]);

    // Inner window (the actual photo opening)
    ctx.strokeRect(ix, iy, iw, ih);

    // Corner miter diagonal cuts
    drawCornerMiters(W, H, borderPx);

    ctx.restore();
  }

  // ── CORNER TABS (dashed orange) ──
  if (state.showCornerTabs) {
    ctx.save();
    ctx.strokeStyle = '#E8734A';
    ctx.lineWidth   = mm(0.4);
    ctx.setLineDash([mm(2.5), mm(1.5)]);
    drawCornerTabs(W, H, borderPx, seg);
    ctx.restore();
  }

  // ── DIMENSION LABELS ──
  if (state.showLabels) {
    drawLabels(W, H, borderPx, seg, segMM, wMM, hMM);
  }
}

function drawSideFoldLines(W, H, seg, bPx) {
  // Uses caller's save/restore and dash state
  // Draw fold lines across the full border region on all 4 sides
  for (let i = 1; i < FOLD_SEGMENTS; i++) {
    const d = seg * i;

    // Top border — horizontal lines at distance d from top edge
    linePath(0, d, W, d);

    // Bottom border — horizontal lines at distance d from bottom edge
    linePath(0, H - d, W, H - d);

    // Left border — vertical lines at distance d from left edge
    linePath(d, 0, d, H);

    // Right border — vertical lines at distance d from right edge
    linePath(W - d, 0, W - d, H);
  }
}

function linePath(x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawDashedLine(x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/**
 * Draw 45° miter diagonal cut lines at each corner.
 * Each corner has a diagonal from the outer corner area inward.
 */
function drawCornerMiters(W, H, bPx) {
  // Top-left miter
  linePath(0, bPx, bPx, 0);

  // Top-right miter
  linePath(W - bPx, 0, W, bPx);

  // Bottom-left miter
  linePath(0, H - bPx, bPx, H);

  // Bottom-right miter
  linePath(W - bPx, H, W, H - bPx);
}

/**
 * Draw corner tab fold fold lines (the triangular interlocking tabs).
 */
function drawCornerTabs(W, H, bPx, seg) {
  // The last segment in each corner becomes a fold-over tab.
  // We draw the fold-over diagonal inside each corner zone.
  const t = seg; // tab size = 1 segment width

  // Top-left
  linePath(bPx - t, 0, 0, bPx - t);

  // Top-right
  linePath(W - bPx + t, 0, W, bPx - t);

  // Bottom-left
  linePath(0, H - bPx + t, bPx - t, H);

  // Bottom-right
  linePath(W - bPx + t, H, W, H - bPx + t);
}

/** Draw dimension labels */
function drawLabels(W, H, bPx, seg, segMM, wMM, hMM) {
  ctx.save();
  ctx.fillStyle = '#3A86C8';
  ctx.font      = `600 ${mm(2.8)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lbl = `${segMM}cm`;

  // Top border segments (label each fold segment)
  for (let i = 0; i < FOLD_SEGMENTS; i++) {
    const midX = seg * i + seg / 2;
    const midY = bPx / 2;
    // Only label the left side vertically for clarity
    if (midX < bPx) {
      ctx.save();
      ctx.translate(midX, midY);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(lbl, 0, 0);
      ctx.restore();
    }
  }

  // Label left border segments
  for (let i = 0; i < FOLD_SEGMENTS; i++) {
    const midX = bPx / 2;
    const midY = bPx + (H - bPx * 2) / 2 + (i - 1.5) * mm(0); // equally spaced
    // Label the border width on the left
  }

  // Border width label — left side center
  ctx.fillStyle = '#3A86C8';
  ctx.font      = `700 ${mm(3)}px sans-serif`;
  ctx.save();
  ctx.translate(bPx / 2, H / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(`${state.borderMM / 10}cm border (${FOLD_SEGMENTS}×${segMM}cm)`, 0, 0);
  ctx.restore();

  // Sheet size label — bottom center
  ctx.fillStyle = '#8899AA';
  ctx.font      = `${mm(2.6)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(`A4 · ${wMM}×${hMM}mm · 300 DPI · PaperFrame Studio`, W / 2, H - mm(1.8));

  ctx.restore();
}

/* ══════════════════════════════════════════════════════════════
   UPDATE INFO BAR
══════════════════════════════════════════════════════════════ */
function updateInfo(wMM, hMM) {
  const info = document.getElementById('canvas-info');
  const ori  = state.orientation === 'portrait' ? 'Portrait' : 'Landscape';
  const bCm  = (state.borderMM / 10).toFixed(1) + 'cm';
  info.textContent = `${ori} · ${wMM}×${hMM}mm · ${bCm} border · 300 DPI`;
}

/* ══════════════════════════════════════════════════════════════
   EXPORT
══════════════════════════════════════════════════════════════ */

/** Download as high-res PNG */
function exportPNG() {
  render(); // ensure fresh
  const link = document.createElement('a');
  link.download = 'paperframe-studio-300dpi.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
}

/** Download as true-scale A4 PDF using jsPDF */
function exportPDF() {
  if (typeof window.jspdf === 'undefined' && typeof jspdf === 'undefined') {
    alert('jsPDF library is not loaded. Please check your internet connection.');
    return;
  }

  render(); // ensure fresh

  const { jsPDF } = window.jspdf ?? jspdf;
  const isPortrait = state.orientation === 'portrait';
  const doc = new jsPDF({
    orientation: isPortrait ? 'portrait' : 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  // Export canvas to data URL
  const imgData = canvas.toDataURL('image/jpeg', 0.97);

  // Place image at exact A4 dimensions
  const pageW = isPortrait ? 210 : 297;
  const pageH = isPortrait ? 297 : 210;

  doc.addImage(imgData, 'JPEG', 0, 0, pageW, pageH);

  // Add metadata
  doc.setProperties({
    title: 'PaperFrame Studio — A4 3D Paper Frame Template',
    subject: 'DIY paper photo frame — print at 100% actual size',
    creator: 'PaperFrame Studio (paperstudio.thebuilderprotocol.me)',
    keywords: 'paper frame, A4, DIY, 3D box frame, photo frame',
  });

  doc.save('paperframe-studio-a4.pdf');
}

/* ══════════════════════════════════════════════════════════════
   PHOTO UPLOAD
══════════════════════════════════════════════════════════════ */

function loadPhotoFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    alert('Please upload a JPG, PNG, or WebP image.');
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      state.photo = img;
      state.zoom  = 1.0;
      state.panX  = 0;
      state.panY  = 0;

      // reset sliders
      document.getElementById('slider-zoom').value = 100;
      document.getElementById('slider-x').value    = 0;
      document.getElementById('slider-y').value    = 0;
      document.getElementById('zoom-val').textContent = '100';
      document.getElementById('panx-val').textContent = '0';
      document.getElementById('pany-val').textContent = '0';

      // show controls
      document.getElementById('section-photo-controls').style.display = 'flex';
      document.getElementById('btn-clear-photo').style.display = 'block';
      document.getElementById('canvas-hint').classList.add('hidden');

      render();
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function clearPhoto() {
  state.photo = null;
  document.getElementById('section-photo-controls').style.display = 'none';
  document.getElementById('btn-clear-photo').style.display = 'none';
  document.getElementById('canvas-hint').classList.remove('hidden');
  document.getElementById('file-input').value = '';
  render();
}

/* ══════════════════════════════════════════════════════════════
   CANVAS DRAG-TO-PAN
══════════════════════════════════════════════════════════════ */

function getCanvasPointerPos(e) {
  const rect    = canvas.getBoundingClientRect();
  const scaleX  = canvas.width  / rect.width;
  const scaleY  = canvas.height / rect.height;
  return {
    x: (e.clientX - rect.left) * scaleX,
    y: (e.clientY - rect.top)  * scaleY,
  };
}

function onPointerDown(e) {
  if (!state.photo) return;
  state._dragging      = true;
  state._dragStartX    = e.clientX;
  state._dragStartY    = e.clientY;
  state._dragStartPanX = state.panX;
  state._dragStartPanY = state.panY;
  canvas.setPointerCapture(e.pointerId);
}

function onPointerMove(e) {
  if (!state._dragging) return;
  const { W, H } = getCanvasDims();
  const borderPx  = mm(state.borderMM);
  const innerW    = W - borderPx * 2;
  const innerH    = H - borderPx * 2;

  const rect    = canvas.getBoundingClientRect();
  const scaleX  = W / rect.width;
  const scaleY  = H / rect.height;

  const dx = (e.clientX - state._dragStartX) * scaleX;
  const dy = (e.clientY - state._dragStartY) * scaleY;

  // Convert pixel delta to our –100..+100 pan units
  const img    = state.photo;
  const imgAR  = img.naturalWidth / img.naturalHeight;
  const areaAR = innerW / innerH;
  let baseW, baseH;
  if (imgAR > areaAR) { baseH = innerH; baseW = innerH * imgAR; }
  else                 { baseW = innerW; baseH = innerW / imgAR; }
  const dw = baseW * state.zoom;
  const dh = baseH * state.zoom;
  const maxPanX = (dw - innerW) / 2;
  const maxPanY = (dh - innerH) / 2;

  if (maxPanX > 0) {
    state.panX = clamp(state._dragStartPanX - (dx / maxPanX) * 100, -100, 100);
  }
  if (maxPanY > 0) {
    state.panY = clamp(state._dragStartPanY - (dy / maxPanY) * 100, -100, 100);
  }

  // Update sliders to reflect drag
  document.getElementById('slider-x').value = Math.round(state.panX);
  document.getElementById('panx-val').textContent = Math.round(state.panX);
  document.getElementById('slider-y').value = Math.round(state.panY);
  document.getElementById('pany-val').textContent = Math.round(state.panY);

  render();
}

function onPointerUp() {
  state._dragging = false;
}

/* ══════════════════════════════════════════════════════════════
   CONTROLS WIRING
══════════════════════════════════════════════════════════════ */

function initControls() {
  // ── Orientation ──
  document.getElementById('btn-portrait').addEventListener('click', () => {
    state.orientation = 'portrait';
    setActiveBtn(['btn-portrait', 'btn-landscape'], 'btn-portrait');
    scaleCanvas(); render();
  });

  document.getElementById('btn-landscape').addEventListener('click', () => {
    state.orientation = 'landscape';
    setActiveBtn(['btn-portrait', 'btn-landscape'], 'btn-landscape');
    scaleCanvas(); render();
  });

  // ── Border width ──
  ['btn-slim', 'btn-standard', 'btn-deep'].forEach(id => {
    document.getElementById(id).addEventListener('click', (e) => {
      state.borderMM = parseInt(e.currentTarget.dataset.border, 10);
      setActiveBtn(['btn-slim', 'btn-standard', 'btn-deep'], id);
      render();
    });
  });

  // ── Frame Color Swatches ──
  ['swatch-white', 'swatch-black', 'swatch-kraft', 'swatch-cream'].forEach(id => {
    const el = document.getElementById(id);
    el.addEventListener('click', () => {
      state.frameColor = el.dataset.color;
      setActiveSwatch(id);
      render();
    });
  });

  document.getElementById('custom-color-pick').addEventListener('input', (e) => {
    state.frameColor = e.target.value;
    setActiveSwatch(null); // deactivate preset swatches
    render();
  });

  // ── File Upload ──
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');

  dropZone.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') fileInput.click(); });

  dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('drag-over'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file) loadPhotoFile(file);
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files[0]) loadPhotoFile(e.target.files[0]);
  });

  document.getElementById('btn-clear-photo').addEventListener('click', clearPhoto);

  // ── Photo sliders ──
  document.getElementById('slider-zoom').addEventListener('input', (e) => {
    state.zoom = e.target.value / 100;
    document.getElementById('zoom-val').textContent = e.target.value;
    render();
  });

  document.getElementById('slider-x').addEventListener('input', (e) => {
    state.panX = parseInt(e.target.value, 10);
    document.getElementById('panx-val').textContent = e.target.value;
    render();
  });

  document.getElementById('slider-y').addEventListener('input', (e) => {
    state.panY = parseInt(e.target.value, 10);
    document.getElementById('pany-val').textContent = e.target.value;
    render();
  });

  // ── Mat toggle ──
  document.getElementById('chk-mat').addEventListener('change', (e) => {
    state.innerMat = e.target.checked;
    render();
  });

  // ── Guide line toggles ──
  document.getElementById('chk-fold-lines').addEventListener('change', (e) => {
    state.showFoldLines = e.target.checked;
    render();
  });

  document.getElementById('chk-cut-lines').addEventListener('change', (e) => {
    state.showCutLines = e.target.checked;
    render();
  });

  document.getElementById('chk-corner-tabs').addEventListener('change', (e) => {
    state.showCornerTabs = e.target.checked;
    render();
  });

  document.getElementById('chk-labels').addEventListener('change', (e) => {
    state.showLabels = e.target.checked;
    render();
  });

  // ── Export ──
  document.getElementById('btn-pdf').addEventListener('click', () => {
    const btn = document.getElementById('btn-pdf');
    btn.innerHTML = '<span class="spinner"></span> Generating PDF…';
    btn.disabled = true;
    setTimeout(() => {
      try { exportPDF(); }
      catch (err) { console.error('PDF export error:', err); alert('PDF export failed: ' + err.message); }
      btn.innerHTML = '<span>📄</span> Download PDF (A4 Print-Ready)';
      btn.disabled = false;
    }, 50);
  });

  document.getElementById('btn-png').addEventListener('click', () => {
    const btn = document.getElementById('btn-png');
    btn.innerHTML = '<span class="spinner"></span> Exporting PNG…';
    btn.disabled = true;
    setTimeout(() => {
      try { exportPNG(); }
      catch (err) { console.error('PNG export error:', err); alert('PNG export failed: ' + err.message); }
      btn.innerHTML = '<span>🖼️</span> Download PNG (300 DPI)';
      btn.disabled = false;
    }, 50);
  });

  // ── Canvas drag-to-pan ──
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup',   onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);

  // ── Responsive resize ──
  const resizeObserver = new ResizeObserver(() => { scaleCanvas(); render(); });
  resizeObserver.observe(document.getElementById('workspace'));
}

/* ══════════════════════════════════════════════════════════════
   MODALS
══════════════════════════════════════════════════════════════ */

function initModals() {
  const modals = {
    'btn-instructions': { modal: 'modal-instructions', close: 'close-instructions' },
    'btn-legend':       { modal: 'modal-legend',        close: 'close-legend'       },
  };

  Object.entries(modals).forEach(([btnId, { modal, close }]) => {
    document.getElementById(btnId).addEventListener('click', () => {
      document.getElementById(modal).removeAttribute('hidden');
      document.getElementById(close).focus();
    });

    document.getElementById(close).addEventListener('click', () => {
      document.getElementById(modal).setAttribute('hidden', '');
    });

    document.getElementById(modal).addEventListener('click', (e) => {
      if (e.target === document.getElementById(modal)) {
        document.getElementById(modal).setAttribute('hidden', '');
      }
    });
  });

  // ESC to close
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-overlay:not([hidden])').forEach(m => m.setAttribute('hidden', ''));
    }
  });
}

/* ══════════════════════════════════════════════════════════════
   HELPERS
══════════════════════════════════════════════════════════════ */

function clamp(val, min, max) { return Math.min(Math.max(val, min), max); }

function setActiveBtn(ids, activeId) {
  ids.forEach(id => {
    const el = document.getElementById(id);
    el.classList.toggle('active', id === activeId);
    el.setAttribute('aria-pressed', id === activeId ? 'true' : 'false');
  });
}

function setActiveSwatch(activeId) {
  ['swatch-white', 'swatch-black', 'swatch-kraft', 'swatch-cream'].forEach(id => {
    document.getElementById(id).classList.toggle('active', id === activeId);
  });
}

/* ══════════════════════════════════════════════════════════════
   BOOT
══════════════════════════════════════════════════════════════ */

function init() {
  scaleCanvas();
  initControls();
  initModals();
  render();

  // Set initial active states
  setActiveBtn(['btn-portrait', 'btn-landscape'], 'btn-portrait');
  setActiveBtn(['btn-slim', 'btn-standard', 'btn-deep'], 'btn-standard');
  setActiveSwatch('swatch-white');

  console.log(
    '%c🖼️ PaperFrame Studio%c loaded — canvas %dx%dpx (300 DPI)',
    'color:#3D7EAA;font-weight:700;font-size:14px',
    'color:#666;font-size:12px',
    canvas.width, canvas.height
  );
}

document.addEventListener('DOMContentLoaded', init);
