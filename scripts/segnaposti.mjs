// Genera i segnaposti da tavolo (PDF) con QR per ordinare e retro per l'adesivo NFC.
//
//   node --env-file=.env scripts/segnaposti.mjs [--da 1] [--a 30] [--formato a4x4|a5]
//                                               [--sito https://bartabacchichantilly.it] [--out file.pdf]
//
// --formato a4x4 (predefinito): 4 segnaposti per foglio A4 (98 x 139 mm finiti), con abbondanza
//   e crocini di taglio. Le pagine si alternano fronte / retro: stampare fronte-retro
//   capovolgendo sul LATO LUNGO.
// --formato a5: un segnaposto A5 per pagina, sempre fronte / retro alternati.
//
// TAVOLI_SECRET deve essere IDENTICO a quello impostato in produzione (Coolify),
// altrimenti i QR stampati non verranno riconosciuti. Lo stesso URL va scritto nei tag NFC.
import { createHmac } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import {
  PDFDocument,
  StandardFonts,
  rgb,
  pushGraphicsState,
  popGraphicsState,
  concatTransformationMatrix,
  LineCapStyle,
} from 'pdf-lib';
import QRCode from 'qrcode';
import sharp from 'sharp';

const { values } = parseArgs({
  options: {
    da: { type: 'string', default: '1' },
    a: { type: 'string', default: process.env.TAVOLI ?? '30' },
    // compatibilità con la vecchia opzione: --tavoli N equivale a --a N
    tavoli: { type: 'string' },
    formato: { type: 'string', default: 'a4x4' },
    sito: { type: 'string', default: process.env.SITE_URL ?? 'https://bartabacchichantilly.it' },
    out: { type: 'string', default: 'segnaposti-tavoli.pdf' },
  },
});

const segreto = process.env.TAVOLI_SECRET;
if (!segreto) {
  console.error('Manca TAVOLI_SECRET (usa: node --env-file=.env scripts/segnaposti.mjs)');
  process.exit(1);
}
const primo = Number(values.da);
const ultimo = Number(values.tavoli ?? values.a);
const tavoli = Array.from({ length: ultimo - primo + 1 }, (_, i) => primo + i);
const sito = values.sito.replace(/\/$/, '');
const chiave = (t) =>
  createHmac('sha256', segreto).update(`tavolo:${t}`).digest('base64url').slice(0, 10);
export const urlTavolo = (t) => `${sito}/ordina/${t}/${chiave(t)}`;

const mm = (v) => (v * 72) / 25.4;
// Il segnaposto è disegnato in coordinate A5 e poi scalato.
const W = 419.53;
const H = 595.28;
const M = mm(7); // margine della cornice

// Impaginazione A4: 2 x 2 segnaposti
const A4W = 595.28;
const A4H = 841.89;
const CARD_W = mm(98);
const SCALA_A4 = CARD_W / W; // ~0,66: segnaposto finito 98 x 139 mm
const CARD_H = H * SCALA_A4;
const GAP = mm(4);
const ABB = mm(1.5); // abbondanza oltre la linea di taglio
const X0 = (A4W - 2 * CARD_W - GAP) / 2;
const Y0 = (A4H - 2 * CARD_H - GAP) / 2;
const scala = values.formato === 'a5' ? 1 : SCALA_A4;

const SFONDO = rgb(25 / 255, 23 / 255, 20 / 255);
const SFONDO_CERCHIO = rgb(36 / 255, 33 / 255, 28 / 255);
const ORO = rgb(213 / 255, 178 / 255, 65 / 255);
const ORO_TENUE = rgb(150 / 255, 126 / 255, 50 / 255);
const CREMA = rgb(244 / 255, 238 / 255, 222 / 255);
const NERO = rgb(0, 0, 0);

const pdf = await PDFDocument.create();
pdf.setTitle('Segnaposti tavoli - Bar Tabacchi Chantilly');
pdf.setAuthor('Bitora.it');

const fontTitolo = await pdf.embedFont(StandardFonts.TimesRomanItalic);
const font = await pdf.embedFont(StandardFonts.Helvetica);

const logoPng = await sharp(new URL('../public/Logo.svg', import.meta.url).pathname, {
  density: 600,
})
  .trim()
  .png()
  .toBuffer();
const logo = await pdf.embedPng(logoPng);
// L'illustrazione è oro su nero: la trasformiamo in oro su trasparente
// (luminosità -> alfa) così si fonde con qualsiasi sfondo.
const illPath = new URL('./assets/nfc-illustrazione.png', import.meta.url).pathname;
const { width: iw, height: ih } = await sharp(illPath).metadata();
const alfa = await sharp(illPath)
  .greyscale()
  .linear(1.6, -40)
  .toColourspace('b-w')
  .raw()
  .toBuffer();
const illPng = await sharp({
  create: { width: iw, height: ih, channels: 3, background: { r: 213, g: 178, b: 65 } },
})
  .joinChannel(alfa, { raw: { width: iw, height: ih, channels: 1 } })
  .png()
  .toBuffer();
const illustrazione = await pdf.embedPng(illPng);

const qrCache = new Map();
async function qrTavolo(t) {
  if (!qrCache.has(t)) {
    const png = await QRCode.toBuffer(urlTavolo(t), {
      errorCorrectionLevel: 'M',
      margin: 0,
      width: 1200,
      color: { dark: '#191714', light: '#f4eede' },
    });
    qrCache.set(t, await pdf.embedPng(png));
  }
  return qrCache.get(t);
}

function centrato(page, testo, f, size, y, color) {
  const w = f.widthOfTextAtSize(testo, size);
  page.drawText(testo, { x: (W - w) / 2, y, size, font: f, color });
}

// Esegue `disegna` con l'origine in (x, y) e scala s: dentro si lavora in coordinate A5.
async function inCella(page, x, y, s, disegna) {
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(s, 0, 0, s, x, y));
  await disegna();
  page.pushOperators(popGraphicsState());
}

function fondoECornice(page, abbondanza) {
  page.drawRectangle({
    x: -abbondanza,
    y: -abbondanza,
    width: W + 2 * abbondanza,
    height: H + 2 * abbondanza,
    color: SFONDO,
  });
  page.drawRectangle({
    x: M,
    y: M,
    width: W - 2 * M,
    height: H - 2 * M,
    borderColor: ORO,
    borderWidth: 0.8,
  });
  page.drawRectangle({
    x: M + 4,
    y: M + 4,
    width: W - 2 * M - 8,
    height: H - 2 * M - 8,
    borderColor: ORO_TENUE,
    borderWidth: 0.4,
  });
}

function logoInAlto(page, larghezza, top) {
  const h = (logo.height / logo.width) * larghezza;
  page.drawImage(logo, { x: (W - larghezza) / 2, y: H - top - h, width: larghezza, height: h });
  return H - top - h;
}

async function fronte(page, t, abbondanza) {
  fondoECornice(page, abbondanza);
  const yLogo = logoInAlto(page, 104, 40);

  const yTavolo = yLogo - 24;
  centrato(page, 'T A V O L O', font, 10, yTavolo, ORO_TENUE);
  centrato(page, String(t), fontTitolo, 50, yTavolo - 44, ORO);

  // Illustrazione NFC (Higgsfield), tra numero e testo
  const illW = 160;
  const illTop = yTavolo - 52;
  page.drawImage(illustrazione, { x: (W - illW) / 2, y: illTop - illW, width: illW, height: illW });

  const yTesto = illTop - illW - 14;
  centrato(page, 'Avvicina il telefono', fontTitolo, 24, yTesto, CREMA);
  centrato(page, 'oppure inquadra il QR code per ordinare dal tavolo', font, 10, yTesto - 17, ORO);

  // QR su riquadro chiaro
  const qrSize = 96;
  const pad = 7;
  const box = qrSize + 2 * pad;
  const yBox = yTesto - 30 - box;
  const boxX = (W - box) / 2;
  page.drawRectangle({
    x: boxX,
    y: yBox,
    width: box,
    height: box,
    color: CREMA,
    borderColor: ORO,
    borderWidth: 1,
  });
  page.drawImage(await qrTavolo(t), {
    x: boxX + pad,
    y: yBox + pad,
    width: qrSize,
    height: qrSize,
  });
  if (yBox < M + 24) throw new Error(`Fronte fuori margine (yBox=${yBox.toFixed(1)})`);

  centrato(page, 'Powered by Bitora.it', font, 8, M + 10, ORO_TENUE);
}

// Simbolo NFC/contactless: punto e tre archi, centrato in (cx, cy), alto circa `h`.
function iconaNfc(page, cx, cy, h, colore) {
  const passo = h / 7;
  const ox = cx - passo * 1.7;
  page.drawCircle({ x: ox, y: cy, size: passo * 0.55, color: colore });
  for (let i = 1; i <= 3; i++) {
    const r = passo * 1.15 * i;
    const dx = r * Math.cos(Math.PI / 4);
    const dy = r * Math.sin(Math.PI / 4);
    // drawSvgPath usa l'asse y verso il basso, con origine in (x, y)
    page.drawSvgPath(`M ${dx} ${-dy} A ${r} ${r} 0 0 1 ${dx} ${dy}`, {
      x: ox,
      y: cy,
      borderColor: colore,
      borderWidth: passo * 0.6,
      borderLineCap: LineCapStyle.Round,
    });
  }
}

async function retro(page, t, abbondanza) {
  fondoECornice(page, abbondanza);
  const yLogo = logoInAlto(page, 120, 46);

  const yTavolo = yLogo - 28;
  centrato(page, 'T A V O L O', font, 10, yTavolo, ORO_TENUE);
  centrato(page, String(t), fontTitolo, 44, yTavolo - 40, ORO);

  // Icona NFC con etichetta
  const yIcona = yTavolo - 78;
  iconaNfc(page, W / 2, yIcona, 58, ORO);
  centrato(page, 'N F C', font, 10, yIcona - 44, ORO_TENUE);

  // Spazio rotondo per l'adesivo NFC: 35 mm di diametro sul segnaposto stampato
  const r = mm(35) / scala / 2;
  const cy = yIcona - 58 - r;
  page.drawCircle({ x: W / 2, y: cy, size: r, color: SFONDO_CERCHIO });
  page.drawCircle({
    x: W / 2,
    y: cy,
    size: r,
    borderColor: ORO,
    borderWidth: 1.2,
    borderDashArray: [5, 4],
  });
  // Crocino centrale leggero per centrare l'adesivo
  const c = 6;
  const linea = { thickness: 0.4, color: ORO_TENUE };
  page.drawLine({ start: { x: W / 2 - c, y: cy }, end: { x: W / 2 + c, y: cy }, ...linea });
  page.drawLine({ start: { x: W / 2, y: cy - c }, end: { x: W / 2, y: cy + c }, ...linea });

  const yTesto = cy - r - 30;
  centrato(page, 'Appoggia qui il telefono', fontTitolo, 22, yTesto, CREMA);
  centrato(page, 'per vedere il menu e ordinare', font, 10, yTesto - 17, ORO);
  if (yTesto - 17 < M + 24) throw new Error(`Retro fuori margine (y=${(yTesto - 17).toFixed(1)})`);

  centrato(page, 'Powered by Bitora.it', font, 8, M + 10, ORO_TENUE);
}

// --- Impaginazione A4 ------------------------------------------------------
const celle = [
  [X0, Y0 + CARD_H + GAP], // in alto a sinistra
  [X0 + CARD_W + GAP, Y0 + CARD_H + GAP], // in alto a destra
  [X0, Y0], // in basso a sinistra
  [X0 + CARD_W + GAP, Y0], // in basso a destra
];
// Sul retro (capovolto sul lato lungo) le colonne si scambiano.
const cellaRetro = [1, 0, 3, 2];

function crocini(page) {
  const xs = [X0, X0 + CARD_W, X0 + CARD_W + GAP, X0 + 2 * CARD_W + GAP];
  const ys = [Y0, Y0 + CARD_H, Y0 + CARD_H + GAP, Y0 + 2 * CARD_H + GAP];
  const lung = mm(3);
  const stacco = mm(2);
  const opt = { thickness: 0.3, color: NERO };
  for (const x of xs) {
    page.drawLine({ start: { x, y: Y0 - stacco }, end: { x, y: Y0 - stacco - lung }, ...opt });
    page.drawLine({
      start: { x, y: ys[3] + stacco },
      end: { x, y: ys[3] + stacco + lung },
      ...opt,
    });
  }
  for (const y of ys) {
    page.drawLine({ start: { x: X0 - stacco, y }, end: { x: X0 - stacco - lung, y }, ...opt });
    page.drawLine({
      start: { x: xs[3] + stacco, y },
      end: { x: xs[3] + stacco + lung, y },
      ...opt,
    });
  }
}

if (values.formato === 'a5') {
  for (const t of tavoli) {
    await fronte(pdf.addPage([W, H]), t, 0);
    await retro(pdf.addPage([W, H]), t, 0);
  }
} else if (values.formato === 'a4x4') {
  for (let i = 0; i < tavoli.length; i += 4) {
    const gruppo = tavoli.slice(i, i + 4);
    const pFronte = pdf.addPage([A4W, A4H]);
    const pRetro = pdf.addPage([A4W, A4H]);
    for (const [j, t] of gruppo.entries()) {
      const [fx, fy] = celle[j];
      await inCella(pFronte, fx, fy, SCALA_A4, () => fronte(pFronte, t, ABB / SCALA_A4));
      const [rx, ry] = celle[cellaRetro[j]];
      await inCella(pRetro, rx, ry, SCALA_A4, () => retro(pRetro, t, ABB / SCALA_A4));
    }
    crocini(pFronte);
    crocini(pRetro);
  }
} else {
  console.error(`Formato sconosciuto: ${values.formato} (usa a4x4 oppure a5)`);
  process.exit(1);
}

await writeFile(values.out, await pdf.save());
console.log(
  `Creato ${values.out}: tavoli ${primo}-${ultimo}, formato ${values.formato}, ` +
    `${pdf.getPageCount()} pagine (fronte/retro alternati)`
);
for (const t of tavoli) console.log(`  Tavolo ${String(t).padStart(2)}  ${urlTavolo(t)}`);
