// Runs in the page's own JavaScript world at document_start so it can see every
// addEventListener call. It only answers queries from DevToolkit's content script.
(() => {
  const w = window as any;
  if (w.__dtkListenersInstalled) return;
  w.__dtkListenersInstalled = true;
  type Entry = { type: string; fn: any; capture: boolean; once: boolean; passive: boolean };
  const registry = new WeakMap<EventTarget, Entry[]>();
  const proto = EventTarget.prototype;
  const add = proto.addEventListener, rem = proto.removeEventListener;
  const flags = (o: any) => typeof o === 'boolean' ? { capture: o, once: false, passive: false } : { capture: Boolean(o?.capture), once: Boolean(o?.once), passive: Boolean(o?.passive) };
  proto.addEventListener = function (this: EventTarget, type: string, fn: any, options?: any) {
    try {
      if (fn && !String(type).startsWith('__dtk')) {
        const list = registry.get(this) || [];
        const f = flags(options);
        if (!list.some(e => e.type === type && e.fn === fn && e.capture === f.capture)) list.push({ type, fn, ...f });
        registry.set(this, list);
      }
    } catch {}
    return add.call(this, type, fn, options);
  };
  proto.removeEventListener = function (this: EventTarget, type: string, fn: any, options?: any) {
    try { const list = registry.get(this); const c = flags(options).capture; if (list) registry.set(this, list.filter(e => !(e.type === type && e.fn === fn && e.capture === c))); } catch {}
    return rem.call(this, type, fn, options);
  };
  const describe = (fn: any) => {
    const f = typeof fn === 'function' ? fn : fn?.handleEvent;
    let src = ''; try { src = Function.prototype.toString.call(f); } catch {}
    return { name: f?.name || '(anonymous)', source: src.length > 400 ? src.slice(0, 400) + '…' : src };
  };
  const label = (n: any) => n === window ? 'window' : n === document ? 'document' : (n.tagName ? n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (typeof n.className === 'string' && n.className.trim() ? '.' + n.className.trim().split(/\s+/).filter((c: string) => !c.startsWith('__d')).slice(0, 2).join('.') : '') : String(n));
  add.call(window, '__dtk_listeners_query__', (event: Event) => {
    const el = event.target as Element;
    const out: any[] = [];
    const chain: any[] = []; let n: any = el;
    while (n) { chain.push(n); n = n.parentElement; }
    chain.push(document, window);
    chain.forEach((node, depth) => {
      const where = depth === 0 ? 'this element' : label(node);
      (registry.get(node) || []).forEach(e => out.push({ type: e.type, node: where, depth, capture: e.capture, once: e.once, passive: e.passive, kind: 'addEventListener', ...describe(e.fn) }));
      if (node.attributes) for (const a of Array.from(node.attributes as NamedNodeMap)) if (/^on/i.test(a.name)) out.push({ type: a.name.slice(2).toLowerCase(), node: where, depth, capture: false, once: false, passive: false, kind: 'attribute', name: a.name, source: a.value.slice(0, 400) });
      for (const k in node) {
        if (/^on[a-z]+$/.test(k) && typeof node[k] === 'function' && !(node.attributes && node.hasAttribute?.(k))) out.push({ type: k.slice(2), node: where, depth, capture: false, once: false, passive: false, kind: 'property', ...describe(node[k]) });
        if (k.startsWith('__reactProps$') && node[k]) for (const [p, v] of Object.entries(node[k])) if (/^on[A-Z]/.test(p) && typeof v === 'function') out.push({ type: p.slice(2).toLowerCase(), node: where, depth, capture: p.endsWith('Capture'), once: false, passive: false, kind: 'React ' + p, ...describe(v) });
      }
      try { const jq = w.jQuery?._data?.(node, 'events'); if (jq) for (const [t, hs] of Object.entries(jq as any)) (hs as any[]).forEach(h => out.push({ type: t, node: where, depth, capture: false, once: false, passive: false, kind: 'jQuery' + (h.selector ? ' (delegated: ' + h.selector + ')' : ''), ...describe(h.handler) })); } catch {}
    });
    document.dispatchEvent(new CustomEvent('__dtk_listeners_result__', { detail: JSON.stringify({ available: true, listeners: out }) }));
  }, true);
})();

// ---- Who changed the page? ----
// Page scripts change the DOM through these APIs; Chrome DevTools edits do not (they go through the debugger).
// While a script task is changing the DOM, tell the content script so Change Tracker can ignore it in "my edits only" mode.
(() => {
  const w = window as any;
  if (w.__dtkWriteHookInstalled) return;
  w.__dtkWriteHookInstalled = true;
  // Lets the content script confirm the hook is present: it asks, we answer right away.
  document.addEventListener('__dtk_hook_ping__', () => document.dispatchEvent(new CustomEvent('__dtk_hook_pong__')));
  let active = false;
  const mark = () => {
    if (active) return;
    active = true;
    document.dispatchEvent(new CustomEvent('__dtk_script_write__', { detail: 1 }));
    // Stays set for the rest of this task, so it is still set when the MutationObserver callback runs.
    setTimeout(() => { active = false; document.dispatchEvent(new CustomEvent('__dtk_script_write__', { detail: 0 })); }, 0);
  };
  const METHODS = ['setAttribute', 'setAttributeNS', 'removeAttribute', 'removeAttributeNS', 'toggleAttribute', 'setAttributeNode', 'removeAttributeNode',
    'appendChild', 'insertBefore', 'removeChild', 'replaceChild', 'append', 'prepend', 'after', 'before', 'remove', 'replaceWith', 'replaceChildren',
    'insertAdjacentHTML', 'insertAdjacentElement', 'insertAdjacentText', 'setHTMLUnsafe', 'add', 'toggle', 'replace', 'setProperty', 'removeProperty',
    'setNamedItem', 'removeNamedItem', 'appendData', 'insertData', 'deleteData', 'replaceData', 'splitText', 'normalize'];
  const wrapProto = (proto: any) => {
    if (!proto) return;
    for (const key of Object.getOwnPropertyNames(proto)) {
      let d: PropertyDescriptor | undefined; try { d = Object.getOwnPropertyDescriptor(proto, key); } catch { continue; }
      if (!d || !d.configurable) continue;
      try {
        if (d.set) {
          const set = d.set;
          Object.defineProperty(proto, key, { ...d, set(this: any, v: any) { mark(); return set.call(this, v); } });
        } else if (typeof d.value === 'function' && METHODS.includes(key)) {
          const fn = d.value;
          Object.defineProperty(proto, key, { ...d, value: function (this: any, ...a: any[]) { mark(); return fn.apply(this, a); } });
        }
      } catch {}
    }
  };
  const names = Object.getOwnPropertyNames(window).filter(n => /^(HTML\w*Element|SVG\w*Element|Element|Node|CharacterData|Text|DOMTokenList|CSSStyleDeclaration|CSS2Properties|NamedNodeMap|Attr|DOMStringMap)$/.test(n));
  // Never wrap elements whose setters load documents or change security context (frames, <base>, scripts, plugins):
  // the page's own Content-Security-Policy / sandbox / permissions-policy errors would be blamed on DevToolkit
  // because our wrapper would be the top of the call stack. Users don't edit these by hand, so nothing is lost.
  const SKIP = /^(HTMLIFrameElement|HTMLFrameElement|HTMLFrameSetElement|HTMLBaseElement|HTMLScriptElement|HTMLObjectElement|HTMLEmbedElement|HTMLPortalElement|HTMLFencedFrameElement|SVGScriptElement)$/;
  for (const n of names) { if (SKIP.test(n)) continue; try { wrapProto(w[n]?.prototype); } catch {} }
  // CSS properties such as el.style.height live on each style object itself, not on a shared prototype,
  // so watch writes through the element's "style" object instead. The same wrapper is returned every time.
  const styleWrappers = new WeakMap<object, any>();
  for (const C of [w.HTMLElement, w.SVGElement, w.MathMLElement]) {
    const proto = C?.prototype; const d = proto && Object.getOwnPropertyDescriptor(proto, 'style');
    if (!d?.get || !d.configurable) continue;
    const get = d.get;
    Object.defineProperty(proto, 'style', { ...d, get(this: any) {
      const real = get.call(this); if (!real || typeof real !== 'object') return real;
      let p = styleWrappers.get(real);
      if (!p) {
        const fns = new Map<PropertyKey, any>();
        p = new Proxy(real, {
          set(t, k, v) { mark(); (t as any)[k] = v; return true; },
          get(t, k) { const v = (t as any)[k]; if (typeof v !== 'function') return v; let b = fns.get(k); if (!b) { b = v.bind(t); fns.set(k, b); } return b; },
          deleteProperty(t, k) { mark(); return delete (t as any)[k]; },
        });
        styleWrappers.set(real, p);
      }
      return p;
    } });
  }
})();
