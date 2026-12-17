import { createHmac, timingSafeEqual } from 'node:crypto';
import type { AstroCookies } from 'astro';

/**
 * Accesso staff con PIN.
 *  - PIN_COMANDA apre solo /comanda (cucina e caffetteria)
 *  - PIN_CASSA apre /cassa e anche /comanda
 * La sessione è un cookie firmato con SESSION_SECRET, valido 16 ore.
 */
export type Ruolo = 'comanda' | 'cassa';

const COOKIE = 'chantilly_staff';
const DURATA_MS = 16 * 60 * 60 * 1000;
const isProd = import.meta.env.PROD;

function segreto(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (isProd) throw new Error('SESSION_SECRET mancante o troppo corto (min 16 caratteri)');
  return 'solo-sviluppo-non-usare-in-produzione';
}

function pin(ruolo: Ruolo): string | undefined {
  const v = ruolo === 'cassa' ? process.env.PIN_CASSA : process.env.PIN_COMANDA;
  if (v) return v;
  return isProd ? undefined : ruolo === 'cassa' ? '2222' : '1111';
}

export function firma(valore: string): string {
  return createHmac('sha256', segreto()).update(valore).digest('base64url');
}

export function uguali(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Restituisce il ruolo corrispondente al PIN, o null. */
export function verificaPin(inserito: string): Ruolo | null {
  for (const r of ['cassa', 'comanda'] as const) {
    const atteso = pin(r);
    if (atteso && uguali(inserito, atteso)) return r;
  }
  return null;
}

export function apriSessione(cookies: AstroCookies, ruolo: Ruolo): void {
  const scade = Date.now() + DURATA_MS;
  const valore = `${ruolo}.${scade}`;
  cookies.set(COOKIE, `${valore}.${firma(valore)}`, {
    path: '/',
    httpOnly: true,
    sameSite: 'strict',
    secure: isProd,
    maxAge: DURATA_MS / 1000,
  });
}

export function chiudiSessione(cookies: AstroCookies): void {
  cookies.delete(COOKIE, { path: '/' });
}

export function ruoloCorrente(cookies: AstroCookies): Ruolo | null {
  const raw = cookies.get(COOKIE)?.value;
  if (!raw) return null;
  const [ruolo, scade, sig] = raw.split('.');
  if (!ruolo || !scade || !sig) return null;
  if (!uguali(sig, firma(`${ruolo}.${scade}`))) return null;
  if (Number(scade) < Date.now()) return null;
  return ruolo === 'cassa' || ruolo === 'comanda' ? ruolo : null;
}

/** true se il ruolo della sessione basta per l'area richiesta. */
export function autorizzato(cookies: AstroCookies, area: Ruolo): boolean {
  const r = ruoloCorrente(cookies);
  if (!r) return false;
  return area === 'comanda' ? true : r === 'cassa';
}

// --- Tavoli ---------------------------------------------------------------

export const NUMERO_TAVOLI = Math.max(1, Number(process.env.TAVOLI ?? 12) || 12);

/**
 * Chiave stampata nel QR/NFC di ogni tavolo: impedisce di mandare ordini
 * a un tavolo qualsiasi indovinando il numero. Deriva da TAVOLI_SECRET:
 * se lo cambi, vanno ristampati i segnaposti.
 */
export function chiaveTavolo(tavolo: number): string {
  const s = process.env.TAVOLI_SECRET ?? (isProd ? '' : 'sviluppo');
  if (!s) throw new Error('TAVOLI_SECRET mancante');
  return createHmac('sha256', s).update(`tavolo:${tavolo}`).digest('base64url').slice(0, 10);
}

export function tavoloValido(tavolo: number, chiave: string | undefined): boolean {
  if (!Number.isInteger(tavolo) || tavolo < 1 || tavolo > NUMERO_TAVOLI || !chiave) return false;
  return uguali(chiave, chiaveTavolo(tavolo));
}
