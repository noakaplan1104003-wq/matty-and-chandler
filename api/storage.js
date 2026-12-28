/* שמירת העיצוב במסד הנתונים. מסמך אחד מוגבל ל-256KB, ולכן קובצי הגופנים והסמלים נשמרים בנפרד,
   בחלקים, תחת design/full/files. במסמך עצמו נשארת הפניה: file:<מזהה>:<מספר החלקים>.
   עיצוב ישן, שהקבצים בתוכו, נטען כרגיל ועובר לצורה הזו בשמירה הבאה. */
const DOC = 'design/full';
const FILES = DOC + '/files/';
const PART = 200000;    /* תווים בכל חלק */
const SMALL = 2000;     /* קובץ קטן נשאר במסמך */
const LIMIT = 250000;   /* מעט פחות מהמגבלה של מסמך */
const REF = /^file:([0-9a-f]{32}):(\d{1,3})$/;

/* המסמך כמו שנטען או נשמר לאחרונה בלשונית הזו, בסדר שדות קבוע. כך יודעים אם בינתיים נשמר משהו אחר. */
let known = null;
const sorted = v => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map(key => [key, sorted(v[key])])) : v;
const textOf = snap => snap.exists ? JSON.stringify(sorted(snap.data())) : '';

const refs = new Map();  /* קבצים שכבר נמצאים במסד: התוכן אל ההפניה */

async function refOf(data) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
  const id = [...new Uint8Array(hash)].slice(0, 16).map(byte => byte.toString(16).padStart(2, '0')).join('');
  return `file:${id}:${Math.ceil(data.length / PART)}`;
}
const pathsOf = ref => {
  const [, id, count] = ref.match(REF);
  return Array.from({length: Number(count)}, (_, i) => `${FILES}${id}-${i}`);
};

async function readFile(db, ref) {
  const parts = await Promise.all(pathsOf(ref).map(path => db.doc(path).get()));
  if (!parts.every(part => part.exists)) throw new TypeError('קובץ של גופן או תמונה לא נטען. כדאי לרענן את הדף.');
  const data = parts.map(part => part.data().data).join('');
  refs.set(data, ref);
  return data;
}

/* מחליף את data בכל קובץ. change מקבל את התוכן ומחזיר חדש. */
async function mapFiles(theme, change) {
  const fonts = await Promise.all((theme.fonts || []).map(async font =>
    ({...font, files: await Promise.all(font.files.map(async file => ({...file, data: await change(file.data)})))})));
  const symbols = await Promise.all((theme.symbols || []).map(async symbol => ({...symbol, data: await change(symbol.data)})));
  return {...theme, fonts, symbols};
}

/* מחזיר את העיצוב השלם, או null אם עוד לא נשמר כלום. keep: אילו גופנים לטעון. */
export async function loadDesign(db, keep = () => true) {
  const snap = await db.doc(DOC).get();
  known = textOf(snap);
  if (!snap.exists) return null;
  const theme = snap.data();
  return mapFiles({...theme, fonts: (theme.fonts || []).filter(font => keep(font, theme))}, data => REF.test(data) ? readFile(db, data) : data);
}

/* קודם הקבצים ואז המסמך, כדי שלא תהיה הפניה לקובץ שעוד לא נשמר.
   אם בינתיים נשמר עיצוב אחר, למשל מלשונית אחרת, נזרקת שגיאה עם changed ולא נדרס כלום. force: לשמור בכל זאת. */
export async function saveDesign(db, theme, force = false) {
  if (!force && known !== null && textOf(await db.doc(DOC).get()) !== known) {
    throw Object.assign(new TypeError('לא נשמר, כי בינתיים נשמרה גרסה אחרת.'), {changed: true});
  }
  const files = new Map();
  const small = await mapFiles(theme, async data => {
    if (data.length <= SMALL) return data;
    const ref = refs.get(data) || await refOf(data);
    if (!refs.has(data)) files.set(ref, data);
    return ref;
  });
  const body = JSON.parse(JSON.stringify(small));
  if (new TextEncoder().encode(JSON.stringify(body)).length > LIMIT) throw new TypeError('העיצוב גדול מדי לשמירה. כדאי למחוק טקסטים שלא בשימוש.');
  for (const [ref, data] of files) {
    for (const [i, path] of pathsOf(ref).entries()) await db.doc(path).set({data: data.slice(i * PART, (i + 1) * PART)});
    refs.set(data, ref);
  }
  await db.doc(DOC).set(body);
  known = JSON.stringify(sorted(body));
}
