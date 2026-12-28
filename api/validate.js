/* בדיקת עיצוב. עיצוב עם שגיאה לא מצויר ולא נשמר. */
import {
  AREA_PROPS, FONTS, LIMITS, MARK_PROPS, PART_PROPS, SLOT, VERSION, VIEWS,
  isAddId, isFontData, isFontId, isFontWeight, isPath, isSiteFont, isSymbolData, isSymbolId, isVarName, isVarValue
} from './rules.js';
import {has, isObject} from './theme.js';

const UNKNOWN = 'שדה לא מוכר';
const onlyKeys = (o, keys) => Object.keys(o).every(k => keys.includes(k));
const countSlots = s => s.split(SLOT).length - 1;
const between = (v, min, max) => typeof v === 'number' && v >= min && v <= max;

/* קובץ שכבר נבדק ונמצא תקין לא נבדק שוב בכל שינוי בעיצוב */
const once = check => {
  const good = new Set();
  return data => {
    if (good.has(data)) return true;
    if (!check(data)) return false;
    if (good.size > 100) good.clear();
    good.add(data);
    return true;
  };
};
const isGoodSymbol = once(isSymbolData);
const isGoodFont = once(isFontData);

const isMove = v => isObject(v) && Object.keys(v).length > 0 && onlyKeys(v, VIEWS)
  && Object.values(v).every(at => Array.isArray(at) && at.length === 2 && at.every(n => between(n, -LIMITS.move, LIMITS.move)));

/* מחזיר הודעת שגיאה, או טקסט ריק אם הערך תקין */
function valueError(rule, v) {
  if (rule.type === 'color') return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? '' : 'צריך צבע בפורמט ‎#RRGGBB';
  if (rule.type === 'range') return between(v, rule.min, rule.max) ? '' : `צריך מספר בין ${rule.min} ל-${rule.max}`;
  if (rule.type === 'pixels') return Number.isFinite(v) && v >= rule.least ? '' : 'צריך מספר בפיקסלים' + (rule.least === 0 ? ', 0 או יותר' : '');
  if (rule.type === 'move') return isMove(v) ? '' : 'צריך מקום בפיקסלים, למשל {wide: [10, -20]}';
  if (rule.type === 'font') return isFontId(v) || isSiteFont(v) || (typeof v === 'string' && has(FONTS, v)) ? '' : 'גופן לא מוכר';
  return rule.options.some(([option]) => option === v) ? '' : 'צריך אחד מאלה: ' + rule.options.map(o => o[0]).join(', ');
}

/* בודק אובייקט של מאפייני עיצוב. special: שדות שנבדקים במקום אחר. */
function checkProps(path, style, rules, add, special = []) {
  if (!isObject(style)) return add(path, 'צריך להיות אובייקט');
  for (const [prop, value] of Object.entries(style)) {
    if (special.includes(prop)) continue;
    const message = has(rules, prop) ? valueError(rules[prop], value) : UNKNOWN;
    if (message) add(path + '.' + prop, message);
  }
}

function checkVars(vars, add) {
  if (!isObject(vars)) return add('vars', 'צריך להיות אובייקט');
  for (const [name, value] of Object.entries(vars)) {
    if (!isVarName(name)) add('vars.' + name, 'שם משתנה לא תקין');
    else if (!isVarValue(value)) add('vars.' + name, 'צריך צבע בפורמט ‎#RRGGBB, או שלשת HSL');
  }
}

/* סוג שכבר לא מוגדר ב-site.config.json לא נחשב שגיאה. הוא פשוט לא נכנס ל-CSS. */
function checkParts(parts, add) {
  if (!isObject(parts)) return add('parts', 'צריך להיות אובייקט');
  for (const [key, style] of Object.entries(parts)) checkProps('parts.' + key, style, PART_PROPS, add);
}

function checkAreas(areas, add) {
  if (!isObject(areas)) return add('areas', 'צריך להיות אובייקט');
  for (const [at, style] of Object.entries(areas)) {
    if (!isPath(at)) { add('areas.' + at, 'לא מוכר'); continue; }
    checkProps('areas.' + at, style, AREA_PROPS, add, ['symbol']);
    if (isObject(style) && has(style, 'symbol') && !isSymbolId(style.symbol)) add(`areas.${at}.symbol`, 'סמל לא מוכר');
  }
}

/* טקסט ערוך: at הוא המקום, text הוא המקור, runs הם הקטעים החדשים עם העיצוב של כל אחד */
function checkTexts(texts, add) {
  if (!Array.isArray(texts)) return add('texts', 'צריך להיות רשימה');
  const seen = new Set();
  texts.forEach((entry, i) => {
    const path = 'texts.' + i;
    const message = textError(entry, seen);
    if (message) return add(path, message);
    seen.add(entry.at + '|' + entry.text);
    entry.runs.forEach((run, j) => checkRun(`${path}.runs.${j}`, run, add));
  });
}
function textError(entry, seen) {
  if (!isObject(entry) || !onlyKeys(entry, ['at', 'text', 'runs'])) return 'שדה לא מוכר';
  const {at, text, runs} = entry;
  if (!isPath(at) || typeof text !== 'string' || !text.trim() || text.length > LIMITS.textLength) return 'מקום או טקסט מקור לא תקינים';
  if (seen.has(at + '|' + text)) return 'אותו טקסט מופיע פעמיים';
  if (!Array.isArray(runs) || runs.length > LIMITS.textLength || !runs.every(r => isObject(r) && typeof r.t === 'string')) return 'קטעים לא תקינים';
  const written = runs.map(r => r.t).join('');
  if (written.length > LIMITS.textLength) return 'הטקסט ארוך מדי';
  if (countSlots(written) !== countSlots(text)) return `המספרים המתעדכנים (${SLOT}) חייבים להישאר בטקסט`;
  return '';
}

/* say הוא טקסט קבוע שנכתב במקום נתון. digits הוא עיצוב לתו אחד בתוך נתון: ‎-1 הוא האחרון, 0 הוא הראשון. */
function checkRun(path, run, add) {
  checkProps(path, run, MARK_PROPS, add, ['t', 'digits', 'say']);
  const isData = run.t === SLOT;
  if (has(run, 'say') && !(isData && isSay(run.say))) add(path + '.say', 'אפשרי רק במקום נתון');
  if (!has(run, 'digits')) return;
  if (!isData || !isObject(run.digits)) return add(path + '.digits', 'אפשרי רק למספר מתעדכן');
  for (const [key, style] of Object.entries(run.digits)) {
    const at = `${path}.digits.${key}`;
    if (!/^(-[1-9]\d?|\d{1,2})$/.test(key)) { add(at, 'מקום לא תקין'); continue; }
    checkProps(at, style, MARK_PROPS, add, ['say']);
    if (isObject(style) && has(style, 'say') && !isSay(style.say)) add(at + '.say', 'טקסט לא תקין');
  }
}
const isSay = v => typeof v === 'string' && v.length <= LIMITS.sayLength && !v.includes(SLOT);

/* טקסט או סמל שנוסף: באיזה אזור (at), כמה אחוזים מימין (x) וכמה פיקסלים מלמעלה (y).
   flow: בסוף האזור. pic: התמונה שהתוספת מופיעה איתה, בתחנה של כמה תמונות. לסמל יש גם sym, המזהה שלו בסל, ו-w, הרוחב. */
function checkAdds(adds, add) {
  if (!Array.isArray(adds) || adds.length > LIMITS.adds) return add('adds', `צריך להיות רשימה, עד ${LIMITS.adds} תוספות`);
  const seen = new Set();
  adds.forEach((entry, i) => {
    if (isAdd(entry) && !seen.has(entry.id)) seen.add(entry.id);
    else add('adds.' + i, 'תוספת לא תקינה');
  });
}
function isAdd(entry) {
  if (!isObject(entry) || !onlyKeys(entry, ['id', 'at', 'x', 'y', 'flow', 'sym', 'w', 'pic'])) return false;
  if (!isAddId(entry.id) || !isPath(entry.at)) return false;
  if (!between(entry.x, 0, LIMITS.addX) || !between(entry.y, 0, LIMITS.addY)) return false;
  if (has(entry, 'flow') && entry.flow !== true) return false;
  if (has(entry, 'pic') && !(typeof entry.pic === 'string' && /^\w{1,40}$/.test(entry.pic))) return false;
  return has(entry, 'sym') ? isSymbolId(entry.sym) && between(entry.w, ...LIMITS.symbolWidth) : !has(entry, 'w');
}

/* סל הסמלים. סמל מוצג תמיד כתמונה, ולכן קוד שמסתתר בקובץ SVG לא רץ. */
function checkSymbols(symbols, add) {
  if (!Array.isArray(symbols) || symbols.length > LIMITS.symbols) return add('symbols', `צריך להיות רשימה, עד ${LIMITS.symbols} סמלים`);
  const seen = new Set();
  let size = 0;
  symbols.forEach((entry, i) => {
    if (!isSymbol(entry) || seen.has(entry.id)) return add('symbols.' + i, 'סמל לא תקין או גדול מדי');
    seen.add(entry.id);
    size += entry.data.length;
  });
  if (size > LIMITS.allSymbolData) add('symbols', 'הסל מלא. מוחקים סמלים שלא בשימוש, או מעלים קבצים קטנים יותר.');
}
const isSymbol = entry => isObject(entry) && onlyKeys(entry, ['id', 'name', 'data']) && isSymbolId(entry.id)
  && typeof entry.name === 'string' && entry.name.length <= LIMITS.symbolName && isGoodSymbol(entry.data);

/* גופנים שהועלו: שם, וקובץ לכל עובי */
function checkFonts(fonts, add) {
  if (!Array.isArray(fonts) || fonts.length > LIMITS.fonts) return add('fonts', `צריך להיות רשימה, עד ${LIMITS.fonts} גופנים`);
  const seen = new Set();
  let size = 0;
  fonts.forEach((entry, i) => {
    if (!isFont(entry) || seen.has(entry.id)) return add('fonts.' + i, 'גופן לא תקין או גדול מדי');
    seen.add(entry.id);
    for (const file of entry.files) size += file.data.length;
  });
  if (size > LIMITS.allFontData) add('fonts', 'אין מקום לעוד גופנים. מוחקים גופנים או עוביים שלא בשימוש, או מעלים קובצי WOFF2, שהם קטנים יותר.');
}
function isFont(entry) {
  if (!isObject(entry) || !onlyKeys(entry, ['id', 'name', 'files']) || !isFontId(entry.id)) return false;
  if (typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > LIMITS.fontName) return false;
  if (!Array.isArray(entry.files) || !entry.files.length) return false;
  if (new Set(entry.files.map(file => file && file.weight)).size !== entry.files.length) return false;
  return entry.files.every(file => isObject(file) && onlyKeys(file, ['weight', 'data']) && isFontWeight(file.weight) && isGoodFont(file.data));
}

const CHECKS = {vars: checkVars, parts: checkParts, areas: checkAreas, texts: checkTexts, adds: checkAdds, symbols: checkSymbols, fonts: checkFonts};

/* שגיאות מבנה וערכים. עיצוב חלקי תקין: מה שחסר מקבל ברירת מחדל. */
function errors(theme) {
  if (!isObject(theme)) return [{path: '', message: 'העיצוב צריך להיות אובייקט'}];
  const found = [];
  const add = (path, message) => { found.push({path, message}); };
  for (const [group, value] of Object.entries(theme)) {
    if (group === 'version') { if (value !== VERSION) add('version', 'גרסה לא נתמכת'); }
    else if (has(CHECKS, group)) CHECKS[group](value, add);
    else add(group, UNKNOWN);
  }
  return found;
}

/* ---- ניגודיות ---- */

function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}
export function validate(theme) {
  const found = errors(theme);
  return {ok: !found.length, errors: found};
}

/* זורק DesignError אם יש שגיאות */
export function assertValid(theme) {
  const e = errors(theme);
  if (e.length) throw designError(e);
}
export function designError(details) {
  const error = new Error(details.map(d => (d.path ? d.path + ': ' : '') + d.message).join('\n'));
  return Object.assign(error, {name: 'DesignError', details});
}
