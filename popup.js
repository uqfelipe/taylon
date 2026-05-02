var toggle = document.getElementById('hookToggle');

toggle.addEventListener('change', function() {
    var enabled = toggle.checked;
    chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
        if (tabs[0]) {
            chrome.tabs.sendMessage(tabs[0].id, { type: 'TOGGLE_HOOK', enabled: enabled });
        }
    });
    updateBadge(enabled);
});

function updateBadge(enabled) {
    var badge = document.getElementById('badgeStatus');
    var dot = document.getElementById('badgeDot');
    var text = document.getElementById('badgeText');
    if (enabled) {
        badge.className = 'badge';
        dot.className = 'dot';
        text.textContent = 'FETCH HOOK';
    } else {
        badge.className = 'badge off';
        dot.className = 'dot off';
        text.textContent = 'DISABLED';
    }
}

function updateStatus() {
    chrome.storage.local.get(['captured_auth_token', 'current_project_id'], function(r) {
        var a = document.getElementById('sAuth');
        var p = document.getElementById('sProject');
        a.textContent = r.captured_auth_token ? 'OK' : 'AGUARDANDO';
        a.className = 'status-value ' + (r.captured_auth_token ? 'ok' : 'missing');
        p.textContent = r.current_project_id ? r.current_project_id.substring(0, 8) + '...' : 'NENHUM';
        p.className = 'status-value ' + (r.current_project_id ? 'ok' : 'missing');
    });
    chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
        if (tabs[0]) {
            chrome.tabs.sendMessage(tabs[0].id, { type: 'GET_HOOK_STATUS' }, function(res) {
                if (chrome.runtime.lastError) return;
                if (res) {
                    document.getElementById('sCount').textContent = res.count || 0;
                    toggle.checked = res.enabled !== false;
                    updateBadge(res.enabled !== false);
                }
            });
        }
    });
}
updateStatus();
setInterval(updateStatus, 3000);
