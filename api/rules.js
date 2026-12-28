/* הכללים: מה אפשר לשנות, ובאיזה טווח. מה שלא מופיע כאן נדחה.
   העיצוב עצמו נשמר ב-saved/design.json, ומה ששייך לאתר מסוים מוגדר ב-site.config.json. */

export const VERSION = 1;
export const STYLE_ID = 'dsn-design';
export const MIN_CONTRAST = 4.5;

/* החלקים של אובייקט העיצוב */
export const GROUPS = ['vars', 'parts', 'texts', 'areas', 'adds', 'symbols', 'fonts'];

/* ---- מה ששייך לאתר עצמו. מגיע מ-site.config.json דרך configure ---- */

export const settings = {
  phone: 768,   /* עד איזה רוחב זה טלפון, בפיקסלים */
  data: '',     /* סלקטור של תוכן שהאתר ממלא לבד, כמו שם של משתמש. כל הטקסט בו נחשב נתון. */
  fixed: false, /* אתר שכל המספרים בו קבועים: מספר נערך כמו כל טקסט, ספרה אחר ספרה */
  lists: '',    /* סלקטור של שורות שנוצרות מנתונים. עיצוב של אחת חל על כולן. */
  shared: 'header,nav,footer',  /* חלקים שמופיעים בכל העמודים. שינוי בהם חל בכולם. */
  pages: []     /* כתובות שמתנהגות כעמוד אחד, למשל "/product/*" */
};

/* ---- סוגי שדות. css מחזיר זוגות של שם וערך ---- */

const px = v => v + 'px';
const color = (label, def, ...names) => ({type: 'color', label, def, css: v => names.map(name => [name, v])});
const range = (label, def, min, max, step, name, format = String) =>
  ({type: 'range', label, def, min, max, step, css: v => [[name, format(v)]]});
const choice = (label, def, options, name, format = String) =>
  ({type: 'choice', label, def, options, css: v => [[name, format(v)]]});

/* ריווח בפיקסלים. min ו-max הם הקצוות של המחוון בלבד: בשדה אפשר להקליד כל מספר.
   least: המספר הקטן ביותר שיש לו משמעות, אם יש כזה. */
const pixels = (label, min, max, step, name, least = -Infinity) =>
  ({...range(label, null, min, max, step, name, px), type: 'pixels', least});

const WEIGHTS = [[300, 'דק'], [400, 'רגיל'], [600, 'מודגש'], [700, 'כבד']];
/* ---- גופנים ---- */

/* query: מה מבקשים מגוגל. לאתר נטענים רק הגופנים שהשתמשו בהם. */
const font = (name, css, query = '') => ({name, css, query});
const google = (name, weights = '', serif = false) => font(
  name,
  `"${name}",` + (serif ? '"Times New Roman",serif' : 'Arial,sans-serif'),
  name.replace(/ /g, '+') + (weights && ':wght@' + weights)
);
const FOUR = '300;400;600;700';
const TWO = '400;700';

export const FONTS = {
  opensans: google('Open Sans', FOUR),
  heebo: google('Heebo', FOUR),
  assistant: google('Assistant', FOUR),
  rubik: google('Rubik', FOUR),
  alef: google('Alef', TWO),
  varela: google('Varela Round'),
  secular: google('Secular One'),
  suez: google('Suez One', '', true),
  frank: google('Frank Ruhl Libre', FOUR, true),
  david: google('David Libre', TWO, true),
  notoserif: google('Noto Serif Hebrew', FOUR, true),
  bellefair: google('Bellefair', '', true),
  amatic: google('Amatic SC', TWO),
  caveat: font('Caveat', '"Caveat",cursive', 'Caveat'),
  cousine: font('Cousine', '"Cousine","Courier New",monospace', 'Cousine:wght@' + TWO),
  arial: font('Arial', 'Arial,sans-serif'),
  times: font('Times', '"Times New Roman",Times,serif')
};

/* גופן שהועלה: מזהה כמו font-1. השם שלו ב-CSS נגזר מהמזהה, ולא מהשם שמוצג. */
export const isFontId = v => typeof v === 'string' && /^font-\d{1,4}$/.test(v);
/* גופן שהאתר כבר טוען בעצמו: site: ואחריו השם שלו */
export const isSiteFont = v => typeof v === 'string' && /^site:[\p{L}\p{N} _.-]{1,60}$/u.test(v);
export function fontCSS(key) {
  if (isFontId(key)) return `"dsn-${key}",Arial,sans-serif`;
  return isSiteFont(key) ? `"${key.slice(5)}",Arial,sans-serif` : FONTS[key].css;
}
const fontChoice = (label, def, name) => ({type: 'font', label, def, css: v => [[name, fontCSS(v)]]});

/* הגופנים לבחירה. siteFonts: השמות של גופנים שהאתר טוען. */
export const fontList = (theme, siteFonts = []) => [
  ...theme.fonts.map(({id, name}) => ({key: id, name, css: fontCSS(id)})),
  ...siteFonts.map(name => ({key: 'site:' + name, name: name + ' (מהאתר)', css: fontCSS('site:' + name)})),
  ...Object.entries(FONTS).map(([key, {name, css}]) => ({key, name, css}))
];

/* סוגי הקבצים. start: איך קובץ אמיתי מהסוג הזה מתחיל, ב-base64. format: השם שלו ב-CSS. */
export const FONT_FILES = {
  woff2: {start: 'd09GMg', format: 'woff2'},
  woff: {start: 'd09GRg', format: 'woff'},
  ttf: {start: 'AAEAAA', format: 'truetype'},
  otf: {start: 'T1RUTw', format: 'opentype'}
};

export function fontsURL(keys = Object.keys(FONTS)) {
  const families = keys.filter(k => FONTS[k].query).map(k => 'family=' + FONTS[k].query);
  return 'https://fonts.googleapis.com/css2?' + families.join('&') + '&display=swap';
}

/* ---- ריווחים ---- */

/* leading הוא המרחק משורה לשורה, כולל גובה האותיות. שני האחרים נוספים לרווח הרגיל, ו-0 הוא הרגיל. */
const SPACING = {
  leading: pixels('ריווח שורות', 8, 160, 1, 'line-height', 0),
  words: pixels('ריווח מילים', -5, 40, 0.5, 'word-spacing'),
  spacing: pixels('ריווח אותיות', -3, 20, 0.5, 'letter-spacing')
};

/* ---- משתני הצבע של האתר ---- */

/* המשתנים מזוהים לבד מה-CSS של האתר (--primary וכדומה). הערך הוא צבע, או שלשת HSL כמו "222 47% 11%". */
export const isVarName = v => typeof v === 'string' && /^--[\w-]{1,60}$/.test(v);
export const isHSL = v => typeof v === 'string' && /^\d{1,3}(\.\d+)?(deg)? \d{1,3}(\.\d+)?% \d{1,3}(\.\d+)?%$/.test(v);
export const isVarValue = v => typeof v === 'string' && (/^#[0-9a-f]{6}$/i.test(v) || isHSL(v));

/* ---- עיצוב לפי סוג, לכל האתר ---- */

/* הסדר חשוב: הכללי לפני הספציפי. האתר יכול להוסיף סוגים, או להסתיר סוג עם null, ב-site.config.json. */
const TEXT = ['font', 'color', 'scale', 'weight', 'leading', 'words', 'spacing'];
const part = (label, sel, props = TEXT) => ({label, sel, props});
export const PARTS = {
  site: part('כל האתר', 'body', ['font', 'color', 'background']),
  headings: part('כל הכותרות', 'h1,h2,h3,h4,h5,h6'),
  h1: part('כותרות ראשיות (h1)', 'h1'),
  h2: part('כותרות משנה (h2)', 'h2'),
  h3: part('כותרות קטנות (h3)', 'h3'),
  paragraphs: part('פסקאות', 'p'),
  links: part('קישורים', 'a', ['font', 'color', 'weight']),
  buttons: part('כפתורים', 'button,[role=button],input[type=submit]', ['font', 'color', 'background', 'radius', 'scale', 'weight']),
  fields: part('שדות של טפסים', 'input:not([type=submit],[type=button],[type=checkbox],[type=radio]),select,textarea', ['font', 'color', 'background', 'radius']),
  menu: part('התפריט', 'nav a'),
  footer: part('החלק התחתון', 'footer', ['font', 'color', 'background'])
};

export const PART_PROPS = {
  font: fontChoice('גופן', null, 'font-family'),
  color: color('צבע', null, 'color'),
  background: color('רקע', null, 'background'),
  radius: range('פינות', 0, 0, 60, 1, 'border-radius', px),
  scale: range('גודל', 1, 0.7, 1.5, 0.05, 'zoom'),
  weight: choice('עובי', null, WEIGHTS, 'font-weight'),
  ...SPACING
};

/* נקרא פעם אחת בפתיחה, גם בדפדפן וגם ב-Node */
export function configure(config = {}) {
  if (typeof config !== 'object') throw new Error('ההגדרות צריכות להיות אובייקט');
  for (const key of Object.keys(settings)) if (config[key] !== undefined) settings[key] = config[key];
  for (const [key, value] of Object.entries(config.parts || {})) {
    if (value === null) delete PARTS[key];
    else PARTS[key] = part(value.label || key, value.sel, value.props);
  }
}

/* ---- עיצוב של מה שסומן בתצוגה ---- */

/* כמה פיקסלים זז ממקומו: ימינה ולמטה. נשמר בנפרד למסך רחב ולטלפון, כי הסדר בעמוד שונה בהם. */
export const phoneQuery = () => `(max-width:${settings.phone}px)`;
export const VIEWS = ['wide', 'phone'];
const move = {type: 'move', label: 'הזזה', def: null};

/* לאותיות. גודל משתנה כמו זכוכית מגדלת: המקום בעמוד נשאר קבוע ושום דבר לא זז. */
export const MARK_PROPS = {
  font: fontChoice('גופן', null, 'font-family'),
  color: color('צבע', null, 'color'),
  /* slide: קצות המחוון בלבד. בשדה שלידו אפשר להקליד כל מספר בין min ל-max */
  scale: {...range('גודל', 1, 0.3, 20, 0.01, 'scale'), slide: [0.3, 3]},
  weight: choice('עובי', null, WEIGHTS, 'font-weight'),
  slant: choice('סגנון', null, [['normal', 'ישר'], ['italic', 'נטוי']], 'font-style'),
  layer: choice('שכבה', 'above', [['above', 'מעל מה שלידו'], ['below', 'מתחת למה שלידו']], 'z-index', v => v === 'below' ? '-1;position:relative' : 'auto'),
  move
};

/* לפסקה שלמה, לא לאות */
export const PARA_PROPS = {
  align: choice('יישור', null, [['right', 'לימין'], ['center', 'למרכז'], ['left', 'לשמאל']], 'text-align'),
  ...SPACING
};

/* לרכיב שלם. האחרונים נרשמים לבד, ואין להם שדה במסך:
   grow נותן לכותרת קצרה את רוחב השורה, כדי שיהיה לה לאן להתיישר. inline מאפשר לשנות גודל או מקום של רכיב שיושב בתוך שורה.
   lift מעלה רכיב שזז מעל מה שהוא הגיע אליו.
   hold מחזיר את האות הראשונה למקום אחרי ריווח אותיות. בטקסט מימין לשמאל הדפדפן מוסיף את הריווח גם לפניה.
   isolate משאיר טקסט ש"מתחת" מעל הרקע של התיבה שלו. */
export const AREA_PROPS = {
  ...MARK_PROPS,
  ...PARA_PROPS,
  background: color('רקע', null, 'background'),
  radius: range('פינות', 0, 0, 60, 1, 'border-radius', px),
  grow: choice('רוחב מלא', null, [[true, 'כן']], 'flex-grow', () => '1'),
  inline: choice('בתוך שורה', null, [[true, 'כן']], 'display', () => 'inline-block'),
  lift: choice('מעל השאר', null, [[true, 'כן']], 'position', () => 'relative'),
  hold: choice('האות הראשונה', null, [['margin', 'שוליים'], ['indent', 'הזחה']], ''),
  isolate: choice('שכבה נפרדת', null, [[true, 'כן']], 'isolation', () => 'isolate')
};

/* מה שלא מחפשים בו טקסט */
export const NO_TEXT = 'dsn-t,script,style,noscript,template,option,textarea,svg,title';

/* ---- טקסטים, תוספות וסמלים ---- */

/* משפט עם מספר שמתעדכן נשמר כתבנית: "מתוך ▯ ברשימה". המספר עצמו נכנס בכל פעם מחדש. */
export const SLOT = '\u25af';
export const NUM = /₪?\d+(?:[.,:/]\d+)*%?/g;
/* הנוסח ההתחלתי של טקסט שנוסף. מה שכותבים במקומו נשמר ב-texts, כמו כל טקסט. */
export const NEW_TEXT = 'טקסט חדש';
/* טקסט שנמחק כולו. נתון נמחק כשכתוב במקומו כלום. */
export const isErased = entry => entry.runs.every(({t, say}) => !(say ?? t).trim());

export const LIMITS = {
  textLength: 2000,
  sayLength: 200,
  move: 20000,
  adds: 200,
  addX: 95,
  addY: 20000,
  symbolWidth: [8, 1200],
  symbols: 60,
  symbolName: 80,
  symbolData: 1500000,
  allSymbolData: 8000000,
  fonts: 20,
  fontName: 60,
  fontData: 1000000,
  allFontData: 6000000
};

/* מקום בדף, במבנה סגור: רק שמות, מחלקות ומספר סידורי. כך אי אפשר להכניס דרכו CSS אחר. */
const NTH = String.raw`(?::nth-of-type\(\d{1,3}\))?`;
const CLASSES = String.raw`(?:\.[\w-]+)*`;
/* data-edit="שם" הוא מזהה קבוע שאפשר להוסיף לקוד של האתר, במקום מחלקות שמתחלפות */
const EDIT = String.raw`\[data-edit="[\w-]+"\]`;
/* השינוי שייך לעמוד אחד. בלי זה הוא חל בכל העמודים. */
const PAGE = String.raw`html\[data-dsn-page="[\w\-./~%*]+"\]`;
const PATH = new RegExp(String.raw`^(?:${PAGE} )?(?:#[a-zA-Z_][\w-]*|${EDIT}|[a-z][\w-]*)${CLASSES}${NTH}(?: > (?:${EDIT}|[a-z][\w-]*${CLASSES}${NTH}))*$`);
export const isPath = v => typeof v === 'string' && v.length <= 2000 && PATH.test(v);
export const pagePrefix = page => `html[data-dsn-page="${page}"] `;
export const isAddId = v => typeof v === 'string' && /^dsn-add-\d{1,4}$/.test(v);
export const isSymbolId = v => typeof v === 'string' && /^sym-\d{1,4}$/.test(v);
export const isSymbolData = v => typeof v === 'string' && v.length <= LIMITS.symbolData
  && /^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/.test(v);
/* מספר אחד לעובי, או "100 900" לקובץ שיש בו את כל העוביים */
export const isFontWeight = v => v === '100 900' || (Number.isInteger(v) && v >= 100 && v <= 900 && v % 100 === 0);
export function isFontData(v) {
  if (typeof v !== 'string' || v.length > LIMITS.fontData) return false;
  const [, type, data] = v.match(/^data:font\/(woff2|woff|ttf|otf);base64,([A-Za-z0-9+/]+={0,2})$/) || [];
  return !!type && data.startsWith(FONT_FILES[type].start);
}
