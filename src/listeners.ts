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
  // Sites can forbid 'unload' listeners (Permissions-Policy). Chrome would then blame this file
  // for the page's own call, so a forbidden 'unload' is dropped here, which is what Chrome does anyway.
  const unloadBlocked = (() => { try { const fp = (document as any).featurePolicy || (document as any).permissionsPolicy; return fp?.allowsFeature ? !fp.allowsFeature('unload') : false; } catch { return false; } })();
  proto.addEventListener = function (this: EventTarget, type: string, fn: any, options?: any) {
    if (type === 'unload' && unloadBlocked) return;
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

// Network and dialog hook. Off until DevToolkit sets window.__dtkFlags for this tab:
//  net    – report fetch/XHR request and response bodies (no debugger, no reload needed)
//  rec    – report alert/confirm/prompt so the workflow recorder can save them
//  replay – answer dialogs from `queue` (or accept unexpected ones) so a replay never blocks
(() => {
  const w = window as any;
  if (w.__dtkHookInstalled) return;
  w.__dtkHookInstalled = true;
  const MAX = 500000;
  const born = Date.now();
  let ready = false;
  const early: any[] = [];
  const flags = () => w.__dtkFlags as undefined | { net?: boolean; rec?: boolean; replay?: boolean; queue?: any[] };
  const send = (d: any) => window.postMessage({ __dtkHook: 1, ...d }, '*');
  const emit = (d: any) => {
    const f = flags();
    // Before DevToolkit has told this page what to record, keep the first requests briefly.
    if (!f) { if (Date.now() - born < 8000 && early.length < 80) early.push(d); return; }
    if (d.kind === 'net' && !f.net) return;
    if (!ready) { if (early.length < 200) early.push(d); return; }
    send(d);
  };
  const flush = () => {
    const f = flags(); if (!ready || !f) return;
    while (early.length) { const d = early.shift(); if (d.kind !== 'net' || f.net) send(d); }
  };
  window.addEventListener('message', e => {
    if (e.source !== window || !e.data || e.data.__dtkCtl !== 1) return;
    if (e.data.op === 'ready') { ready = true; flush(); }
    if (e.data.op === 'flags') flush();
  });
  const abs = (u: string) => { try { return new URL(u, location.href).href; } catch { return String(u); } };
  const textual = (ct: string) => !ct || /json|text|xml|javascript|html|csv|graphql|x-www-form-urlencoded/i.test(ct);
  const bodyText = (b: any): string | undefined => {
    if (b == null) return undefined;
    if (typeof b === 'string') return b;
    try {
      if (b instanceof URLSearchParams) return b.toString();
      if (b instanceof FormData) { const o: any = {}; b.forEach((v, k) => { o[k] = typeof v === 'string' ? v : `(file ${(v as File).name || ''})`; }); return JSON.stringify(o); }
      if (b instanceof Blob) return `(${b.type || 'binary'} body, ${b.size} bytes)`;
      if (b instanceof ArrayBuffer || ArrayBuffer.isView(b)) return '(binary body)';
    } catch {}
    try { return String(b); } catch { return undefined; }
  };
  const cut = (t: string | undefined) => t === undefined ? {} : { responseBody: t.length > MAX ? t.slice(0, MAX) : t, bodyTruncated: t.length > MAX };

  const origFetch = w.fetch;
  if (typeof origFetch === 'function') {
    const wrapped = function (this: any, input: any, init?: any) {
      const started = Date.now();
      let url = '', method = 'GET', requestBody: string | undefined;
      try {
        if (typeof Request !== 'undefined' && input instanceof Request) { url = input.url; method = input.method; } else url = String(input);
        url = abs(url);
        if (init?.method) method = String(init.method).toUpperCase();
        requestBody = bodyText(init?.body);
      } catch {}
      const p = origFetch.apply(this, arguments as any);
      const f = flags();
      if (!f || f.net) {
        Promise.resolve(p).then((res: Response) => {
          try {
            const ct = res.headers.get('content-type') || '';
            const responseHeaders: Record<string, string> = {}; res.headers.forEach((v, k) => { responseHeaders[k] = v; });
            const base = { kind: 'net', via: 'fetch', url, method, status: res.status, statusText: res.statusText, mimeType: ct, responseHeaders, requestBody, startedAt: started };
            if (!textual(ct)) { emit({ ...base, responseBody: `(${ct || 'binary'} body not stored)`, durationMs: Date.now() - started }); return; }
            res.clone().text().then(t => emit({ ...base, ...cut(t), durationMs: Date.now() - started })).catch(() => {});
          } catch {}
        }, () => {});
      }
      return p;
    };
    try { Object.defineProperty(wrapped, 'name', { value: 'fetch' }); } catch {}
    w.fetch = wrapped;
  }

  const XP = XMLHttpRequest.prototype;
  const xOpen = XP.open, xSend = XP.send;
  XP.open = function (this: any, m: string, u: string | URL) {
    this.__dtkReq = { method: String(m || 'GET').toUpperCase(), url: abs(String(u)) };
    return (xOpen as any).apply(this, arguments as any);
  } as any;
  XP.send = function (this: any, body?: any) {
    const info = this.__dtkReq; const f = flags();
    if (info && (!f || f.net)) {
      info.started = Date.now(); info.body = bodyText(body);
      this.addEventListener('loadend', () => {
        try {
          const ct = this.getResponseHeader('content-type') || '';
          let text: string | undefined;
          if (this.responseType === '' || this.responseType === 'text') text = textual(ct) ? this.responseText : `(${ct || 'binary'} body not stored)`;
          else if (this.responseType === 'json') text = JSON.stringify(this.response);
          else if (this.responseType === 'document') text = this.response?.documentElement?.outerHTML;
          else text = `(${this.responseType} body not stored)`;
          const responseHeaders: Record<string, string> = {};
          String(this.getAllResponseHeaders() || '').trim().split(/[\r\n]+/).forEach((line: string) => { const i = line.indexOf(':'); if (i > 0) responseHeaders[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim(); });
          emit({ kind: 'net', via: 'xhr', url: info.url, method: info.method, status: this.status, statusText: this.statusText, mimeType: ct, responseHeaders, requestBody: info.body, ...cut(text), startedAt: info.started, durationMs: Date.now() - info.started, error: this.status === 0 ? 'Request failed or was cancelled' : undefined });
        } catch {}
      });
    }
    return (xSend as any).apply(this, arguments as any);
  } as any;

  // Dialogs. A replay answers them from the recorded queue; while recording, the user's answer is reported.
  const take = () => { const f = flags(); if (!f?.replay) return undefined; const q = f.queue || []; return q.length ? { answer: q.shift(), planned: true } : { answer: null, planned: false }; };
  const oAlert = w.alert, oConfirm = w.confirm, oPrompt = w.prompt;
  w.alert = function (this: any, message?: any) {
    const text = message === undefined ? '' : String(message);
    const t = take(); if (t) { emit({ kind: 'dialog-replayed', dialog: 'alert', message: text, planned: t.planned }); return; }
    const r = oAlert.apply(this, arguments as any);
    if (flags()?.rec) emit({ kind: 'dialog', dialog: 'alert', message: text, accept: true });
    return r;
  };
  w.confirm = function (this: any, message?: any) {
    const text = message === undefined ? '' : String(message);
    const t = take(); if (t) { emit({ kind: 'dialog-replayed', dialog: 'confirm', message: text, planned: t.planned }); return t.answer ? t.answer.accept !== false : true; }
    const r = oConfirm.apply(this, arguments as any);
    if (flags()?.rec) emit({ kind: 'dialog', dialog: 'confirm', message: text, accept: Boolean(r) });
    return r;
  };
  w.prompt = function (this: any, message?: any, def?: any) {
    const text = message === undefined ? '' : String(message);
    const t = take(); if (t) { emit({ kind: 'dialog-replayed', dialog: 'prompt', message: text, planned: t.planned }); if (t.answer?.accept === false) return null; return t.answer?.value ?? (def === undefined ? '' : String(def)); }
    const r = oPrompt.apply(this, arguments as any);
    if (flags()?.rec) emit({ kind: 'dialog', dialog: 'prompt', message: text, accept: r !== null, value: r ?? undefined });
    return r;
  };
})();
