// === CONTENT.JS — Bridge popup/sidepanel ↔ hook (MAIN world) ===
(function() {
'use strict';

// ─── Recebe mensagens do hook (MAIN world) via postMessage ────────────────────
window.addEventListener('message', function(e) {
    if (e.source !== window || !e.data || !e.data.__hook) return;

    // Token capturado pelo hook → salva no storage via background
    if (e.data.type === 'TOKEN_FOUND' && e.data.token) {
        chrome.runtime.sendMessage({
            type: 'SAVE_TOKEN',
            token: e.data.token
        }).catch(function() {});
    }

    // Project ID capturado pelo hook → salva no storage via background
    if (e.data.type === 'PROJECT_ID_FOUND' && e.data.projectId) {
        chrome.runtime.sendMessage({
            type: 'SAVE_PROJECT_ID',
            projectId: e.data.projectId
        }).catch(function() {});
    }
});

// ─── Recebe mensagens do popup/sidepanel via chrome.runtime ──────────────────
chrome.runtime.onMessage.addListener(function(msg, sender, sendResponse) {
    if (msg.type === 'TOGGLE_HOOK') {
        window.postMessage({ __hook: true, type: 'TOGGLE', enabled: msg.enabled }, '*');
        sendResponse({ ok: true });
        return;
    }

    if (msg.type === 'PROBE_TOKEN') {
        // Pede pro hook fazer probe imediato do token
        window.postMessage({ __hook: true, type: 'PROBE_TOKEN' }, '*');
        sendResponse({ ok: true });
        return;
    }

    if (msg.type === 'GET_HOOK_STATUS') {
        var handler = function(e) {
            if (e.source !== window || !e.data || !e.data.__hook || e.data.type !== 'STATUS_RESULT') return;
            window.removeEventListener('message', handler);
            sendResponse({ count: e.data.count, enabled: e.data.enabled });
        };
        window.addEventListener('message', handler);
        window.postMessage({ __hook: true, type: 'GET_STATUS' }, '*');
        setTimeout(function() {
            window.removeEventListener('message', handler);
            try { sendResponse({ count: 0, enabled: true }); } catch(e) {}
        }, 800);
        return true;
    }

    if (msg.type === 'SEND_PROMPT') {
        var reqId = 'r_' + Date.now() + '_' + Math.random().toString(36).slice(2);
        var handler = function(e) {
            if (e.source !== window || !e.data || !e.data.__hook || e.data.type !== 'SEND_RESULT' || e.data.reqId !== reqId) return;
            window.removeEventListener('message', handler);
            sendResponse({ ok: e.data.ok, error: e.data.error });
        };
        window.addEventListener('message', handler);
        window.postMessage({ __hook: true, type: 'SEND_PROMPT', reqId: reqId, text: msg.text }, '*');
        setTimeout(function() {
            window.removeEventListener('message', handler);
            try { sendResponse({ ok: false, error: 'timeout' }); } catch(e) {}
        }, 30000);
        return true;
    }
});

})();
