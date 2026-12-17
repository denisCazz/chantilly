import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { AstroCookies } from 'astro';
import { firma, tavoloValido, uguali } from './auth';
import { clientePerId, type Cliente } from './db';

/**
 * Area clienti: email + password (scrypt) e sessione in un cookie firmato.
 * Il cookie è SameSite=Lax (non Strict) perché chi arriva dal tag NFC o dal QR
 * apre il sito da "fuori": con Strict risulterebbe sempre disconnesso.
 * Le richieste POST cross-site non portano comunque il cookie Lax.
 */
const COOKIE = 'chantilly_cliente';
const COOKIE_TAVOLO = 'chantilly_tavolo';
const DURATA_S = 60 * 24 * 60 * 60; // 60 giorni
const DURATA_TAVOLO_S = 4 * 60 * 60; // l'ultimo tavolo scansionato vale 4 ore
const isProd = import.meta.env.PROD;

const scryptAsync = promisify(scrypt) as (
  pwd: string,
  salt: Buffer,
  len: number,
  opts: { N: number; r: number; p: number; maxmem: number }
) => Promise<Buffer>;
const PARAMETRI = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export const PASSWORD_MIN = 8;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64, PARAMETRI);
  return `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

// Hash fittizio: se l'email non esiste facciamo comunque il calcolo,
// così i tempi di risposta non rivelano quali email sono registrate.
const FINTO = 'scrypt$AAAAAAAAAAAAAAAAAAAAAA$' + 'A'.repeat(86);

export async function verificaPassword(password: string, salvato: string | undefined) {
  const [, saltB64, hashB64] = (salvato ?? FINTO).split('$');
  if (!saltB64 || !hashB64) return false;
  const atteso = Buffer.from(hashB64, 'base64url');
  const calcolato = await scryptAsync(password, Buffer.from(saltB64, 'base64url'), 64, PARAMETRI);
  return (
    salvato !== undefined &&
    atteso.length === calcolato.length &&
    timingSafeEqual(atteso, calcolato)
  );
}

export function normalizzaEmail(v: unknown): string {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : '';
}

export function testo(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

// --- Sessione ----------------------------------------------------------------

export function apriSessioneCliente(
  cookies: AstroCookies,
  cliente: Pick<Cliente, 'id' | 'versione'>
) {
  const scade = Date.now() + DURATA_S * 1000;
  const valore = `cliente.${cliente.id}.${cliente.versione}.${scade}`;
  cookies.set(COOKIE, `${valore}.${firma(valore)}`, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: DURATA_S,
  });
}

export function chiudiSessioneCliente(cookies: AstroCookies) {
  cookies.delete(COOKIE, { path: '/' });
}

/** Cliente loggato, o null. Una password cambiata invalida le sessioni vecchie. */
export function clienteCorrente(cookies: AstroCookies): Cliente | null {
  const raw = cookies.get(COOKIE)?.value;
  if (!raw) return null;
  const parti = raw.split('.');
  if (parti.length !== 5 || parti[0] !== 'cliente') return null;
  const [, id, versione, scade, sig] = parti;
  if (!uguali(sig, firma(`cliente.${id}.${versione}.${scade}`))) return null;
  if (Number(scade) < Date.now()) return null;
  const c = clientePerId(Number(id));
  return c && c.versione === Number(versione) ? c : null;
}

// --- Ultimo tavolo scansionato -------------------------------------------------
// Serve al "riordina" dall'area clienti: si può ordinare solo dopo aver
// scansionato il QR o toccato il tag NFC del tavolo.

export function ricordaTavolo(cookies: AstroCookies, tavolo: number, k: string) {
  cookies.set(COOKIE_TAVOLO, `${tavolo}.${k}`, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: DURATA_TAVOLO_S,
  });
}

export function tavoloRecente(cookies: AstroCookies): { tavolo: number; k: string } | null {
  const raw = cookies.get(COOKIE_TAVOLO)?.value;
  if (!raw) return null;
  const i = raw.indexOf('.');
  const tavolo = Number(raw.slice(0, i));
  const k = raw.slice(i + 1);
  return tavoloValido(tavolo, k) ? { tavolo, k } : null;
}

/** Destinazione dopo login/registrazione: solo percorsi interni noti. */
export function destinazioneCliente(v: unknown): string {
  const s = typeof v === 'string' ? v : '';
  return /^\/(account|ordina\/\d+\/[\w-]+)(\?[\w=&-]*)?$/.test(s) ? s : '/account';
}
