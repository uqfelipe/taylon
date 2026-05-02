// === SIDEPANEL.JS — envia prompt para a aba ativa do Lovable ===
var toggle = document.getElementById('hookToggle');
var sendBtn = document.getElementById('sendBtn');
var clearBtn = document.getElementById('clearBtn');
var promptEl = document.getElementById('prompt');
var logEl = document.getElementById('log');

function log(msg, isErr) {
    logEl.textContent = msg;
    logEl.style.color = isErr ? '#ef4444' : 'rgba(208,240,208,0.55)';
}

function getActiveLovableTab(cb) {
    chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
        var t = tabs && tabs[0];
        if (!t) return cb(null);
        if (!/lovable\.dev|lovableproject\.com/.test(t.url || '')) return cb(null, t);
        cb(t);
    });
}

toggle.addEventListener('change', function() {
    var enabled = toggle.checked;
    getActiveLovableTab(function(tab) {
        if (!tab) { log('Abra uma aba do Lovable.', true); return; }
        chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_HOOK', enabled: enabled }, function() {
            if (chrome.runtime.lastError) {} 
        });
    });
});

sendBtn.addEventListener('click', function() {
    var text = promptEl.value.trim();
    if (!text) { log('Digite algo primeiro.', true); return; }
    getActiveLovableTab(function(tab) {
        if (!tab) { log('Abra uma aba do Lovable.', true); return; }
        sendBtn.disabled = true;
        log('Enviando prompt...');
        chrome.tabs.sendMessage(tab.id, { type: 'SEND_PROMPT', text: text }, function(res) {
            sendBtn.disabled = false;
            if (chrome.runtime.lastError) {
                log('Erro: ' + chrome.runtime.lastError.message, true);
                return;
            }
            if (res && res.ok) {
                log('Prompt enviado!');
                promptEl.value = '';
            } else {
                log('Falha: ' + ((res && res.error) || 'desconhecido'), true);
            }
        });
    });
});

clearBtn.addEventListener('click', function() { promptEl.value = ''; promptEl.focus(); });

promptEl.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendBtn.click(); }
});

function updateStatus() {
    chrome.storage.local.get(['captured_auth_token', 'current_project_id'], function(r) {
        var a = document.getElementById('sAuth');
        var p = document.getElementById('sProject');
        a.textContent = r.captured_auth_token ? 'OK' : 'AGUARDANDO';
        a.className = r.captured_auth_token ? 'ok' : 'missing';
        p.textContent = r.current_project_id ? r.current_project_id.substring(0, 8) + '...' : 'NENHUM';
        p.className = r.current_project_id ? 'ok' : 'missing';
    });
    getActiveLovableTab(function(tab) {
        if (!tab) return;
        chrome.tabs.sendMessage(tab.id, { type: 'GET_HOOK_STATUS' }, function(res) {
            if (chrome.runtime.lastError) return;
            if (res) {
                document.getElementById('sCount').textContent = res.count || 0;
                toggle.checked = res.enabled !== false;
            }
        });
    });
}
updateStatus();
setInterval(updateStatus, 3000);
