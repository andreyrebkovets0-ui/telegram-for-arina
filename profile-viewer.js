/* profile-viewer.js — просмотр чужого профиля (юз-номер, аватар, фон)
   Подключается после основного скрипта: <script src="/profile-viewer.js"></script> */
(function () {
    'use strict';

    var CSS = [
        '.pv-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,.55); backdrop-filter: blur(5px);',
        '  -webkit-backdrop-filter: blur(5px); display: flex; justify-content: center; align-items: center;',
        '  z-index: 1000; animation: pvFade .22s ease both; padding: 14px; }',
        '.pv-card { width: min(380px, 100%); max-height: calc(100vh - 28px); background: var(--bg-sec, #17212b);',
        '  color: var(--text, #f5f5f5); border-radius: 18px; overflow: hidden; overflow-y: auto;',
        '  box-shadow: 0 24px 60px rgba(0,0,0,.45); animation: pvPop .3s cubic-bezier(.34,1.4,.64,1) both; position: relative; }',
        '.pv-close { position: absolute; top: 10px; right: 10px; width: 34px; height: 34px; border-radius: 50%;',
        '  border: none; background: rgba(0,0,0,.35); color: #fff; font-size: 16px; cursor: pointer;',
        '  display: flex; align-items: center; justify-content: center; transition: background .15s, transform .15s; z-index: 2; }',
        '.pv-close:hover { background: rgba(0,0,0,.55); transform: scale(1.08); }',
        '.pv-banner { height: 118px; transition: height .3s ease; }',
        '.pv-avatar { width: 86px; height: 86px; margin: -44px auto 0; border-radius: 50%; border: 4px solid var(--bg-sec, #17212b);',
        '  background: linear-gradient(135deg, #5288c1, #2b5278); display: flex; align-items: center; justify-content: center;',
        '  font-size: 42px; position: relative; animation: pvAvatar .45s cubic-bezier(.34,1.56,.64,1) .08s both; }',
        '.pv-avatar-admin::after { content: ""; position: absolute; inset: 0; border-radius: 50%;',
        '  box-shadow: 0 0 0 3px rgba(250,204,21,.7); animation: pvGlow 2s ease-in-out infinite; }',
        '.pv-name { text-align: center; font-size: 19px; font-weight: 700; margin-top: 10px; padding: 0 16px;',
        '  animation: pvUp .35s ease .1s both; }',
        '.pv-star { color: #f59e0b; }',
        '.pv-tag { display: inline-block; margin-top: 4px; padding: 2px 10px; border-radius: 10px; font-size: 12px;',
        '  background: rgba(82,140,193,.18); color: var(--accent, #5288c1); font-weight: 600; }',
        '.pv-tag-admin { background: rgba(220,38,38,.18); color: #ef4444; }',
        '.pv-rows { margin: 14px 14px 10px; border-radius: 12px; overflow: hidden; }',
        '.pv-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 11px 14px;',
        '  font-size: 14px; background: var(--bg-main, #0e1621); cursor: default; opacity: 0; animation: pvUp .3s ease both; }',
        '.pv-row + .pv-row { border-top: 1px solid var(--border, rgba(255,255,255,.06)); }',
        '.pv-row:nth-child(1) { animation-delay: .12s; } .pv-row:nth-child(2) { animation-delay: .16s; }',
        '.pv-row:nth-child(3) { animation-delay: .2s; } .pv-row:nth-child(4) { animation-delay: .24s; }',
        '.pv-row:nth-child(5) { animation-delay: .28s; } .pv-row:nth-child(6) { animation-delay: .32s; }',
        '.pv-row:nth-child(7) { animation-delay: .36s; } .pv-row:nth-child(8) { animation-delay: .4s; }',
        '.pv-label { color: var(--muted, #7f91a4); font-size: 13px; flex-shrink: 0; }',
        '.pv-value { text-align: right; word-break: break-word; }',
        '.pv-copy { cursor: pointer; transition: color .15s; }',
        '.pv-copy:hover { color: var(--accent, #5288c1); }',
        '.pv-copy.ok { color: #22c55e; }',
        '.pv-bg-note { text-align: center; font-size: 12px; color: var(--muted, #7f91a4); padding: 0 16px 14px; }',
        '.pv-footer { padding: 0 14px 16px; }',
        '.pv-footer button { width: 100%; padding: 11px; border: none; border-radius: 10px; font-size: 15px; font-weight: 600;',
        '  background: var(--accent, #5288c1); color: #fff; cursor: pointer; transition: transform .15s, opacity .15s; }',
        '.pv-footer button:hover { opacity: .9; } .pv-footer button:active { transform: scale(.97); }',
        '.pv-loading { padding: 46px 0 50px; display: flex; flex-direction: column; align-items: center; gap: 14px; }',
        '.pv-spinner { width: 38px; height: 38px; border-radius: 50%; border: 3px solid rgba(82,140,193,.25);',
        '  border-top-color: var(--accent, #5288c1); animation: pvSpin .8s linear infinite; }',
        '.pv-loading span { color: var(--muted, #7f91a4); font-size: 14px; }',
        '.pv-error { padding: 40px 20px; text-align: center; color: #ef4444; font-size: 15px; }',
        '@keyframes pvFade { from { opacity: 0; } to { opacity: 1; } }',
        '@keyframes pvPop { from { opacity: 0; transform: translateY(26px) scale(.92); } to { opacity: 1; transform: none; } }',
        '@keyframes pvAvatar { from { opacity: 0; transform: scale(.4); } to { opacity: 1; transform: scale(1); } }',
        '@keyframes pvUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }',
        '@keyframes pvSpin { to { transform: rotate(360deg); } }',
        '@keyframes pvGlow { 0%, 100% { opacity: .5; } 50% { opacity: 1; } }',
        '@media (prefers-reduced-motion: reduce) {',
        '  .pv-backdrop, .pv-card, .pv-avatar, .pv-name, .pv-row { animation: none; opacity: 1; }',
        '  .pv-spinner { animation: pvSpin 1.4s linear infinite; } }'
    ].join('\n');

    var styleEl = document.createElement('style');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    var current = null;

    function el(tag, cls, text) {
        var node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function closeViewer() {
        if (!current) return;
        var node = current;
        current = null;
        node.style.animation = 'pvFade .18s ease reverse both';
        node.firstChild.style.animation = 'pvPop .18s ease reverse both';
        setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 190);
    }

    function openBackdrop(card) {
        var backdrop = el('div', 'pv-backdrop');
        backdrop.appendChild(card);
        backdrop.addEventListener('click', function (e) { if (e.target === backdrop) closeViewer(); });
        document.body.appendChild(backdrop);
        current = backdrop;
        return backdrop;
    }

    function showLoading() {
        closeViewer();
        var card = el('div', 'pv-card');
        var box = el('div', 'pv-loading');
        box.appendChild(el('div', 'pv-spinner'));
        box.appendChild(el('span', null, 'Загрузка профиля...'));
        card.appendChild(box);
        openBackdrop(card);
    }

    function showError(msg) {
        closeViewer();
        var card = el('div', 'pv-card');
        var box = el('div', 'pv-error', msg || 'Не удалось загрузить профиль');
        card.appendChild(box);
        openBackdrop(card);
    }

    function row(label, value, copyable) {
        var r = el('div', 'pv-row');
        r.appendChild(el('span', 'pv-label', label));
        var v = el('span', 'pv-value' + (copyable ? ' pv-copy' : ''), value);
        r.appendChild(v);
        if (copyable) {
            v.title = 'Нажмите, чтобы скопировать';
            v.addEventListener('click', function () {
                var done = function () {
                    v.classList.add('ok');
                    v.textContent = 'Скопировано ✓';
                    setTimeout(function () { v.classList.remove('ok'); v.textContent = value; }, 1200);
                };
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(value).then(done, function () {});
                } else {
                    var ta = document.createElement('textarea');
                    ta.value = value; document.body.appendChild(ta); ta.select();
                    try { document.execCommand('copy'); } catch (e) {}
                    document.body.removeChild(ta); done();
                }
            });
        }
        return r;
    }

    function renderProfile(d) {
        var card = el('div', 'pv-card');
        var closeBtn = el('button', 'pv-close', '✕');
        closeBtn.addEventListener('click', closeViewer);
        card.appendChild(closeBtn);

        var banner = el('div', 'pv-banner');
        banner.style.background = d.bg && d.bg.color ? d.bg.color : 'linear-gradient(135deg, #2b5278, #5288c1)';
        card.appendChild(banner);

        var avatar = el('div', 'pv-avatar' + (d.isAdmin ? ' pv-avatar-admin' : ''), d.avatar || d.name.charAt(0));
        card.appendChild(avatar);

        var nameWrap = el('div', null);
        nameWrap.style.cssText = 'text-align:center; padding:0 16px;';
        var nameEl = el('div', 'pv-name');
        nameEl.appendChild(document.createTextNode(d.name));
        if (d.isPremium) {
            var star = el('span', 'pv-star', ' ★');
            star.title = 'Telegram Premium';
            nameEl.appendChild(star);
        }
        nameWrap.appendChild(nameEl);

        var tags = el('div', null);
        tags.style.cssText = 'text-align:center; margin-top:6px;';
        if (d.username) tags.appendChild(el('span', 'pv-tag', '@' + d.username));
        if (d.isAdmin) tags.appendChild(el('span', 'pv-tag pv-tag-admin', '👑 Создатель'));
        if (tags.childNodes.length) nameWrap.appendChild(tags);
        card.appendChild(nameWrap);

        var rows = el('div', 'pv-rows');
        rows.appendChild(row('Юз-номер', '#' + d.userNum, true));
        rows.appendChild(row('Телефон', d.displayPhone || d.phone, true));
        if (d.bio) rows.appendChild(row('О себе', d.bio));
        rows.appendChild(row('Premium', d.isPremium ? 'Подключён ★' : 'Нет'));
        rows.appendChild(row('Звёзды', String(d.stars).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')));
        rows.appendChild(row('NFT', String(d.nftCount)));
        rows.appendChild(row('Подарки', String(d.giftsCount - d.nftCount)));
        card.appendChild(rows);

        if (d.bg && d.bg.from && d.bg.from !== 'Стандарт') {
            card.appendChild(el('div', 'pv-bg-note', 'Фон профиля: ' + d.bg.from));
        }

        var footer = el('div', 'pv-footer');
        var btn = el('button', null, 'Закрыть');
        btn.addEventListener('click', closeViewer);
        footer.appendChild(btn);
        card.appendChild(footer);

        openBackdrop(card);
    }

    function openUserProfile(query) {
        if (!query) return;
        showLoading();
        fetch('/api/profile/view?q=' + encodeURIComponent(query))
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (data && data.error) { showError(data.error); return; }
                renderProfile(data);
            })
            .catch(function () { showError('Не удалось загрузить профиль'); });
    }

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeViewer();
    });

    window.openUserProfile = openUserProfile;
    window.closeUserProfile = closeViewer;
})();
