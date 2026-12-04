# FUSSGA Agrofoods — fair desk

Offline-first desk for registering buyers and product requests at trade fairs. First folder is **Food Africa 2026**, Hall 6, Stand E01, 7–10 December 2026, Egypt International Exhibition Center, Cairo.

The Arabic clients page for that fair is titled **عملاء معرض فود افريقيا**.

## Run locally

```bash
npm install
npm run dev
```

Open http://127.0.0.1:4317/ . The app is a mobile-first PWA: after one online visit the catalog, fonts, and English / Arabic / Turkish card reading stay on the device.

```bash
npm run build
npm run preview
```

## At the stand

1. Install it from the browser (Add to Home Screen) while you still have Wi-Fi.
2. Open the Food Africa folder. Switch language with **عربي / EN**.
3. **New client** — photograph the card (front, and the back if you want) or upload it. Fields fill from the scan and stay editable.
4. Add request lines from the fresh and frozen catalog: variety, packing, grade, sizes, quantity, price, incoterm, port, and shipping period.
5. From the client, create two briefs from the same visit:
   - **Mr. Levent Köklü**, together with Amir Rashed — English and Turkish
   - **Ms. Rana El Khatib** — Arabic and English
6. Download the PDF or print it. Saved briefs stay in the fair folder and can be downloaded again.
7. **Export Excel** for every client in the fair. **Settings → Backup** writes a JSON file of the whole desk, including card images. Restore replaces what is on this device.

Data lives in IndexedDB on the phone or tablet. It is not sent to a server.

## Catalog

The starter list (oranges, mandarins, lemons, pomegranate, mango, grapes, strawberries, potatoes, onions, and the IQF lines) is editable. Import a later list as CSV or Excel, pasted or uploaded. Columns:

`category, product_en, product_ar, product_tr, variety_en, variety_ar, variety_tr, packing_en, packing_ar, packing_tr, grades, grades_ar, grades_tr, sizes, sizes_ar, sizes_tr`

Separate several varieties, packings, grades, or sizes with `|`. Merge adds to the current catalog. Replace swaps the whole list.

## Team photos

Briefs print circular portraits of Amir Rashed, Levent Köklü, and Rana El Khatib. Replace a photo under Settings → Team photos if you have a newer one. Titles are editable in English, Arabic, and Turkish.

## Render static site

Build command: `npm ci && npm run build`  
Publish directory: `dist`

`render.yaml` is a static-site blueprint. The app uses hash routing, and the blueprint also rewrites unknown paths to `index.html`. The service worker and card-reading files are part of the build output and must be served from the site root.

## Brand

FUSSGA Agrofoods (فوسجا). Wordmark in gold serif with a leaf, on the maroon of the Food Africa cards.

Fonts: IBM Plex Sans Arabic and IBM Plex Sans (OFL), Cormorant Garamond (OFL). Card reading uses Tesseract (`eng+ara+tur`), Apache-2.0.
