// Plain JavaScript that runs inside the sandboxed preview frame, not in the app.
// ES2017, no imports, one IIFE, never throws at start-up. It must not contain a
// script end tag: buildPreview puts it in an inline script.
// It reads window.__PROJECT_FILES__ (non-HTML project files by name) when it is
// used, not at start-up, because buildPreview writes that data just after it.
export const PREVIEW_RUNTIME: string = String.raw`(function () {
  try {
    var MAX = 2000;
    var win = window;
    var SCHEME = /^[a-z][a-z0-9+.\-]*:/i;

    function part(fn) {
      try { fn(); } catch (e) {}
    }
    function post(msg) {
      try { win.parent.postMessage(msg, '*'); } catch (e) {}
    }
    function show(v) {
      if (typeof v === 'string') return v;
      if (typeof v === 'undefined') return 'undefined';
      if (typeof v === 'function') return String(v);
      if (v instanceof Error) return String(v);
      if (v && v.nodeType === 1 && typeof v.outerHTML === 'string') return v.outerHTML;
      try {
        var j = JSON.stringify(v);
        return typeof j === 'string' ? j : String(v);
      } catch (e) {
        try { return String(v); } catch (e2) { return '[object]'; }
      }
    }
    function report(level, text, file, line) {
      var s = String(text);
      var msg = { type: 'console', level: level, text: s.length > MAX ? s.slice(0, MAX) : s };
      if (typeof file === 'string' && file) msg.file = file;
      if (typeof line === 'number' && line > 0) msg.line = line;
      post(msg);
    }
    function files() {
      var f = win.__PROJECT_FILES__;
      return f && typeof f === 'object' ? f : {};
    }
    function clean(url) {
      return String(url).split('#')[0].split('?')[0].replace(/^(\.\/)+/, '');
    }
    function findKey(name) {
      var all = files();
      var want = name.toLowerCase();
      var keys = Object.keys(all);
      for (var i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === want) return keys[i];
      }
      return null;
    }

    part(function () {
    // console
    var levels = { log: 'log', info: 'info', debug: 'log', warn: 'warn', error: 'error' };
    if (win.console) {
      Object.keys(levels).forEach(function (name) {
        var orig = win.console[name];
        win.console[name] = function () {
          var parts = [];
          for (var i = 0; i < arguments.length; i++) parts.push(show(arguments[i]));
          report(levels[name], parts.join(' '));
          if (typeof orig === 'function') {
            try { orig.apply(win.console, arguments); } catch (e) {}
          }
        };
      });
    }
    });

    part(function () {
    // errors
    win.addEventListener('error', function (e) {
      var file = typeof e.filename === 'string' && e.filename && e.filename.indexOf(':') < 0 ? e.filename : undefined;
      var text = e.message || (e.error && String(e.error)) || 'Script error';
      report('error', text, file, file ? e.lineno : undefined);
    });
    win.addEventListener('unhandledrejection', function (e) {
      report('error', 'Unhandled promise rejection: ' + show(e.reason));
    });
    });

    part(function () {
    // blocked dialogs
    var OFF = 'alert() is switched off in the preview. Use console.log.';
    win.alert = function () { report('warn', OFF); };
    win.confirm = function () { report('warn', OFF.replace('alert()', 'confirm()')); return false; };
    win.prompt = function () { report('warn', OFF.replace('alert()', 'prompt()')); return null; };
    });

    part(function () {
    // links: in the bubble phase, so a page that handles its own link (preventDefault) wins
    win.document.addEventListener('click', function (e) {
      if (e.defaultPrevented) return;
      var t = e.target;
      var a = t && t.closest ? t.closest('a[href]') : null;
      if (!a) return;
      var href = a.getAttribute('href') || '';
      if (href.charAt(0) === '#') return;
      e.preventDefault();
      if (/^\s*javascript:/i.test(href)) return;
      if (!SCHEME.test(href) && href.slice(0, 2) !== '//' && href.charAt(0) !== '/') {
        var name = clean(href);
        if (/\.html$/i.test(name)) {
          post({ type: 'navigate', file: name });
          return;
        }
      }
      report('warn', 'Links to other sites are switched off in the preview.');
    });
    });

    part(function () {
    // forms: never prevented here, only explained
    win.addEventListener('submit', function (e) {
      if (!e.defaultPrevented) report('warn', 'Forms are not sent anywhere in the preview.');
    });
    });

    part(function () {
    // in-memory storage
    var told = false;
    function makeStorage() {
      var m = new Map();
      function note() {
        if (!told) {
          told = true;
          report('info', 'Storage in the preview is emptied each time the page refreshes.');
        }
      }
      var s = {
        getItem: function (k) { note(); k = String(k); return m.has(k) ? m.get(k) : null; },
        setItem: function (k, v) { note(); m.set(String(k), String(v)); },
        removeItem: function (k) { note(); m.delete(String(k)); },
        clear: function () { note(); m.clear(); },
        key: function (i) { note(); var ks = Array.from(m.keys()); return i >= 0 && i < ks.length ? ks[i] : null; }
      };
      Object.defineProperty(s, 'length', { get: function () { note(); return m.size; } });
      return s;
    }
    ['localStorage', 'sessionStorage'].forEach(function (name) {
      try {
        var store = makeStorage();
        Object.defineProperty(win, name, { configurable: true, get: function () { return store; } });
      } catch (e) {}
    });
    });

    part(function () {
    // fetch of project files
    var realFetch = win.fetch;
    var MIME = { json: 'application/json', txt: 'text/plain', md: 'text/markdown', svg: 'image/svg+xml', css: 'text/css', js: 'text/javascript' };
    if (typeof realFetch === 'function') {
      win.fetch = function (input) {
        try {
          if (typeof input === 'string' && !SCHEME.test(input) && input.charAt(0) !== '/' && win.Response) {
            var key = findKey(clean(input));
            if (key !== null) {
              var ext = key.split('.').pop().toLowerCase();
              return Promise.resolve(new win.Response(files()[key], {
                status: 200,
                headers: { 'Content-Type': MIME[ext] || 'text/plain' }
              }));
            }
          }
        } catch (e) {}
        return realFetch.apply(win, arguments);
      };
    }
    });

  } catch (e) {}
})();`
