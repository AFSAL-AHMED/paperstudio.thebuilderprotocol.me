# PaperFrame Studio

> **A4 DIY 3D Paper Photo Frame Template Generator**  
> Free · Browser-based · Zero backend · 100% Private

Live at → [paperstudio.thebuilderprotocol.me](https://paperstudio.thebuilderprotocol.me)

---

## Features

| Feature | Detail |
|---|---|
| **A4 Canvas Engine** | 300 DPI precision (2480×3508px internal) |
| **Orientations** | Portrait (210×297mm) & Landscape (297×210mm) |
| **Border widths** | Slim 3.2cm · Standard 4.0cm · Deep 4.8cm |
| **Frame colors** | White · Matte Black · Kraft Brown · Pastel Cream · Custom |
| **Photo upload** | Drag-drop or file picker — JPG, PNG, WebP — 100% local |
| **Crop controls** | Zoom 100–250% · Pan X/Y · Canvas drag-to-pan |
| **Cut & fold lines** | Dashed fold lines (4×1cm segments) · Red miter cut lines · Corner tabs |
| **Toggleable guides** | Fold / Cut / Corner tabs / Labels all individually toggled |
| **PDF export** | True-scale A4 via jsPDF (`mm` units, no scaling artefacts) |
| **PNG export** | 300 DPI high-res PNG |
| **Assembly guide** | 8-step modal with pro tips |
| **Line legend** | Modal explaining every line type |
| **SEO ready** | Full meta tags + OG + Twitter Card |
| **Privacy** | Photos never uploaded — processed entirely in the browser |

---

## Project Structure

```
paperstudio.thebuilderprotocol.me/
├── index.html      ← Full SPA markup, modals, CDN script tags
├── style.css       ← All styles (design tokens → responsive)
├── app.js          ← Modular ES6: State, Canvas, Controls, Export, Modals
└── README.md       ← This file
```

## Deployment

This is a **static site** — no build step required.

### Netlify / Vercel / Cloudflare Pages
Just drop the folder or connect the repo. Set the publish root to `/`.

### GitHub Pages
Push to a repo and enable GitHub Pages pointing to the `main` branch root.

### Local preview
```bash
npx serve .
# or
python -m http.server 8080
```
Then open `http://localhost:8080`.

---

## Printing Instructions

1. Print on **180–250 GSM cardstock** at **100% / Actual Size** (no scaling).
2. Score dashed fold lines with a bone folder — do NOT cut them.
3. Cut along all solid red lines (miter corners + inner window).
4. Fold the 4 border strips upward to form the 3D box frame depth.
5. Interlock corner tabs and secure with PVA glue or double-sided tape.
6. Insert your photo from the back.

---

## License

MIT — build, remix, share freely.
