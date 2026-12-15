// Bible texts (public-domain versions) are static files in public/bible/<version>/<book>.json:
// an array of chapters, each an array of verse texts. index.json holds book names and versions.
import { useEffect, useState } from 'react';
import { getLang } from './i18n.js';

let indexP = null;
const bookCache = new Map();

export function loadIndex() {
  if (!indexP) indexP = fetch('./bible/index.json').then((r) => { if (!r.ok) throw new Error('Bible not found'); return r.json(); }).catch((e) => { indexP = null; throw e; });
  return indexP;
}
export function loadBook(version, book) {
  const key = version + '/' + book;
  if (!bookCache.has(key)) bookCache.set(key, fetch(`./bible/${version}/${book}.json`).then((r) => { if (!r.ok) throw new Error('Book not found'); return r.json(); }).catch((e) => { bookCache.delete(key); throw e; }));
  return bookCache.get(key);
}
export function useBibleIndex() {
  const [idx, setIdx] = useState(null);
  useEffect(() => { let on = true; loadIndex().then((i) => on && setIdx(i)).catch(() => on && setIdx(false)); return () => { on = false; }; }, []);
  return idx;
}
export const bookName = (idx, b) => { const n = idx?.books?.[b - 1]; if (!n) return '?'; const l = getLang(); return n[l] || n.en; };
export const defaultVersion = () => ({ fr: 'jnd', de: 'elb' }[getLang()] || 'kjv');

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
// "John 3:16-18", "Jn 3,16", "1 Cor 13", "Psalm 23", "Jean 3.16", "1. Mose 1:1"
export function parseRef(text, idx) {
  const m = /^\s*(.+?)\s*(\d+)(?:\s*[:.,]\s*(\d+)(?:\s*[-–]\s*(\d+))?)?\s*$/.exec(text || '');
  if (!m || !idx) return null;
  const q = norm(m[1]);
  if (!q) return null;
  const names = idx.books.map((b, i) => ({ i, all: [b.en, b.fr, b.de, b.en.replace(/s$/, '')].map(norm) }));
  const hit = names.find((n) => n.all.includes(q)) || names.find((n) => n.all.some((a) => a.startsWith(q)));
  if (!hit) return null;
  const from = m[3] ? Number(m[3]) : null;
  return { book: hit.i + 1, chapter: Number(m[2]), from, to: m[4] ? Number(m[4]) : from };
}
export function formatRef(ref, idx) {
  if (!ref) return '';
  const v = ref.from ? `:${ref.from}${ref.to && ref.to !== ref.from ? '–' + ref.to : ''}` : '';
  return `${bookName(idx, ref.book)} ${ref.chapter}${v}`;
}
// Verses of a reference: [{ n, text }]
export async function getPassage(version, ref) {
  const chs = await loadBook(version, ref.book);
  const ch = chs[ref.chapter - 1] || [];
  const from = ref.from || 1; const to = ref.to || (ref.from ? ref.from : ch.length);
  const out = [];
  for (let n = from; n <= Math.min(to, ch.length); n++) out.push({ n, text: ch[n - 1] });
  return out;
}
export function usePassage(version, ref) {
  const [v, setV] = useState(null);
  const key = ref ? `${version}/${ref.book}/${ref.chapter}/${ref.from}/${ref.to}` : '';
  useEffect(() => { let on = true; setV(null); if (ref) getPassage(version, ref).then((x) => on && setV(x)).catch(() => on && setV([])); return () => { on = false; }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}
export const MARK_STYLES = [
  ['yellow', '#FFF2A8'], ['green', '#CDEFCB'], ['blue', '#CFE3FA'], ['pink', '#F9D3E3'],
];
