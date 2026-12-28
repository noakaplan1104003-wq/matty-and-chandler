/* תחנה היא כמה תמונות שמתחלפות באותו מקום. טקסט שנוסף לתחנה שייך לתמונה אחת (pic), ומופיע ונעלם יחד איתה. */

/* לפי סדר ההופעה */
const PICTURES = {
  seq: ['sqExt', 'sqHall', 'sqDoor'],
  seq2: ['c2Ext', 'c2Sofa', 'c2Mug'],
  ...Object.fromEntries([6, 8, 10, 11, 13, 14, 15, 16, 19].map(n => ['seq' + n, ['a', 'b', 'c'].map(letter => `s${n}${letter}`)]))
};
const STATIONS = Object.keys(PICTURES).map(id => '#' + id).join(',');

const opacity = node => { const value = parseFloat(node.style.opacity); return Number.isNaN(value) ? 1 : value; };
/* בתחנה הראשונה התמונה מבחוץ לא נעלמת, אלא גדלה עד שנכנסים דרך החלון. הזכוכית נעלמת כשהמסדרון מופיע, כמו השנה 1994. */
const outside = doc => { const glass = doc.getElementById('sqGlass'); return glass ? opacity(glass) : 1; };

/* כמה רואים עכשיו כל תמונה, מ-0 עד 1. תמונה מאוחרת מכסה את אלה שלפניה. */
function shares(station) {
  const nodes = PICTURES[station.id].map(id => station.ownerDocument.getElementById(id));
  if (nodes.some(node => !node)) return null;
  const seen = nodes.map(opacity);
  if (station.id === 'seq') {
    seen[0] = outside(station.ownerDocument);
    seen[1] = 1 - seen[0];
  }
  return Object.fromEntries(nodes.map((node, i) => [node.id, seen.slice(i + 1).reduce((left, over) => left * (1 - over), seen[i])]));
}

/* התמונה שרואים עכשיו בתחנה, או undefined אם host הוא לא תחנה */
export function pictureShown(host) {
  const seen = host && host.matches(STATIONS) && shares(host);
  return seen ? Object.keys(seen).reduce((best, id) => seen[id] > seen[best] ? id : best) : undefined;
}

/* ---- התאמה לחלון. תוספת נשמרת בפיקסלים של מסך בגובה 1080, ובחלון אחר היא זזה וגדלה יחד איתו, כמו השנים של האתר. ---- */

const HEIGHT = 1080;
const EDGE = 8;  /* המרווח מהצד, כשצריך להקטין כדי שלא ייחתך */

/* פי כמה החלון גבוה מ-1080. מחוץ לתחנה אין התאמה. */
export function heightRatio(host) {
  const ratio = host && host.matches(STATIONS) && host.clientHeight ? host.clientHeight / HEIGHT : 1;
  return Math.abs(ratio - 1) < 0.005 ? 1 : ratio;  /* המסגרת של התצוגה בעורך */
}

function fitToWindow(node, station, ratio) {
  const box = node.getBoundingClientRect();
  if (!box.width) return;
  const now = parseFloat(node.style.scale) || 1;
  /* האותיות עצמן: טקסט שהוגדל יוצא משני הצדדים של התיבה שלו */
  const range = node.ownerDocument.createRange();
  range.selectNodeContents(node);
  const marks = [box, ...range.getClientRects()].filter(mark => mark.width);
  const toLeft = (box.right - Math.min(...marks.map(mark => mark.left))) / now;
  const toRight = (Math.max(...marks.map(mark => mark.right)) - box.right) / now;
  const {left, right, width} = station.getBoundingClientRect();
  /* חלון צר: קטן עוד קצת, אבל לא יותר מהיחס של הרוחב */
  const fits = Math.min((box.right - left - EDGE) / toLeft, toRight > 0 ? (right - box.right - EDGE) / toRight : Infinity);
  const scale = Math.max(Math.min(ratio, fits), Math.min(ratio, width / 1920));
  node.style.transformOrigin = '100% 0';
  node.style.scale = ratio === 1 && width > 1900 ? '' : scale.toFixed(4);
  node.style.top = node.dataset.y * ratio + 'px';
}

/* מחזיר פונקציה שעוצרת. טקסט בלי תמונה, מלפני שהיה קישור, שייך לתמונה הראשונה. */
export function followPictures(doc) {
  const view = doc.defaultView;
  if (!doc.querySelector(STATIONS)) return () => {};
  let frame = 0;
  (function follow() {
    frame = view.requestAnimationFrame(follow);
    for (const station of doc.querySelectorAll(STATIONS)) {
      const added = station.classList.contains('on') ? station.querySelectorAll(':scope > dsn-add') : [];
      const seen = added.length && shares(station);
      if (!seen) continue;
      const ratio = heightRatio(station);
      for (const node of added) {
        node.style.opacity = (seen[node.dataset.pic] ?? seen[PICTURES[station.id][0]]).toFixed(3);
        if (node.dataset.y) fitToWindow(node, station, ratio);
      }
    }
  })();
  return () => view.cancelAnimationFrame(frame);
}
