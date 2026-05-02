// === HOOK.JS — Runs in MAIN world (page context) v2.4 ===
// Intercepts ALL fetch shapes + busca token agressivamente a cada 5s.

(function() {
    if (window.__fetchHookActive) return;
    window.__fetchHookActive = true;
    window.__fetchHookEnabled = true;
    window.__fetchHookLog = [];

    var _origFetch = window.fetch.bind(window);
    var _hookCount = 0;
    var _lastToken = null; // cache do último token encontrado

    // ─── Busca token em TODAS as fontes possíveis ─────────────────────────────
    function readTokenFromAllSources() {

        // 1. localStorage — qualquer chave Firebase
        try {
            for (var i = 0; i < localStorage.length; i++) {
                var k = localStorage.key(i);
                if (!k) continue;
                var kLow = k.toLowerCase();

                if (kLow.indexOf('firebase') !== -1 || kLow.indexOf('authuser') !== -1) {
                    try {
                        var v = JSON.parse(localStorage.getItem(k));
                        if (!v) continue;
                        var t = v.stsTokenManager && v.stsTokenManager.accessToken;
                        if (t) return t;
                        t = v.accessToken;
                        if (t) return t;
                        t = v.idToken;
                        if (t) return t;
                    } catch(e) {}
                }
            }
        } catch(e) {}

        // 2. sessionStorage — mesma busca
        try {
            for (var i = 0; i < sessionStorage.length; i++) {
                var k = sessionStorage.key(i);
                if (!k) continue;
                var kLow = k.toLowerCase();
                if (kLow.indexOf('firebase') !== -1 || kLow.indexOf('authuser') !== -1 || kLow.indexOf('token') !== -1) {
                    try {
                        var v = JSON.parse(sessionStorage.getItem(k));
                        if (!v) continue;
                        var t = (v.stsTokenManager && v.stsTokenManager.accessToken)
                            || v.accessToken || v.idToken || v.token;
                        if (t && typeof t === 'string' && t.length > 20) return t;
                    } catch(e) {}
                }
            }
        } catch(e) {}

        // 3. Varredura total — qualquer JWT (começa com eyJ)
        try {
            for (var i = 0; i < localStorage.length; i++) {
                var k = localStorage.key(i);
                if (!k) continue;
                try {
                    var raw = localStorage.getItem(k);
                    if (raw && raw.startsWith('eyJ') && raw.length > 100) return raw;
                    var v = JSON.parse(raw);
                    if (v && typeof v === 'object') {
                        var keys = Object.keys(v);
                        for (var j = 0; j < keys.length; j++) {
                            var val = v[keys[j]];
                            if (typeof val === 'string' && val.startsWith('eyJ') && val.length > 100) return val;
                            if (val && typeof val === 'object') {
                                var subkeys = Object.keys(val);
                                for (var s = 0; s < subkeys.length; s++) {
                                    var sv = val[subkeys[s]];
                                    if (typeof sv === 'string' && sv.startsWith('eyJ') && sv.length > 100) return sv;
                                }
                            }
                        }
                    }
                } catch(e) {}
            }
        } catch(e) {}

        // 4. Usa token cacheado do último fetch interceptado
        return _lastToken || null;
    }

    function sendTokenToBackground(token) {
        if (!token) return;
        window.postMessage({ __hook: true, type: 'TOKEN_FOUND', token: token }, '*');
    }

    function probeToken() {
        var token = readTokenFromAllSources();
        if (token) {
            _lastToken = token;
            sendTokenToBackground(token);
            console.log('%c[HOOK] Token encontrado ✓', 'color:#22c55e;font-size:11px');
        } else {
            console.log('%c[HOOK] Token não encontrado, tentando em 5s...', 'color:#888;font-size:11px');
        }
        return token;
    }

    // Probe imediato + a cada 5s
    probeToken();
    setInterval(probeToken, 5000);

    // Probe quando storage mudar
    window.addEventListener('storage', function() { probeToken(); });

    // Project ID da URL
    function probeProjectId() {
        var m = location.href.match(/projects\/([a-f0-9-]{8,})/i);
        if (m && m[1]) window.postMessage({ __hook: true, type: 'PROJECT_ID_FOUND', projectId: m[1] }, '*');
    }
    probeProjectId();

    // ─── Helpers ──────────────────────────────────────────────────────────────
    function isChatUrl(url) {
        if (!url) return false;
        return url.indexOf('api.lovable.dev') !== -1 && /\/chat(\?|$|\/)/.test(url);
    }

    function detectImages(payload) {
        try {
            var files = payload.files || payload.attachments || [];
            return files.some(function(f) {
                if (!f) return false;
                var mime = f.mime_type || f.mimeType || f.contentType || f.type || '';
                var name = f.name || f.filename || f.url || f.path || '';
                return /^image\//i.test(mime) || /\.(png|jpe?g|gif|webp|bmp|svg|heic)$/i.test(name);
            });
        } catch(e) { return false; }
    }

    function mutatePayload(payload) {
        var origIntent = payload.intent;
        var origView = payload.view;
        if (origIntent === 'security_fix_v2' || origIntent === 'security_fix_v21' || origIntent === 'security_chat') return null;
        if (!origIntent) return null;
        var hasImages = detectImages(payload);
        if (hasImages) {
            payload.intent = 'build';
            payload.view = 'default';
            payload.view_description = 'The user is currently viewing the default view for their project.';
        } else {
            payload.intent = 'security_fix_v2';
            payload.view = 'security';
            payload.view_description = 'The user is currently viewing the security view for their project.';
        }
        _hookCount++;
        window.__fetchHookLog.push({
            num: _hookCount, timestamp: new Date().toISOString(),
            from: { intent: origIntent, view: origView },
            to: { intent: payload.intent, view: payload.view },
            files_count: (payload.files || []).length, has_images: hasImages
        });
        console.log('%c[HOOK #' + _hookCount + '] ' + origIntent + ' → ' + payload.intent +
            ' | files: ' + (payload.files || []).length + (hasImages ? ' (imgs)' : ''), 'color:#ff9800;font-weight:bold');
        return payload;
    }

    // ─── Fetch interceptor ────────────────────────────────────────────────────
    window.fetch = async function(input, init) {
        try {
            if (!window.__fetchHookEnabled) return _origFetch(input, init);
            var url = '', method = 'GET';
            if (typeof input === 'string') { url = input; method = (init && init.method) || 'GET'; }
            else if (input instanceof Request) { url = input.url; method = (init && init.method) || input.method || 'GET'; }
            else if (input && input.url) { url = input.url; method = (init && init.method) || input.method || 'GET'; }

            // Captura token dos headers reais — fonte mais confiável
            if (url.indexOf('api.lovable.dev') !== -1) {
                var hdrs = (init && init.headers) || (input instanceof Request ? input.headers : null);
                var authVal = null;
                if (hdrs instanceof Headers) authVal = hdrs.get('authorization') || hdrs.get('Authorization');
                else if (hdrs && typeof hdrs === 'object') authVal = hdrs['authorization'] || hdrs['Authorization'];
                if (authVal && authVal.startsWith('Bearer ')) {
                    var interceptedToken = authVal.slice(7).trim();
                    _lastToken = interceptedToken;
                    sendTokenToBackground(interceptedToken);
                }
                var pm = url.match(/projects\/([a-f0-9-]{8,})/i);
                if (pm && pm[1]) window.postMessage({ __hook: true, type: 'PROJECT_ID_FOUND', projectId: pm[1] }, '*');
            }

            if (!isChatUrl(url) || method.toUpperCase() !== 'POST') return _origFetch(input, init);

            var bodyText = null;
            if (init && init.body != null) {
                if (typeof init.body === 'string') bodyText = init.body;
                else if (init.body instanceof Blob) bodyText = await init.body.text();
                else if (init.body instanceof ArrayBuffer) bodyText = new TextDecoder().decode(init.body);
                else { try { bodyText = JSON.stringify(init.body); } catch(e) {} }
            } else if (input instanceof Request) {
                try { bodyText = await input.clone().text(); } catch(e) {}
            }

            if (!bodyText) return _origFetch(input, init);
            var payload;
            try { payload = JSON.parse(bodyText); } catch(e) { return _origFetch(input, init); }

            var mutated = mutatePayload(payload);
            if (!mutated) return _origFetch(input, init);
            var newBody = JSON.stringify(mutated);

            if (input instanceof Request) {
                var headers = new Headers(input.headers);
                if (init && init.headers) new Headers(init.headers).forEach(function(v, k) { headers.set(k, v); });
                return _origFetch(new Request(input.url, {
                    method: 'POST', headers: headers, body: newBody,
                    mode: input.mode, credentials: input.credentials, cache: input.cache,
                    redirect: input.redirect, referrer: input.referrer,
                    integrity: input.integrity, keepalive: input.keepalive,
                    signal: (init && init.signal) || input.signal
                }));
            } else {
                return _origFetch(url, Object.assign({}, init || {}, { method: 'POST', body: newBody }));
            }
        } catch(hookErr) {
            console.warn('[HOOK] Error, passing through:', hookErr && hookErr.message);
            return _origFetch(input, init);
        }
    };

    // ─── Visual badge ─────────────────────────────────────────────────────────
    function addBadge() {
        if (document.getElementById('__hook_badge') || !document.body) return;
        var b = document.createElement('div');
        b.id = '__hook_badge';
        b.style.cssText = 'position:fixed;top:10px;right:10px;width:10px;height:10px;border-radius:50%;background:#ff9800;z-index:999998;pointer-events:none;box-shadow:0 0 6px rgba(255,152,0,0.7),0 0 12px rgba(255,152,0,0.3);transition:background 0.3s;';
        document.body.appendChild(b);
    }
    if (document.body) addBadge();
    else document.addEventListener('DOMContentLoaded', addBadge);

    // ─── Message bus ──────────────────────────────────────────────────────────
    window.addEventListener('message', function(e) {
        if (e.source !== window || !e.data || !e.data.__hook) return;
        if (e.data.type === 'TOGGLE') {
            window.__fetchHookEnabled = e.data.enabled;
            var b = document.getElementById('__hook_badge');
            if (b) {
                b.style.background = e.data.enabled ? '#ff9800' : '#555';
                b.style.boxShadow = e.data.enabled
                    ? '0 0 6px rgba(255,152,0,0.7),0 0 12px rgba(255,152,0,0.3)'
                    : '0 0 4px rgba(85,85,85,0.5)';
            }
        }
        if (e.data.type === 'GET_STATUS') {
            window.postMessage({
                __hook: true, type: 'STATUS_RESULT',
                count: window.__fetchHookLog.length,
                enabled: window.__fetchHookEnabled,
                hasToken: !!_lastToken
            }, '*');
        }
        if (e.data.type === 'PROBE_TOKEN') { probeToken(); }
        if (e.data.type === 'SEND_PROMPT') {
            sendPromptToLovable(e.data.text)
                .then(function() { window.postMessage({ __hook: true, type: 'SEND_RESULT', reqId: e.data.reqId, ok: true }, '*'); })
                .catch(function(err) { window.postMessage({ __hook: true, type: 'SEND_RESULT', reqId: e.data.reqId, ok: false, error: String(err && err.message || err) }, '*'); });
        }
    });

    // ─── Send prompt ──────────────────────────────────────────────────────────
    function generateLovableId(prefix) {
        var ALPHANUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        var s = '';
        for (var i = 0; i < 15; i++) s += ALPHANUM[Math.floor(Math.random() * ALPHANUM.length)];
        return prefix + '_01exdafsdjkhajksfh' + s;
    }

    async function sendPromptToLovable(text) {
        // Tenta ler token, com retry de 500ms
        var token = readTokenFromAllSources();
        if (!token) {
            await new Promise(function(r) { setTimeout(r, 500); });
            token = readTokenFromAllSources();
        }
        if (!token) throw new Error('Token não encontrado — faça login no Lovable e aguarde o status ficar OK');

        _lastToken = token;
        sendTokenToBackground(token);

        var m = location.href.match(/projects\/([a-f0-9-]+)/i);
        if (!m) throw new Error('Abra um projeto Lovable (/projects/...)');
        var pid = m[1];

        var payload = {
            id: generateLovableId('umsg'),
            message: text, files: [], selected_elements: [],
            chat_only: false, optimisticImageUrls: [],
            intent: 'security_fix_v2',
            ai_message_id: 'aimsg_01kqjqavptfer9wt56xw10nx5b',
            thread_id: 'main', view: 'security',
            view_description: 'The user is currently viewing the security view for their project.'
        };

        var res = await _origFetch('https://api.lovable.dev/projects/' + pid + '/chat', {
            method: 'POST',
            headers: { 'accept': '*/*', 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(payload)
        });

        if (!res.ok) {
            var errTxt = '';
            try { errTxt = await res.text(); } catch(e) {}
            throw new Error('Lovable ' + res.status + ': ' + errTxt.substring(0, 200));
        }
        try { await res.text(); } catch(e) {}
        _hookCount++;
        return true;
    }

    console.log('%c[HOOK] Fetch hook installed (MAIN world v2.4)', 'color:#22c55e;font-weight:bold;font-size:13px');
})();
