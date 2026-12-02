/*
 * Мини-DOM для запуска app.js в Node: тестам нужен только код генерации и
 * оценки стойкости, а он живёт в одном файле с интерфейсом.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(here, '..', 'app.js');

function makeEl(tag = 'div') {
  const el = {
    tagName: String(tag).toUpperCase(),
    value: '',
    checked: false,
    textContent: '',
    innerHTML: '',
    placeholder: '',
    title: '',
    disabled: false,
    hidden: false,
    open: false,
    style: {},
    dataset: {},
    children: [],
    parentNode: null,
    classList: {
      _set: new Set(),
      add(...names) { names.forEach((n) => this._set.add(n)); },
      remove(...names) { names.forEach((n) => this._set.delete(n)); },
      contains(name) { return this._set.has(name); },
      toggle(name, force) {
        const has = this._set.has(name);
        const want = force === undefined ? !has : Boolean(force);
        if (want) this._set.add(name); else this._set.delete(name);
        return want;
      },
    },
    append(...nodes) { this.children.push(...nodes); },
    appendChild(node) { this.children.push(node); return node; },
    replaceChildren(...nodes) { this.children = [...nodes]; },
    insertBefore(node) { this.children.unshift(node); return node; },
    setAttribute() {},
    getAttribute() { return null; },
    removeAttribute() {},
    addEventListener(type, fn) { (this._events ||= {})[type] = fn; },
    removeEventListener() {},
    dispatchEvent(event) {
      const fn = (this._events || {})[event.type];
      if (fn) fn({ target: this, preventDefault() {}, matches: false, ...event });
      return true;
    },
    click() { this.dispatchEvent({ type: 'click' }); },
    focus() {},
    blur() {},
    select() {},
    remove() {},
    scrollIntoView() {},
    querySelector() { return makeEl(); },
    querySelectorAll() { return []; },
    getBoundingClientRect() { return { width: 0, height: 0, top: 0, left: 0 }; },
    closest() { return makeEl(); },
  };
  return el;
}

/** Загружает app.js в песочнице и возвращает её внутренний API. */
export function loadApp({ settings = {} } = {}) {
  const elements = new Map();
  const store = new Map();

  const byId = (id) => {
    if (!elements.has(id)) elements.set(id, makeEl(id));
    return elements.get(id);
  };

  const document = {
    getElementById: byId,
    querySelector: (selector) => byId(`sel:${selector}`),
    querySelectorAll: () => [],
    createElement: (tag) => makeEl(tag),
    createTextNode: (text) => ({ nodeValue: text, textContent: text }),
    addEventListener() {},
    documentElement: makeEl('html'),
    body: makeEl('body'),
    title: 'passgen',
  };

  const window = {
    addEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    crypto: globalThis.crypto,
    location: { protocol: 'http:' },
    innerWidth: 1024,
  };

  const sandbox = {
    document,
    window,
    navigator: { language: 'ru' },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    location: { protocol: 'http:' },
    crypto: globalThis.crypto,
    console,
    setTimeout,
    clearTimeout,
    structuredClone,
  };
  sandbox.globalThis = sandbox;
  sandbox.window.document = document;

  const source = fs.readFileSync(APP, 'utf8');
  vm.runInNewContext(source, sandbox, { filename: 'app.js' });

  const api = sandbox.__passgen;
  if (!api) throw new Error('app.js не отдал __passgen');
  Object.assign(api.settings, settings);
  api.generate();
  return { api, sandbox, elements, byId };
}
