const SVG_NS = 'http://www.w3.org/2000/svg';
const PROPS = new Set(['value', 'checked', 'disabled', 'hidden', 'selected']);

function applyAttr(el, key, value) {
  if (value === false || value === null || value === undefined) return;
  if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
  else if (key === 'class') el.setAttribute('class', value);
  else if (PROPS.has(key) && el instanceof HTMLElement) el[key] = value;
  else el.setAttribute(key, value === true ? '' : String(value));
}

function append(el, child) {
  if (child === null || child === undefined || child === false) return;
  if (Array.isArray(child)) child.forEach((c) => append(el, c));
  else el.append(child instanceof Node ? child : document.createTextNode(String(child)));
}

function build(el, attrs, children) {
  for (const [key, value] of Object.entries(attrs ?? {})) applyAttr(el, key, value);
  append(el, children);
  return el;
}

/** Create an HTML element: h('button', { class: 'btn', onClick }, 'Save'). */
export function h(tag, attrs, ...children) {
  return build(document.createElement(tag), attrs, children);
}

/** Create an SVG element. */
export function svg(tag, attrs, ...children) {
  return build(document.createElementNS(SVG_NS, tag), attrs, children);
}

export function clear(el) {
  el.replaceChildren();
  return el;
}

let counter = 0;
export function uid(prefix) {
  counter += 1;
  return `${prefix}-${counter}`;
}

export function debounce(fn, ms) {
  let timer = null;
  const wrapped = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
  wrapped.cancel = () => clearTimeout(timer);
  return wrapped;
}
