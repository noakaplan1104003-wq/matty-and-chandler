/* ה-API של הכלי. הכניסה היחידה לעיצוב, גם למסך העריכה וגם לשורת הפקודה.
   הכללים ב-rules.js, הבדיקות ב-validate.js, ומה שהאתר טוען ב-output.js. */
import * as rules from './rules.js';
import {clone, defaults, fill, nextId, same, stylesOf} from './theme.js';
import {assertValid, contrast, designError, validate} from './validate.js';
import {fontFaces, runtimeContent, startRuntime, toCSS, toScript} from './output.js';

let current = defaults();  /* העיצוב שעורכים */
let base = defaults();     /* העיצוב השמור, שאליו חוזרים באיפוס */
let page = null;           /* הדף שעליו מציירים */
let runtime = null;
let siteFonts = [];        /* גופנים שהאתר טוען בעצמו */
const listeners = new Set();

/* הגופנים שהועלו, בדף אחד. נכתב מחדש רק כשהם משתנים, כי הקבצים גדולים. */
const paintedFonts = new WeakMap();
function paintFonts(doc, theme = current) {
  const css = fontFaces(theme.fonts).join('\n');
  if (paintedFonts.get(doc) === css) return;
  paintedFonts.set(doc, css);
  let style = doc.getElementById('dsn-uploaded');
  if (!style) {
    style = Object.assign(doc.createElement('style'), {id: 'dsn-uploaded'});
    doc.head.append(style);
  }
  style.textContent = css;
}

function paint(theme = current) {
  if (!page) return;
  let style = page.getElementById(rules.STYLE_ID);
  if (!style) {
    style = Object.assign(page.createElement('style'), {id: rules.STYLE_ID});
    page.head.append(style);
  }
  /* כשהכללים והגופנים לא השתנו, רק הטקסטים שהשתנו נכתבים מחדש */
  const rulesNow = toCSS(theme, {live: true});
  const fontsBefore = paintedFonts.get(page);
  const isNew = style.textContent !== rulesNow;
  if (isNew) style.textContent = rulesNow;
  paintFonts(page, theme);
  runtime.update(runtimeContent(theme), isNew || fontsBefore !== paintedFonts.get(page));
}
function commit(next) {
  current = next;
  paint();
  listeners.forEach(f => f(clone(current)));
  return clone(current);
}

const get = () => clone(current);
const getSaved = () => clone(base);

/* שינוי חלקי: רק מה שנשלח משתנה. אם ערך אחד לא תקין, כלום לא משתנה. */
function set(patch) {
  assertValid(patch);
  return commit(fill(patch, current));
}

/* החלפת העיצוב כולו */
function replace(theme) {
  assertValid(theme);
  return commit(fill(theme));
}

/* חזרה לעיצוב השמור */
const reset = () => commit(clone(base));

/* העיצוב הזה הוא מעכשיו העיצוב השמור */
function setBase(theme) {
  assertValid(theme);
  base = fill(theme);
}
function load(theme) {
  setBase(theme);
  return commit(clone(base));
}

/* מצייר עיצוב בלי לשמור אותו. בלי ערך: חזרה לעיצוב הנוכחי. */
function preview(theme) {
  if (!theme) return paint();
  assertValid(theme);
  paint(fill(theme));
}

function importJSON(json) {
  let theme;
  try { theme = JSON.parse(json); }
  catch (e) { throw designError([{path: '', message: 'הטקסט אינו JSON תקין'}]); }
  return replace(theme);
}
function exportJSON() {
  return JSON.stringify(current, null, 2) + '\n';
}

/* הגופנים שהאתר עצמו טוען, לפני שהוספנו לו את שלנו */
function fontsOf(doc) {
  const names = [...doc.fonts].map(face => face.family.replace(/^["']|["']$/g, ''));
  return [...new Set(names)].filter(name => !name.startsWith('dsn-') && rules.isSiteFont('site:' + name)).sort();
}

/* הדף שעליו העיצוב מצויר: המסמך של חלון התצוגה.
   onClean נקרא כשהדף נראה כמו האתר המקורי, בלי שום עיצוב. */
function attach(doc, onClean = () => {}) {
  if (runtime && page.defaultView) runtime.stop();
  page = doc;
  /* הקבצים שכבר שמורים באתר מפנים את מקומם. הסקריפט לא מתחיל בתוך חלון התצוגה. */
  page.querySelectorAll('link[data-site-designer]').forEach(link => { link.disabled = true; });
  if (!page.getElementById('dsn-fonts')) {
    siteFonts = fontsOf(page);
    onClean(page);
    page.head.append(Object.assign(page.createElement('link'), {id: 'dsn-fonts', rel: 'stylesheet', href: rules.fontsURL()}));
  }
  runtime = startRuntime(page, defaults());
  paint();
}

/* מחזיר פונקציה לביטול ההאזנה */
function onChange(f) {
  listeners.add(f);
  return () => listeners.delete(f);
}

export const api = {
  ...rules,
  contrast, defaults, same, stylesOf, nextId, validate, toCSS, toScript,
  get, getSaved, set, replace, reset, load, setBase, preview, paintFonts, attach, onChange,
  fonts: () => rules.fontList(current, siteFonts),
  import: importJSON,
  export: exportJSON
};
