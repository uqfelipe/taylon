// === BACKGROUND.JS ===
// Recebe token e project ID do content.js e salva no storage local.

// ─── Listener principal: recebe dados do content.js ──────────────────────────
chrome.runtime.onMessage.addListener(function(msg, sender, sendResponse) {
    // Valida que veio de uma aba real (não de popup/sidepanel)
    var isFromTab = sender && sender.tab && sender.tab.id;

    if (msg.type === 'SAVE_TOKEN' && msg.token) {
        chrome.storage.local.set({
            captured_auth_token: msg.token,
            token_captured_at: Date.now()
        });
        if (isFromTab) {
            chrome.storage.local.set({ token_tab_id: sender.tab.id });
        }
        sendResponse({ ok: true });
        return;
    }

    if (msg.type === 'SAVE_PROJECT_ID' && msg.projectId) {
        chrome.storage.local.set({ current_project_id: msg.projectId });
        sendResponse({ ok: true });
        return;
    }

    return false;
});

// ─── Side Panel ───────────────────────────────────────────────────────────────
try {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(function() {});
} catch(e) {}
