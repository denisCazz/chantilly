// Genera i segnaposti da tavolo A5 (PDF, una pagina per tavolo) con QR per ordinare.
//
//   node --env-file=.env scripts/segnaposti.mjs [--tavoli 12] [--sito https://bartabacchichantilly.it] [--out segnaposti.pdf]
//
// TAVOLI_SECRET deve essere IDENTICO a quello impostato in produzione (Coolify),
// altrimenti i QR stampati non verranno riconosciuti. Lo stesso URL va scritto nei tag NFC.
import { createHmac } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import QRCode from 'qrcode';
import sharp from 'sharp';

const { values } = parseArgs({
  options: {
    tavoli: { type: 'string', default: process.env.TAVOLI ?? '12' },
    sito: { type: 'string', default: process.env.SITE_URL ?? 'https://bartabacchichantilly.it' },
    out: { type: 'string', default: 'segnaposti-tavoli.pdf' },
  },
});

const segreto = process.env.TAVOLI_SECRET;
if (!segreto) {
  console.error('Manca TAVOLI_SECRET (usa: node --env-file=.env scripts/segnaposti.mjs)');
  process.exit(1);
}
const nTavoli = Number(values.tavoli);
const sito = values.sito.replace(/\/$/, '');
const chiave = (t) =>
  createHmac('sha256', segreto).update(`tavolo:${t}`).digest('base64url').slice(0, 10);
export const urlTavolo = (t) => `${sito}/ordina/${t}/${chiave(t)}`;

// A5 in punti tipografici
const W = 419.53;
const H = 595.28;
const mm = (v) => (v * 72) / 25.4;

const SFONDO = rgb(25 / 255, 23 / 255, 20 / 255);
const ORO = rgb(213 / 255, 178 / 255, 65 / 255);
const ORO_TENUE = rgb(150 / 255, 126 / 255, 50 / 255);
const CREMA = rgb(244 / 255, 238 / 255, 222 / 255);

const pdf = await PDFDocument.create();
pdf.setTitle('Segnaposti tavoli - Bar Tabacchi Chantilly');
pdf.setAuthor('Bitora.it');

const fontTitolo = await pdf.embedFont(StandardFonts.TimesRomanItalic);
const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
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

function centrato(page, testo, f, size, y, color) {
  const w = f.widthOfTextAtSize(testo, size);
  page.drawText(testo, { x: (W - w) / 2, y, size, font: f, color });
}

for (let t = 1; t <= nTavoli; t++) {
  const page = pdf.addPage([W, H]);
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: SFONDO });

  // Cornice doppia sottile
  const m = mm(7);
  page.drawRectangle({
    x: m,
    y: m,
    width: W - 2 * m,
    height: H - 2 * m,
    borderColor: ORO,
    borderWidth: 0.8,
  });
  page.drawRectangle({
    x: m + 4,
    y: m + 4,
    width: W - 2 * m - 8,
    height: H - 2 * m - 8,
    borderColor: ORO_TENUE,
    borderWidth: 0.4,
  });

  // Logo
  const logoW = 104;
  const logoH = (logo.height / logo.width) * logoW;
  page.drawImage(logo, { x: (W - logoW) / 2, y: H - 40 - logoH, width: logoW, height: logoH });

  // Numero tavolo
  const yTavolo = H - 40 - logoH - 24;
  centrato(page, 'T A V O L O', font, 9, yTavolo, ORO_TENUE);
  centrato(page, String(t), fontTitolo, 48, yTavolo - 42, ORO);

  // Illustrazione NFC (Higgsfield), tra numero e testo
  const illW = 172;
  const illTop = yTavolo - 50;
  page.drawImage(illustrazione, { x: (W - illW) / 2, y: illTop - illW, width: illW, height: illW });

  // Testo invito
  const yTesto = illTop - illW - 14;
  centrato(page, 'Avvicina il telefono', fontTitolo, 23, yTesto, CREMA);
  centrato(page, 'oppure inquadra il QR code per ordinare dal tavolo', font, 8.5, yTesto - 15, ORO);

  // QR su riquadro chiaro
  const qrSize = 84;
  const pad = 6;
  const box = qrSize + 2 * pad;
  const yBox = yTesto - 28 - box;
  const qrPng = await QRCode.toBuffer(urlTavolo(t), {
    errorCorrectionLevel: 'M',
    margin: 0,
    width: 1200,
    color: { dark: '#191714', light: '#f4eede' },
  });
  const qr = await pdf.embedPng(qrPng);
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
  page.drawImage(qr, { x: boxX + pad, y: yBox + pad, width: qrSize, height: qrSize });
  if (yBox < m + 22) throw new Error(`Impaginazione fuori margine (yBox=${yBox.toFixed(1)})`);

  // Firma
  centrato(page, 'Powered by Bitora.it', font, 6.5, m + 9, ORO_TENUE);
}

await writeFile(values.out, await pdf.save());
console.log(`Creato ${values.out}: ${nTavoli} segnaposti A5`);
for (let t = 1; t <= nTavoli; t++)
  console.log(`  Tavolo ${String(t).padStart(2)}  ${urlTavolo(t)}`);
