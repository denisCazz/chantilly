# 🍃 Bar Tabaccheria Chantilly - Sito Web

Sito web moderno e responsive per il **Bar Tabaccheria Chantilly** situato a Carmagnola (TO).

## ✨ Caratteristiche

- **Design moderno e elegante** con colori caldi e accoglienti
- **Completamente responsive** - ottimizzato per mobile, tablet e desktop
- **Accessibilità** - contrasti ottimali e navigazione keyboard-friendly
- **SEO ottimizzato** - meta tag, Open Graph e performance
- **Veloce** - costruito con Astro 5+ per prestazioni ottimali

## 🏪 Sezioni del Sito

- **Hero Section** - Benvenuto accogliente con call-to-action
- **Chi Siamo** - Presentazione del bar e dei valori
- **Servizi** - Tutti i servizi offerti (Bar, Tabaccheria, Sisal, ecc.)
- **Menu** - Listino prezzi organizzato per categorie
- **Orari** - Orari di apertura settimanali
- **Recensioni** - Testimonianze dei clienti
- **Contatti** - Informazioni di contatto e mappa integrata

## 🛠️ Tecnologie Utilizzate

- **Astro 5+** - Framework web moderno
- **HTML5 Semantico** - Struttura accessibile
- **CSS3 Custom Properties** - Stile moderno e manutenibile
- **JavaScript Vanilla** - Interazioni leggere
- **Google Fonts** - Tipografia elegante (Inter + Playfair Display)

## 🚀 Comandi Disponibili

```bash
# Installa le dipendenze
npm install

# Avvia il server di sviluppo
npm run dev

# Costruisci per la produzione
npm run build

# Anteprima della build di produzione
npm run preview
```

## 📱 Responsive Design

Il sito è ottimizzato per:

- **Mobile** (320px+)
- **Tablet** (768px+)
- **Desktop** (1024px+)
- **Large Desktop** (1200px+)

## 🎨 Design System

### Colori

- **Primario**: #1a1a1a (Nero elegante)
- **Secondario**: #333333 (Grigio scuro)
- **Accent**: #ffd700 (Oro)
- **Caldo**: #fffef7 (Crema chiaro)

### Tipografia

- **Heading**: Playfair Display (serif elegante)
- **Body**: Inter (sans-serif leggibile)

## 📞 Informazioni Bar

**Bar Tabaccheria Chantilly**

- 📍 Viale Barbaroux, 68 - 10022 Carmagnola (TO)
- ☎️ 011 296 6215
- 🕐 Lun-Sab: 07:00-19:30 | Dom: 08:00-13:00 | Mer: Chiuso

## 🔧 Personalizzazioni

Il sito può essere facilmente personalizzato modificando:

- **Colori**: `/src/layouts/Layout.astro` (CSS custom properties)
- **Contenuti**: File componenti in `/src/components/`
- **Menu e prezzi**: `/src/components/Menu.astro`
- **Orari**: `/src/components/Hours.astro`

## 📄 Licenza

Progetto realizzato per Bar Tabaccheria Chantilly - Tutti i diritti riservati.

## 🛎️ Ordini dal tavolo, comanda e cassa

Il sito è statico, tranne queste pagine servite dal server Node (Astro + `@astrojs/node`, database SQLite):

| Pagina                      | Chi                               | Cosa fa                                                                  |
| --------------------------- | --------------------------------- | ------------------------------------------------------------------------ |
| `/ordina/<tavolo>/<chiave>` | Clienti (QR / NFC sul segnaposto) | Sceglie dal menu e invia l'ordine; vede il proprio conto                 |
| `/comanda`                  | Staff (PIN comanda o cassa)       | Ordini da preparare, filtrabili Caffetteria/Bar e Cucina, tasto "Pronto" |
| `/cassa`                    | Cassa (PIN cassa)                 | Conto di ogni tavolo, storno righe, "Conto pagato" chiude il tavolo      |

- Menu e prezzi: **solo** in `src/data/menu.ts` (li usano sia `/menu` sia gli ordini). Il campo `reparto` della categoria decide se va in cucina o in caffetteria.
- Segnaposti: `node --env-file=.env scripts/segnaposti.mjs --a 30` crea `segnaposti-tavoli.pdf` (4 per A4, fronte/retro con spazio per l'adesivo NFC; `--formato a5` per un A5 per pagina) e stampa gli URL da scrivere nei tag NFC.

### Deploy su Coolify

1. Build pack **Dockerfile**, porta esposta **4321**.
2. **Persistent storage**: volume montato su `/data` (contiene `chantilly.db`). Senza volume gli ordini si perdono a ogni deploy.
3. Environment variables: `PIN_COMANDA`, `PIN_CASSA`, `SESSION_SECRET`, `TAVOLI_SECRET`, `TAVOLI` (vedi `.env.example`).
   `TAVOLI_SECRET` deve essere lo stesso usato per generare i segnaposti: se cambia, i QR stampati smettono di funzionare.

## Area clienti (`/account`)

- Registrazione con nome, email, password (min 8 caratteri, salvata con scrypt), telefono e consenso promozioni facoltativi.
- Gli ordini fatti dal tavolo mentre si è collegati finiscono nello storico del cliente.
- **Riordina**: possibile solo dopo aver scansionato il QR o toccato il tag NFC di un tavolo (il sito ricorda l'ultimo tavolo per 4 ore).
- Raccolta punti: per ora segnata come "Presto disponibile".
- Password dimenticata: dalla cassa, `/cassa/clienti`, si genera una password temporanea (chiude le sessioni del cliente).
- Il cliente può cambiare profilo/password ed eliminare l'account; gli ordini restano come vendite anonime.
