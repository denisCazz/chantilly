// Unica fonte del menu: lo usano la pagina /menu e gli ordini dal tavolo.
// Prezzi in centesimi. `da: true` = "da €..." (prezzo base, la cassa può correggere).
// Il `reparto` della categoria decide se la riga va in cucina o in caffetteria.

export type Reparto = 'caffetteria' | 'cucina';

export const REPARTI: Record<Reparto, string> = {
  caffetteria: 'Caffetteria / Bar',
  cucina: 'Cucina',
};

export interface MenuItem {
  id: string;
  nome: string;
  nota?: string;
  prezzo: number;
  da?: boolean;
  ordinabile?: boolean;
}

export interface MenuCategory {
  id: string;
  titolo: string;
  icona: string;
  reparto: Reparto;
  colonna: 1 | 2;
  voci: MenuItem[];
}

export const ANNO_FONDAZIONE = 1998;

export const MENU: MenuCategory[] = [
  {
    id: 'caffetteria',
    titolo: 'Caffetteria',
    icona: 'mdi:coffee-outline',
    reparto: 'caffetteria',
    colonna: 1,
    voci: [
      { id: 'espresso', nome: 'Espresso', prezzo: 130 },
      { id: 'corretto', nome: 'Corretto', prezzo: 180 },
      { id: 'cappuccino', nome: 'Cappuccino', prezzo: 170 },
      { id: 'cappuccino-soia', nome: 'Cappuccino soia/avena', prezzo: 220 },
      { id: 'decaffeinato', nome: 'Caffè decaffeinato', prezzo: 140 },
      { id: 'orzo', nome: 'Orzo', prezzo: 140 },
      { id: 'marocchino', nome: 'Marocchino', prezzo: 170 },
      { id: 'marocchino-nutella', nome: 'Marocchino nutella', prezzo: 250 },
      { id: 'latte-bianco', nome: 'Latte bianco', prezzo: 100 },
      { id: 'latte-macchiato', nome: 'Latte macchiato', prezzo: 170 },
      { id: 'latte-soia', nome: 'Latte soia/avena', prezzo: 150 },
      { id: 'latte-soia-macchiato', nome: 'Latte soia/avena macchiato', prezzo: 220 },
      { id: 'cioccolata', nome: 'Cioccolata calda', prezzo: 250 },
      { id: 'spremuta', nome: "Spremuta d'arancia", prezzo: 350 },
      { id: 'succhi', nome: 'Succhi', prezzo: 300 },
      { id: 'crema-caffe', nome: 'Crema caffè', prezzo: 250 },
      { id: 'tisane', nome: 'Infusi e tisane', prezzo: 200 },
      { id: 'punch', nome: 'Punch', prezzo: 350 },
    ],
  },
  {
    id: 'brioches',
    titolo: 'Brioches',
    icona: 'mdi:food-croissant',
    reparto: 'caffetteria',
    colonna: 1,
    voci: [
      { id: 'brioche-vuota', nome: 'Brioche vuota', prezzo: 150 },
      { id: 'brioche-ripiena', nome: 'Brioche ripiena', prezzo: 150 },
      { id: 'brioche-salata', nome: 'Brioche salata farcita', prezzo: 250 },
      { id: 'biscotti', nome: 'Biscotti', prezzo: 130 },
    ],
  },
  {
    id: 'tavola-fredda',
    titolo: 'Tavola Fredda',
    icona: 'mdi:food',
    reparto: 'cucina',
    colonna: 1,
    voci: [
      { id: 'tramezzino', nome: 'Tramezzino', prezzo: 200 },
      { id: 'toast', nome: 'Toast', prezzo: 300 },
      { id: 'focaccia', nome: 'Focaccia', prezzo: 250 },
      { id: 'pizzetta', nome: 'Pizzetta', prezzo: 250 },
      { id: 'piadina', nome: 'Piadina', prezzo: 500 },
      { id: 'panini', nome: 'Panini vari', prezzo: 400, da: true },
    ],
  },
  {
    id: 'bevande',
    titolo: 'Bevande',
    icona: 'mdi:bottle-soda-outline',
    reparto: 'caffetteria',
    colonna: 1,
    voci: [
      { id: 'acqua', nome: 'Acqua', prezzo: 100 },
      { id: 'acqua-sciroppo', nome: 'Acqua con sciroppo', prezzo: 250, da: true },
      { id: 'bibite-vetro', nome: 'Bibite in vetro', prezzo: 300 },
      { id: 'bibite-lattina', nome: 'Bibite in lattina', prezzo: 300 },
      { id: 'bibite-bottiglia', nome: 'Bibite in bottiglia 0,5 l', prezzo: 350 },
      { id: 'redbull', nome: 'Redbull', prezzo: 350 },
      { id: 'estathe', nome: 'Estathé in bric', prezzo: 150 },
    ],
  },
  {
    id: 'vini-birre',
    titolo: 'Vini e Birre',
    icona: 'mdi:beer',
    reparto: 'caffetteria',
    colonna: 2,
    voci: [
      {
        id: 'calice-prosecco',
        nome: 'Calice di prosecco',
        nota: 'Itinera prima classe',
        prezzo: 400,
      },
      {
        id: 'calice-bianco',
        nome: 'Calice di bianco fermo',
        nota: 'Traminer, Müller Thurgau',
        prezzo: 400,
      },
      { id: 'calice-rosso', nome: 'Calice di rosso', nota: 'Nebbiolo, Barbera', prezzo: 400 },
      {
        id: 'calice-rose',
        nome: 'Calice di vino rosé fermo',
        nota: 'Susumaniello rosato Salento',
        prezzo: 500,
      },
      { id: 'birra-bionda-piccola', nome: 'Birra alla spina bionda piccola', prezzo: 300 },
      { id: 'birra-bionda-media', nome: 'Birra alla spina bionda media', prezzo: 500 },
      { id: 'birra-rossa-piccola', nome: 'Birra alla spina rossa piccola', prezzo: 350 },
      { id: 'birra-rossa-media', nome: 'Birra alla spina rossa media', prezzo: 600 },
      { id: 'birra-bottiglia', nome: 'Birra in bottiglia', prezzo: 350, da: true },
    ],
  },
  {
    id: 'aperitivo',
    titolo: 'Aperitivo',
    icona: 'mdi:glass-cocktail',
    reparto: 'caffetteria',
    colonna: 2,
    voci: [
      { id: 'crodino', nome: 'Crodino', prezzo: 300 },
      { id: 'sanbitter', nome: 'Sanbitter', prezzo: 300 },
      { id: 'campari-soda', nome: 'Campari soda', prezzo: 300 },
      { id: 'martini', nome: 'Martini bianco o rosso', prezzo: 400 },
      { id: 'aperol-bitter', nome: 'Aperol bitter', prezzo: 400 },
      { id: 'campari-bitter', nome: 'Campari bitter', prezzo: 400 },
      { id: 'negroni', nome: 'Negroni', prezzo: 500 },
      { id: 'spritz', nome: 'Spritz', prezzo: 500 },
      { id: 'hugo', nome: 'Hugo', prezzo: 500 },
      { id: 'bellini', nome: 'Bellini', nota: 'spumante brut + pesca', prezzo: 500 },
      { id: 'rossini', nome: 'Rossini', nota: 'spumante brut + fragola', prezzo: 500 },
      { id: 'mimosa', nome: 'Mimosa', nota: 'spumante brut + arancia', prezzo: 500 },
    ],
  },
  {
    id: 'cocktail',
    titolo: 'Cocktail',
    icona: 'mdi:cocktail',
    reparto: 'caffetteria',
    colonna: 2,
    voci: [
      { id: 'gin', nome: 'Gin lemon / tonic', prezzo: 500, da: true },
      { id: 'cuba-libre', nome: 'Cuba libre', nota: 'rum-cola', prezzo: 500 },
      { id: 'vodka', nome: 'Vodka lemon, redbull', prezzo: 500 },
      { id: 'coke-malibu', nome: 'Coke e malibù', prezzo: 500 },
    ],
  },
  {
    id: 'digestivi',
    titolo: 'Digestivi',
    icona: 'mdi:glass-wine',
    reparto: 'caffetteria',
    colonna: 2,
    voci: [
      { id: 'liquori', nome: 'Limoncello, mirto, amari, ecc.', prezzo: 350 },
      { id: 'whisky', nome: 'Whisky', prezzo: 500 },
    ],
  },
];

/** Tutte le voci ordinabili per id, con categoria e reparto (usato dal server per i prezzi). */
export const CATALOGO = new Map(
  MENU.flatMap((c) =>
    c.voci
      .filter((v) => v.ordinabile !== false)
      .map((v) => [v.id, { ...v, categoria: c.id, reparto: c.reparto }] as const)
  )
);

const euro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });

export function formatEuro(centesimi: number): string {
  return euro.format(centesimi / 100);
}

export function formatPrezzo(v: Pick<MenuItem, 'prezzo' | 'da'>): string {
  return (v.da ? 'da ' : '') + formatEuro(v.prezzo);
}
