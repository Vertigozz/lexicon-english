import {
  PHRASE_CATALOG_ID, PHRASE_CATALOG_URL, installPhraseCatalog,
  SPOKEN_CATALOG_ID, SPOKEN_CATALOG_URL, installSpokenCatalog
} from './catalog.js?v=64';

// These descriptors belong to the picker only. Never sync a placeholder package.
export const optionalDecks = [
  {id:PHRASE_CATALOG_ID, title:'English B1–B2 · Частые фразы и конструкции · 200 фраз',
    url:PHRASE_CATALOG_URL, install:installPhraseCatalog},
  {id:SPOKEN_CATALOG_ID, title:'English B1–B2 · 500 фраз для разговора · 500 фраз',
    url:SPOKEN_CATALOG_URL, install:installSpokenCatalog}
];

export async function downloadDeck(course) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(),12000);
  try {
    const response = await fetch(course.url,{signal:controller.signal});
    if (!response.ok) throw new Error('HTTP '+response.status);
    const pkg = await response.json();
    if (!pkg) throw new Error('Empty deck');
    return pkg;
  } finally {
    clearTimeout(timer);
  }
}
