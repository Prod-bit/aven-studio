// Run inside Chromium's isolated world. The returned indices refer to nodes kept
// in that same world, so callers can act only on a freshly inspected page.
function inspectPage({ targetKey, offset, limit, textLimit }) {
  const roots = [document];
  const elements = [];
  const selector = 'a[href],button,input,textarea,select,[role="button"],[role="link"],[role="textbox"],[role="searchbox"],[contenteditable="true"]';
  for (let i = 0; i < roots.length && roots.length < 100; i++) {
    const root = roots[i];
    for (const element of root.querySelectorAll('*')) {
      if (element.shadowRoot) roots.push(element.shadowRoot);
      if (!element.matches(selector) || elements.length >= limit) continue;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      if (!rect.width || !rect.height || style.visibility === 'hidden' || style.display === 'none' || element.closest('[aria-hidden="true"]')) continue;
      elements.push(element);
    }
  }
  window[targetKey] = elements;
  const accessibleName = element => {
    const labelled = (element.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean).map(id => element.getRootNode().getElementById?.(id)?.textContent || '').join(' ').trim();
    return (element.getAttribute('aria-label') || labelled || element.labels?.[0]?.innerText || element.innerText || element.placeholder || (['button', 'submit'].includes(element.type) ? element.value : '') || '').trim().slice(0, 160);
  };
  const text = document.body?.innerText || '';
  const headings = [...document.querySelectorAll('h1,h2,h3,[role="heading"]')].slice(0, 30).map(e => (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 160)).filter(Boolean);
  return JSON.stringify({
    url: location.href, title: document.title,
    scrollY: Math.round(window.scrollY), maxScrollY: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
    text: text.slice(offset, offset + textLimit), nextOffset: text.length > offset + textLimit ? offset + textLimit : null,
    headings, elements: elements.map((e, index) => ({ index, tag: e.tagName, role: e.getAttribute('role') || undefined, text: accessibleName(e), href: e.href || undefined, type: e.type || undefined, disabled: !!e.disabled || e.getAttribute('aria-disabled') === 'true', expanded: e.getAttribute('aria-expanded') || undefined })),
  });
}
function inspectionScript({ targetKey, offset = 0, limit = 80, textLimit = 4500 }) {
  return `(${inspectPage.toString()})(${JSON.stringify({ targetKey, offset, limit, textLimit })})`;
}
module.exports = { inspectionScript };
