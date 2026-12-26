/* =========================================================
   PROFILE VIEWER — просмотр чужих профилей как в Telegram
   Установка: положите файл рядом с index.html и добавьте
   перед </body> в index.html:
       <script src="profile-viewer.js"></script>
   Открытие профиля из кода:  openUserProfile('+79001234567')
   или                        openUserProfile('@username')
   Автоматическая привязка: клики по любому элементу с
   атрибутами data-user-phone / data-username открывают профиль.
   ========================================================= */
(function () {
    const css = `
    .pv-overlay { position: fixed; inset: 0; background: rgba(0,0,0,.55); z-index: 9999;
        display: flex; align-items: center; justify-content: center; opacity: 0; transition: opacity .2s; }
    .pv-overlay.pv-open { opacity: 1; }
    .pv-card { width: 340px; max-width: 92vw; background: #17212b; border-radius: 16px; overflow: hidden;
        box-shadow: 0 16px 48px rgba(0,0,0,.5); transform: translateY(12px); transition: transform .2s;
        color: #fff; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
    .pv-overlay.pv-open .pv-card { transform: translateY(0); }
    .pv-header { position: relative; height: 150px; display: flex; align-items: center; justify-content: center; }
    .pv-avatar { width: 96px; height: 96px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
        font-size: 44px; background: rgba(255,255,255,.22); border: 3px solid rgba(255,255,255,.65);
        box-shadow: 0 4px 18px rgba(0,0,0,.35); user-select: none; }
    .pv-close { position: absolute; top: 8px; right: 10px; background: rgba(0,0,0,.3); border: none; color: #fff;
        font-size: 20px; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; }
    .pv-close:hover { background: rgba(255,255,255,.2); }
    .pv-body { padding: 0 20px 16px; }
    .pv-name { font-size: 20px; font-weight: 600; margin-top: -24px; position: relative;
        text-align: center; text-shadow: 0 1px 6px rgba(0,0,0,.6); }
    .pv-name .pv-star { color: #fdd835; }
    .pv-username { text-align: center; color: #62a8ff; font-size: 14px; margin-top: 2px; }
    .pv-bio { text-align: center; color: #aebac9; font-size: 14px; margin: 10px 0 2px; white-space: pre-wrap; }
    .pv-row { display: flex; justify-content: space-between; align-items: center; padding: 9px 2px;
        border-top: 1px solid rgba(255,255,255,.07); font-size: 14px; }
    .pv-row:first-of-type { margin-top: 12px; }
    .pv-key { color: #aebac9; }
    .pv-val { color: #fff; font-weight: 500; text-align: right; }
    .pv-val.pv-prem { color: #fdd835; }
    .pv-bgline { margin-top: 10px; font-size: 12px; color: #aebac9; text-align: center; }
    .pv-bgdot { display: inline-block; width: 12px; height: 12px; border-radius: 50%; vertical-align: -2px; margin-right: 6px; }
    .pv-err { padding: 24px; color: #ff8a80; text-align: center; font-size: 14px; }
    @media (prefers-color-scheme: light) {
        .pv-card { background: #fff; }
        .pv-row { border-top-color: rgba(0,0,0,.08); }
        .pv-key { color: #707579; }
        .pv-bio, .pv-bgline { color: #707579; }
    }`;

    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);

    const overlay = document.createElement('div');
    overlay.className = 'pv-overlay';
    document.body.appendChild(overlay);

    function close() { overlay.classList.remove('pv-open'); setTimeout(() => overlay.innerHTML = '', 200); }
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

    async function openUserProfile(query) {
        overlay.innerHTML = '<div class="pv-card"><div class="pv-err">Загрузка…</div></div>';
        overlay.classList.add('pv-open');
        try {
            const res = await fetch('/api/profile/view?q=' + encodeURIComponent(query));
            const data = await res.json();
            if (!res.ok) {
                overlay.querySelector('.pv-err').textContent = data.error || 'Профиль не найден';
                return;
            }
            overlay.innerHTML = `
            <div class="pv-card">
                <div class="pv-header" style="background:${data.bgColor}">
                    <div class="pv-avatar">${data.avatarEmoji}</div>
                    <button class="pv-close" aria-label="Закрыть">✕</button>
                </div>
                <div class="pv-body">
                    <div class="pv-name">${escapeHtml(data.name)}${data.isPremium ? ' <span class="pv-star">★</span>' : ''}</div>
                    ${data.username ? `<div class="pv-username">@${escapeHtml(data.username)}</div>` : ''}
                    ${data.bio ? `<div class="pv-bio">${escapeHtml(data.bio)}</div>` : ''}
                    <div class="pv-row"><span class="pv-key">Юз-номер</span><span class="pv-val">${data.userId}</span></div>
                    <div class="pv-row"><span class="pv-key">Телефон</span><span class="pv-val">${escapeHtml(data.displayPhone || data.phone)}</span></div>
                    <div class="pv-row"><span class="pv-key">Premium</span><span class="pv-val ${data.isPremium ? 'pv-prem' : ''}">${data.isPremium ? '★ Активен' : '—'}</span></div>
                    <div class="pv-row"><span class="pv-key">Звёзды</span><span class="pv-val">${data.stars}</span></div>
                    <div class="pv-row"><span class="pv-key">Подарки / NFT</span><span class="pv-val">${data.giftsCount} / ${data.nftCount}</span></div>
                    ${data.isAdmin ? '<div class="pv-row"><span class="pv-key">Роль</span><span class="pv-val">🛡️ Админ</span></div>' : ''}
                    <div class="pv-bgline"><span class="pv-bgdot" style="background:${data.bgColor}"></span>Фон профиля: ${escapeHtml(data.bgName)} · ${escapeHtml(data.bgRarity)}</div>
                </div>
            </div>`;
            overlay.querySelector('.pv-close').onclick = close;
        } catch (e) {
            overlay.querySelector('.pv-err').textContent = 'Ошибка сети: ' + e.message;
        }
    }

    function escapeHtml(s) {
        return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    // Автоматическая привязка: data-user-phone / data-username
    document.addEventListener('click', (e) => {
        const el = e.target.closest('[data-user-phone],[data-username]');
        if (el) {
            e.preventDefault();
            e.stopPropagation();
            openUserProfile(el.getAttribute('data-user-phone') || el.getAttribute('data-username'));
        }
    });

    window.openUserProfile = openUserProfile;
})();
