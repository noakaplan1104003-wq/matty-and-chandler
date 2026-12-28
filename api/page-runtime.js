/* מה שרץ בתוך האתר: מחליף טקסטים, מוסיף טקסטים וסמלים, ומחליף ציורים.
   אתרים מציירים אזורים מחדש, ולכן הקוד עוקב אחרי הדף ומחיל את העיצוב שוב.

   הפונקציות עומדות בפני עצמן: output.js מעתיק את הקוד שלהן לתוך הסקריפט של האתר. אסור להן להשתמש במשהו מבחוץ. */

/* השם של העמוד: "/", "/about". index.html, הסיומת html. והלוכסן שבסוף לא נחשבים.
   base: איפה האתר מתחיל. pages: תבניות של עמודים שמתנהגים כעמוד אחד, כמו "/product/*". */
export function pageOf(pathname, base, pages) {
  const inside = pathname.startsWith(base) ? pathname.slice(base.length) : pathname.replace(/^\//, '');
  const page = '/' + inside.replace(/(^|\/)index\.html?$/, '$1').replace(/\.html?$/, '').replace(/\/+$/, '').replace(/[^\w\-./~%]/g, '_');
  const matches = pattern => new RegExp('^' + pattern.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]+') + '$').test(page);
  return pages.find(matches) || page;
}

/* content: {texts, adds, swaps, symbols}, כמו ש-runtimeContent ב-output.js מכין.
   rules:   {slot, num, skip, data}. nameOf: מכתובת לשם של עמוד. */
export function pageRuntime(doc, content, rules, nameOf) {
  const view = doc.defaultView;
  const numbers = new RegExp(rules.num, 'g');
  const ZERO_WIDTH = '\u200b';

  let byText = new Map();        /* נוסח מקורי: רשימת עריכות */
  let drawn = '';                /* התוספות וההחלפות שמצוירות עכשיו */
  const positioned = new Map();  /* אזור שקיבל position: הערך הקודם */
  const swapped = new Map();     /* ציור שהוחלף: מה היה בו */
  const hosts = new Map();       /* טקסט מקורי: {host, tail, raw} */
  const widths = new Map();      /* אזור עם טקסט מוגדל: הרוחב שבו נמדד, והטקסטים שבו */
  let page = '';

  const make = (tag, props = {}) => Object.assign(doc.createElement(tag), props);
  const setStyles = (node, css) => { for (const name in css) node.style.setProperty(name, css[name]); };
  const dropEmptyStyle = node => { if (!node.getAttribute('style')) node.removeAttribute('style'); };

  /* ---- טקסטים ---- */

  function findEdit(node, core) {
    const parent = node.parentElement;
    const lookup = text => (byText.get(text) || []).find(entry => parent.matches(entry.at));
    const isData = (rules.data && parent.closest(rules.data) && !parent.closest('dsn-add')) || !/\p{L}/u.test(core);
    /* קודם הנוסח המדויק: באתר עם מספרים קבועים גם מספר נשמר כטקסט רגיל */
    const exact = lookup(core);
    if (exact) return {entry: exact, values: []};
    if (isData) return {entry: lookup(rules.slot), values: [core]};
    return {entry: lookup(core.replace(numbers, rules.slot)), values: core.match(numbers) || []};
  }

  function replaceText(node) {
    const parent = node.parentElement;
    const raw = node.nodeValue;
    const core = raw.trim();
    if (!parent || !core || !byText.size || parent.closest(rules.skip)) return;
    const {entry, values} = findEdit(node, core);
    if (!entry) return;

    /* cells: כמה תווים תופס כל נתון בדף. נתון שנכתב במקומו משהו הוא יחידה אחת. */
    const cells = values.slice();
    let next = 0;
    const runs = entry.runs.map(run => {
      if (run.say != null && values.length) {
        cells[next] = '.';
        return {...run, t: run.say || ZERO_WIDTH, was: values[next++], digits: null};
      }
      return {...run, t: values.length ? run.t.replaceAll(rules.slot, () => values[next++] ?? '') : run.t};
    });

    const host = make('dsn-t', {dsnText: core, dsnKey: entry.text, dsnNow: entry.runs.map(r => r.t).join(''), dsnVals: cells});
    /* שורות שנוספו בכתיבה: בלי זה הדפדפן מציג אותן כרווח */
    const lines = text => text.split('\n').length;
    if (lines(host.dsnNow) > lines(core) || runs.some(run => run.was && lines(run.t) > 1)) {
      const space = view.getComputedStyle(parent).whiteSpace;
      if (space === 'normal') host.style.whiteSpace = 'pre-line';
      else if (space === 'nowrap') host.style.whiteSpace = 'pre';
    }
    const resize = [];
    for (const run of runs) {
      const part = make('dsn-r', {textContent: run.t});
      setStyles(part, run.css);
      if (run.was) part.dsnWas = run.was[0];
      if (run.digits) styleCharacters(part, run, resize);
      else if (run.scale) resize.push([part, run, runs.length === 1 || !!run.was]);
      host.append(part);
    }
    if (!host.textContent.trim()) host.append(ZERO_WIDTH);  /* השורה נשארת בגובה שלה, והעמוד לא קופץ */
    /* הטקסט המקורי נשאר בדף, ריק. React ודומיו מחזיקים אותו, והאתר היה נשבר אם הוא היה נעלם. */
    const start = raw.indexOf(core);
    const tail = doc.createTextNode(raw.slice(start + core.length));
    node.nodeValue = raw.slice(0, start);
    node.after(host, tail);
    hosts.set(node, {host, tail, raw});
    resize.forEach(args => magnify(...args));
    if (resize.length) followWidth(node, parent);
  }

  /* החלוקה של טקסט מוגדל לשורות נמדדת, ולכן היא נכונה רק לרוחב שבו נמדדה. אזור סגור נמדד כ-0.
     כשהאזור נפתח או שהרוחב שלו משתנה, הטקסטים המוגדלים שבו נכתבים שוב. */
  function followWidth(node, parent) {
    let box = parent;
    while (box.parentElement && view.getComputedStyle(box).display.startsWith('inline')) box = box.parentElement;
    const seen = widths.get(box) || {nodes: new Set()};
    seen.nodes.add(node);
    seen.width = box.clientWidth;
    widths.set(box, seen);
    if (sizes) sizes.observe(box);
  }
  function measureAgain(box) {
    const seen = widths.get(box);
    if (!seen) return;
    const nodes = [...seen.nodes].filter(node => hosts.has(node));
    if (!nodes.length || !box.isConnected) {
      widths.delete(box);
      return sizes.unobserve(box);
    }
    if (!box.clientWidth || box.clientWidth === seen.width) return;
    seen.nodes.clear();
    for (const node of nodes) {
      node.nodeValue = dropHost(node);
      replaceText(node);
    }
    seen.width = box.clientWidth;
  }
  /* מוריד את הטקסט הערוך. מחזיר את מה שהיה כתוב במקור. */
  function dropHost(node) {
    const {host, tail, raw} = hosts.get(node);
    host.remove();
    tail.remove();
    hosts.delete(node);
    return raw;
  }

  /* עיצוב או כתיבה במקום תווים בודדים בתוך נתון */
  function styleCharacters(part, run, resize) {
    const length = run.t.length;
    const styles = new Map(run.digits.map(([position, fromEnd, style]) => [fromEnd ? length + position : position, style]));
    part.textContent = '';
    if (/\d/.test(run.t)) part.className = 'dsn-num';
    run.t.split('').forEach((character, i) => {
      const style = styles.get(i);
      if (!style) return part.append(character);
      const written = style.say != null;
      const node = make('dsn-r', {textContent: written ? style.say || ZERO_WIDTH : character});
      if (written) node.dsnWas = character;
      setStyles(node, style.css);
      part.append(node);
      if (style.scale) resize.push([node, {...style, t: node.textContent}, true]);
    });
    if (run.scale) {
      const box = scaledBox(run);
      box.append(...part.childNodes);
      part.append(box);
    }
  }

  function scaledBox(run, text = '') {
    const box = make('dsn-s', {textContent: text, className: run.under ? 'dsn-under' : ''});
    box.style.scale = run.scale;
    return box;
  }

  /* הגדלה בלי להזיז את השורה. קטע שנשבר לכמה שורות מוגדל שורה שורה, אלא אם together. */
  function magnify(part, run, together) {
    const node = part.firstChild;
    const range = doc.createRange();
    const pieces = [];
    let lineTop = null;
    for (const word of run.t.matchAll(/\S+/g)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + 1);
      const top = range.getBoundingClientRect().top;
      const end = word.index + word[0].length;
      const last = pieces[pieces.length - 1];
      if (last && (together || Math.abs(top - lineTop) < 2)) last[1] = end;
      else pieces.push([word.index, end]);
      lineTop = top;
    }
    let at = 0;
    part.textContent = '';
    for (const [start, end] of pieces) {
      part.append(run.t.slice(at, start), scaledBox(run, run.t.slice(start, end)));
      at = end;
    }
    part.append(run.t.slice(at));
    if (/^[\sA-Za-z0-9.,:%&'-]+$/.test(run.t)) part.className = 'dsn-ltr';
  }

  function replaceTextsIn(root) {
    if (root.nodeType === 3) return replaceText(root);
    if (root.nodeType !== 1) return;
    const walker = doc.createTreeWalker(root, 4);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(replaceText);
  }

  function restoreTexts() {
    for (const node of [...hosts.keys()]) node.nodeValue = dropHost(node);
  }

  /* ---- טקסטים וסמלים שנוספו ---- */

  /* מוסיף את מה שחסר, ומחזיר את מה שנוסף */
  function drawAdds() {
    const added = [];
    for (const add of content.adds) {
      const host = doc.getElementById(add.id) ? null : doc.querySelector(add.at);
      const src = add.sym && content.symbols[add.sym];
      if (!host || (add.sym && !src)) continue;
      const node = make('dsn-add', {id: add.id});
      if (add.pic) node.dataset.pic = add.pic;
      if (add.flow) node.className = 'dsn-flow';
      else {
        anchor(host);
        node.dataset.y = add.y;
        Object.assign(node.style, {right: add.x + '%', top: add.y + 'px', maxWidth: 100 - add.x + '%'});
      }
      if (src) {
        node.style.width = add.w + 'px';
        node.append(make('img', {alt: '', src}));
      } else node.textContent = add.text;
      host.append(node);
      added.push(node);
    }
    return added;
  }
  function anchor(host) {
    if (view.getComputedStyle(host).position !== 'static') return;
    if (!positioned.has(host)) positioned.set(host, host.style.position);
    host.style.position = 'relative';
  }
  function removeAdds() {
    doc.querySelectorAll('dsn-add').forEach(node => node.remove());
    positioned.forEach((was, host) => {
      host.style.position = was;
      dropEmptyStyle(host);
    });
    positioned.clear();
  }

  /* ---- החלפת ציורים בסמל, בלי לשנות את המקום שהם תופסים ---- */

  function drawSwaps() {
    for (const swap of content.swaps) {
      const src = content.symbols[swap.sym];
      if (src) doc.querySelectorAll(swap.at).forEach(node => swapPicture(node, src));
    }
  }
  function swapPicture(node, src) {
    if (swapped.has(node)) return;
    if (node.localName === 'svg') {
      swapped.set(node, {children: [...node.childNodes]});
      const image = doc.createElementNS('http://www.w3.org/2000/svg', 'image');
      for (const [name, value] of [['href', src], ['width', '100%'], ['height', '100%']]) image.setAttribute(name, value);
      node.replaceChildren(image);
    } else if (node.localName === 'img') {
      /* srcset, גם של picture, חזק מ-src ולכן יורד */
      const sources = [node, ...node.parentElement.localName === 'picture' ? node.parentElement.querySelectorAll('source') : []];
      swapped.set(node, {src: node.getAttribute('src'), style: node.getAttribute('style'), sets: sources.map(source => [source, source.getAttribute('srcset')])});
      const {width, height} = node.getBoundingClientRect();
      if (width && height) node.style.aspectRatio = width + '/' + height;
      if (view.getComputedStyle(node).objectFit === 'fill') node.style.objectFit = 'contain';
      sources.forEach(source => source.removeAttribute('srcset'));
      node.src = src;
    }
  }
  function removeSwaps() {
    swapped.forEach((was, node) => {
      if (was.children) return node.replaceChildren(...was.children);
      for (const [source, srcset] of was.sets) if (srcset !== null) source.setAttribute('srcset', srcset);
      if (was.src === null) node.removeAttribute('src');
      else node.setAttribute('src', was.src);
      if (was.style === null) node.removeAttribute('style');
      else node.setAttribute('style', was.style);
    });
    swapped.clear();
  }

  /* ---- הפעלה ---- */

  function restore() {
    restoreTexts();
    removeSwaps();
    removeAdds();
  }

  /* all: לכתוב מחדש את כל הטקסטים. false: רק את אלה שהעריכה שלהם השתנתה. */
  function update(next, all = true) {
    /* תוספות וציורים נבנים מחדש רק כשהם עצמם השתנו, כדי שלא יהבהבו בזמן עריכה של משהו אחר */
    const drawing = JSON.stringify([next.adds, next.swaps]);
    const sameSymbols = Object.keys({...content.symbols, ...next.symbols}).every(id => content.symbols[id] === next.symbols[id]);
    const before = byText;
    byText = new Map();
    for (const entry of next.texts) byText.set(entry.text, [...byText.get(entry.text) || [], entry]);
    if (drawing !== drawn || !sameSymbols) restore();
    else if (all) restoreTexts();
    else {
      const isChanged = text => JSON.stringify(before.get(text)) !== JSON.stringify(byText.get(text));
      const changed = new Set([...before.keys(), ...byText.keys()].filter(isChanged));
      for (const [node, {host}] of [...hosts]) if (changed.has(host.dsnKey) || changed.has(host.dsnText)) node.nodeValue = dropHost(node);
    }
    content = next;
    drawn = drawing;
    drawAdds();
    drawSwaps();
    replaceTextsIn(doc.body);
    observer.takeRecords();
  }

  function showPage() {
    page = nameOf(view.location.pathname);
    doc.documentElement.setAttribute('data-dsn-page', page);
  }

  const observer = new view.MutationObserver(records => {
    /* מעבר עמוד בלי טעינה מחדש */
    if (nameOf(view.location.pathname) !== page) {
      showPage();
      restore();
      return update(content);
    }
    for (const {type, target, addedNodes} of records) {
      if (type === 'characterData') {
        if (hosts.has(target)) dropHost(target);  /* האתר כתב נוסח חדש */
        replaceText(target);
        continue;
      }
      addedNodes.forEach(node => { if (node.isConnected) replaceTextsIn(node); });
    }
    /* טקסט שהאתר הסיר חוזר לנוסח שלו, למקרה שהאתר יחזיר אותו */
    for (const node of [...hosts.keys()]) if (!node.isConnected) node.nodeValue = dropHost(node);
    drawAdds().forEach(replaceTextsIn);
    drawSwaps();
    observer.takeRecords();
  });

  const sizes = view.ResizeObserver && new view.ResizeObserver(entries => {
    entries.forEach(({target}) => measureAgain(target));
    observer.takeRecords();
  });
  /* גופן שנטען מאוחר משנה את השורות בלי לשנות את הרוחב */
  const fontsLoaded = () => {
    for (const [box, seen] of [...widths]) {
      seen.width = -1;
      measureAgain(box);
    }
    observer.takeRecords();
  };
  if (doc.fonts && doc.fonts.addEventListener) doc.fonts.addEventListener('loadingdone', fontsLoaded);

  showPage();
  update(content);
  observer.observe(doc.body, {childList: true, characterData: true, subtree: true});
  return {
    update,
    stop() {
      observer.disconnect();
      if (sizes) sizes.disconnect();
      if (doc.fonts && doc.fonts.removeEventListener) doc.fonts.removeEventListener('loadingdone', fontsLoaded);
      restore();
    }
  };
}
