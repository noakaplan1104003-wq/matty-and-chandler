/* הופך עיצוב למה שהאתר טוען: CSS, וסקריפט קטן שמחליף טקסטים וציורים. */
import {
  AREA_PROPS, FONTS, FONT_FILES, NEW_TEXT, NO_TEXT, NUM, PART_PROPS, PARTS, SLOT, VIEWS, fontCSS, fontsURL, isErased, phoneQuery, settings
} from './rules.js';
import {fill, has, stylesOf} from './theme.js';
import {assertValid} from './validate.js';
import {pageOf, pageRuntime} from './page-runtime.js';
import {followPictures} from './station-pictures.js';

/* מוסיף עדיפות, כדי שהעיצוב ינצח את ה-CSS של האתר גם כשהוא משתמש במזהים */
const STRONG = ':not(#_):not(#_)';
const SITE = ':root' + STRONG;
const scoped = at => at.startsWith('html[') ? at.replace('] ', ']' + STRONG + ' ') : `${SITE} ${at}`;

const runtimeRules = () => ({slot: SLOT, num: NUM.source, skip: NO_TEXT, data: settings.data, pages: settings.pages});

const declarations = (style, rules) => Object.keys(style).map(prop => rules[prop].css(style[prop])[0].join(':')).join(';');
const inView = (view, rule) => `@media ${view === 'phone' ? '' : 'not all and '}${phoneQuery()}{${rule}}`;
const usesBelow = style => style.layer === 'below';

/* ---- גופנים ---- */

export function usedFonts(theme) {
  const styles = [...Object.values(theme.parts), ...Object.values(theme.areas), ...theme.texts.flatMap(entry => entry.runs.flatMap(stylesOf))];
  return new Set(styles.map(style => style.font));
}
const googleFonts = used => Object.keys(FONTS).filter(key => used.has(key) && FONTS[key].query);

/* הגופנים שהועלו. fileOf: מה לכתוב במקום הקובץ עצמו, למשל כתובת. */
export function fontFaces(fonts, fileOf = data => data) {
  return fonts.flatMap(({id, name, files}) => files.map(({weight, data}) => {
    /* קובץ שכבר נטוי מוצהר ככזה, כדי שהדפדפן לא יטה אותו פעם נוספת */
    const slant = /italic|oblique|נטוי/i.test(name) ? 'font-style:italic;' : '';
    const {format} = FONT_FILES[data.slice(10, data.indexOf(';'))];
    return `@font-face{font-family:"dsn-${id}";font-weight:${weight};${slant}font-display:swap;src:url("${fileOf(data)}") format("${format}")}`;
  }));
}

/* ---- כללים ---- */

function varRules({vars}) {
  const css = Object.entries(vars).map(([name, value]) => `${name}:${value}`).join(';');
  return css ? [`${SITE},${SITE} body{${css}}`] : [];
}
function partRules(theme) {
  return Object.entries(PARTS).filter(([key]) => theme.parts[key])
    .map(([key, {sel}]) => `${SITE} :is(${sel}){${declarations(theme.parts[key], PART_PROPS)}}`);
}

const HOLD = {margin: 'margin-right', indent: 'text-indent'};
function areaRules(theme) {
  const rules = [];
  for (const [at, {symbol, move = {}, lift, hold, ...rest}] of Object.entries(theme.areas)) {
    const css = declarations(rest, AREA_PROPS);
    for (const [view, [x, y]] of Object.entries(move)) {
      rules.push(inView(view, `${scoped(at)}{translate:${x}px ${y}px${lift ? ';position:relative;z-index:1' : ''}}`));
    }
    if (css) rules.push(`${scoped(at)}{${css}}`);
    if (hold && has(rest, 'spacing')) rules.push(`${scoped(at)}{${HOLD[hold]}:${-rest.spacing}px}`);
  }
  return rules;
}

const TEXT_RULES = () => [
  'dsn-t,dsn-r,dsn-s{text-decoration:inherit}',
  'dsn-r.dsn-num{direction:ltr;unicode-bidi:isolate}',
  'dsn-s{display:inline-block;text-indent:0;position:relative;z-index:1}',
  'dsn-s.dsn-under{z-index:-1}',
  '.dsn-ltr::before,.dsn-ltr::after{content:"\\200e"}',
  `${SITE} dsn-r[style*="--tc"]{color:var(--tc)}`,
  ...VIEWS.map(view => inView(view, `dsn-r[style*="--${view}-x"]{position:relative;z-index:var(--level,1);left:var(--${view}-x);top:var(--${view}-y)}`))
];
/* באתר עצמו תוספת לא חוסמת לחיצות על מה שמתחתיה. בתצוגה החיה צריך שאפשר יהיה לסמן אותה. */
const addRules = live => [
  `dsn-add{display:block;position:absolute;z-index:1;width:max-content;pointer-events:${live ? 'auto' : 'none'}}`,
  'dsn-add.dsn-flow{position:relative;width:auto;margin-top:12px}',
  'dsn-add>img{display:block;width:100%;height:auto;max-width:none}'
];

/* live: בתצוגה החיה כל הגופנים כבר נטענו, ולכן הם לא נכנסים ל-CSS */
export function toCSS(theme, {live = false, fileOf} = {}) {
  assertValid(theme);
  const full = fill(theme);
  const rules = [...varRules(full), ...partRules(full), ...areaRules(full)];
  if (full.texts.length) rules.push(...TEXT_RULES());
  if (full.adds.length) rules.push(...addRules(live));
  if (live) return rules.join('\n');
  const used = usedFonts(full);
  const google = googleFonts(used);
  return [
    ...google.length ? [`@import url("${fontsURL(google)}");`] : [],  /* import חייב להיות ראשון */
    ...fontFaces(full.fonts.filter(font => used.has(font.id)), fileOf),
    ...rules
  ].join('\n');
}

/* ---- הנתונים של pageRuntime ---- */

function runtimeRun(run) {
  const css = {};
  if (run.color) css['--tc'] = run.color;
  if (run.weight) css['font-weight'] = String(run.weight);
  if (run.slant) css['font-style'] = run.slant;
  if (run.font) css['font-family'] = fontCSS(run.font);
  for (const [view, [x, y]] of Object.entries(run.move || {})) Object.assign(css, {[`--${view}-x`]: x + 'px', [`--${view}-y`]: y + 'px'});
  if (run.move && usesBelow(run)) css['--level'] = 'auto';
  const out = {t: run.t, css};
  if (run.scale && run.scale !== 1) Object.assign(out, {scale: run.scale, under: usesBelow(run)});
  if (has(run, 'say')) out.say = run.say;
  if (run.digits) out.digits = Object.entries(run.digits).map(([key, style]) => [Number(key), key[0] === '-', runtimeRun(style)]);
  return out;
}

/* טקסט שנוסף ואחר כך נמחק כולו. בתצוגה החיה הוא נשאר, כדי שאפשר יהיה להמשיך לכתוב בו. */
const withoutErased = theme => {
  const erased = new Set(theme.texts.filter(isErased).map(entry => entry.at));
  return {...theme, adds: theme.adds.filter(add => add.sym || !erased.has('#' + add.id))};
};

/* רק סמלים שבשימוש נכנסים לאתר */
export function runtimeContent(theme, fileOf = data => data) {
  const swaps = Object.entries(theme.areas).filter(([, style]) => style.symbol).map(([at, style]) => ({at, sym: style.symbol}));
  const used = new Set([...swaps, ...theme.adds].map(item => item.sym));
  return {
    texts: theme.texts.map(({at, text, runs}) => ({at, text, runs: runs.map(runtimeRun)})),
    adds: theme.adds.map(add => add.sym ? add : {...add, text: NEW_TEXT}),
    swaps,
    symbols: Object.fromEntries(theme.symbols.filter(s => used.has(s.id)).map(s => [s.id, fileOf(s.data)]))
  };
}

export function startRuntime(doc, theme, nameOf) {
  const runtime = pageRuntime(doc, runtimeContent(theme), runtimeRules(), nameOf || (() => '/_f/*/site'));
  const unfollow = followPictures(doc);
  return {
    update: runtime.update,
    stop() {
      unfollow();
      runtime.stop();
    }
  };
}

/* הסקריפט שהאתר טוען.
   depth: בכמה תיקיות הקובץ עמוק מהשורש של האתר. כך הוא מזהה את העמוד גם כשהאתר יושב בתת-תיקייה.
   afterLoad: להתחיל רק אחרי שהאתר סיים לעלות. נחוץ ל-React ודומיו, שמשווים את הדף למה שהשרת שלח.
   הנתונים בקידוד \u, כדי שלא ייתפסו כ-HTML. */
export function toScript(theme, {fileOf, depth = 1, afterLoad = false} = {}) {
  assertValid(theme);
  const content = runtimeContent(withoutErased(fill(theme)), fileOf);
  const safe = v => JSON.stringify(v).replace(/[<>\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  return `(function(){
if(window.name==="site-designer")return;
var pageOf=${pageOf};
var pageRuntime=${pageRuntime};
var content=${safe(content)},rules=${safe(runtimeRules())};
var self=document.currentScript||document.querySelector("script[data-site-designer]");
var file=new URL(self&&self.src||"/",location.href);
var base=file.origin===location.origin||location.protocol==="file:"?file.pathname.split("/").slice(0,${-1 - depth}).join("/")+"/":"/";
for(var id in content.symbols)if(!/^data:/.test(content.symbols[id]))content.symbols[id]=new URL(content.symbols[id],file).href;
var name=function(path){return pageOf(path,base,rules.pages)};
document.documentElement.setAttribute("data-dsn-page",name(location.pathname));
var start=function(){window.siteDesign=pageRuntime(document,content,rules,name)};
${afterLoad ? 'var later=function(){setTimeout(start,50)};if(document.readyState==="complete")later();else addEventListener("load",later);'
    : 'if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();'}
})();`;
}

