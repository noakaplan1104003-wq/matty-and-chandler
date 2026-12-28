/* אובייקט העיצוב: ברירת המחדל והשלמת ערכים חסרים. */
import {VERSION} from './rules.js';

export const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
export const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
/* העתקה בלי JSON: קובצי הגופנים והסמלים הם טקסטים ארוכים, והם משותפים להעתקים ולא נכתבים מחדש */
export function clone(v) {
  if (Array.isArray(v)) return v.map(clone);
  if (!isObject(v)) return v;
  const copy = {};
  for (const key of Object.keys(v)) if (v[key] !== undefined) copy[key] = clone(v[key]);
  return copy;
}
/* אותו תוכן, בלי קשר לסדר השדות */
export function same(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((item, i) => same(item, b[i]));
  if (!isObject(a) || !isObject(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => has(b, key) && same(a[key], b[key]));
}

export const defaults = () => ({version: VERSION, vars: {}, parts: {}, texts: [], areas: {}, adds: [], symbols: [], fonts: []});

/* משלים עיצוב חלקי מתוך base. קבוצות מתמזגות, רשימות מוחלפות. */
export function fill(theme, base = defaults()) {
  const full = clone(base);
  Object.assign(full.vars, theme.vars);
  for (const group of ['parts', 'areas']) {
    for (const [key, style] of Object.entries(theme[group] || {})) {
      if (Object.keys(style).length) full[group][key] = {...full[group][key], ...style};
    }
  }
  for (const list of ['texts', 'adds', 'symbols', 'fonts']) {
    if (theme[list]) full[list] = clone(theme[list]);
  }
  return full;
}

/* המזהה הפנוי הבא ברשימה, למשל sym-3 */
export const nextId = (prefix, list) => prefix + (1 + Math.max(0, ...list.map(item => Number(item.id.slice(prefix.length)))));

/* כל העיצובים שבקטע טקסט: של הקטע עצמו ושל ספרות בודדות בתוכו */
export const stylesOf = run => [run, ...Object.values(run.digits || {})];
