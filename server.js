const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const sqlite3 = require('sqlite3');
const { open } = require('sqlite');
const bcrypt = require('bcryptjs');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: "*", methods: ["GET", "POST"] }
});

app.use(express.json());
app.use(express.static(__dirname));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

const ADMIN_PHONE = '+88800000000';

// Расширенный каталог NFT и подарков
const GIFT_TEMPLATES = [
    { id: 'doshirak', icon: '🍜', name: 'Золотой Доширак', type: 'NFT', price: 5000 },
    { id: 'pepe', icon: '🐸', name: 'Plush Pepe', type: 'NFT', price: 15000 },
    { id: 'cap', icon: '🧢', name: 'Durov’s Cap', type: 'NFT', price: 10000 },
    { id: 'shard', icon: '🌟', name: 'Astral Shard', type: 'NFT', price: 12000 },
    { id: 'skull', icon: '💀', name: 'Electric Skull', type: 'NFT', price: 8000 },
    { id: 'watch', icon: '⌚', name: 'Swiss Watch', type: 'NFT', price: 7500 },
    { id: 'ring', icon: '💍', name: 'Diamond Ring', type: 'NFT', price: 6000 },
    { id: 'crystal', icon: '🔮', name: 'Crystal Ball', type: 'NFT', price: 5500 },
    { id: 'lootbag', icon: '💰', name: 'Loot Bag', type: 'NFT', price: 9000 },
    { id: 'erose', icon: '🥀', name: 'Eternal Rose', type: 'NFT', price: 4500 },
    { id: 'helmet', icon: '🪖', name: 'Neko Helmet', type: 'NFT', price: 6500 },
    { id: 'perfume', icon: '🧴', name: 'Perfume Bottle', type: 'NFT', price: 4000 },
    { id: 'cigar', icon: '🚬', name: 'Vintage Cigar', type: 'NFT', price: 3500 },
    { id: 'iongem', icon: '💎', name: 'Ion Gem', type: 'NFT', price: 11000 },
    { id: 'bear', icon: '🧸', name: 'Плюшевый мишка', type: 'Подарок', price: 15 },
    { id: 'heart', icon: '💝', name: 'Сердце', type: 'Подарок', price: 15 },
    { id: 'rose', icon: '🌹', name: 'Красная роза', type: 'Подарок', price: 25 },
    { id: 'cake', icon: '🎂', name: 'Праздничный торт', type: 'Подарок', price: 50 },
    { id: 'champagne', icon: '🍾', name: 'Шампанское', type: 'Подарок', price: 50 },
    { id: 'rocket', icon: '🚀', name: 'Ракета', type: 'Подарок', price: 100 },
    { id: 'trophy', icon: '🏆', name: 'Кубок победителя', type: 'Подарок', price: 150 },
    { id: 'diamond', icon: '💠', name: 'Бриллиант', type: 'Подарок', price: 250 }
];

const BACKGROUNDS = [
    { name: 'Обычный графит', color: '#2b3948', rarity: 'Обычный (50%)', weight: 50 },
    { name: 'Изумрудный лес', color: 'linear-gradient(135deg, #065f46, #047857)', rarity: 'Редкий (30%)', weight: 30 },
    { name: 'Королевский аметист', color: 'linear-gradient(135deg, #581c87, #7e22ce)', rarity: 'Эпический (15%)', weight: 15 },
    { name: 'Солнечное золото', color: 'linear-gradient(135deg, #b45309, #f59e0b)', rarity: 'Легендарный (5%)', weight: 5 }
];

function mintGift(templateId, serialNumber) {
    const tpl = GIFT_TEMPLATES.find(g => g.id === templateId) || GIFT_TEMPLATES[0];
    if (tpl.type !== 'NFT') {
        return { ...tpl, serial: null, bgName: 'Стандарт', bgColor: '#182533', rarity: 'Базовый' };
    }
    const roll = Math.random() * 100;
    let cumulative = 0;
    let selectedBg = BACKGROUNDS[0];
    for (const bg of BACKGROUNDS) {
        cumulative += bg.weight;
        if (roll <= cumulative) {
            selectedBg = bg;
            break;
        }
    }
    return {
        ...tpl,
        serial: `#${String(serialNumber).padStart(4, '0')}`,
        bgName: selectedBg.name,
        bgColor: selectedBg.color,
        rarity: selectedBg.rarity
    };
}

let db;
const normalize = (p) => (p || '').replace(/\s+/g, '').trim();
const normalizeUsername = (u) => (u || '').replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase();

// Юз-номер: постоянный номер пользователя (как в Telegram)
const AVATAR_EMOJI = ['🐳','🎩','🦈','🦊','🐼','🦁','🐨','🐯','🦉','🐙','🦄','🐸','🐺','🦅','🐲','🌟'];
const RARITY_ORDER = ['Легендарный', 'Эпический', 'Редкий', 'Обычный'];

async function assignMissingUserNums() {
    const missing = await db.all(`SELECT phone FROM users WHERE userNum IS NULL`);
    if (!missing.length) return;
    const row = await db.get(`SELECT MAX(userNum) AS mx FROM users`);
    let next = (row && row.mx) ? row.mx : 100000;
    for (const u of missing) {
        next += 1;
        await db.run(`UPDATE users SET userNum = ? WHERE phone = ?`, [next, u.phone]);
    }
}

function pickAvatar(userNum) {
    return AVATAR_EMOJI[userNum % AVATAR_EMOJI.length];
}

// Фон профиля = лучший (самый редкий) NFT из инвентаря
function pickProfileBackground(inventory) {
    const items = JSON.parse(inventory || '[]');
    let best = null;
    for (const it of items) {
        if (!it || !it.bgColor || it.rarity === 'Базовый') continue;
        if (!best || RARITY_ORDER.indexOf(it.rarity) < RARITY_ORDER.indexOf(best.rarity)) best = it;
    }
    if (best) return { color: best.bgColor, from: best.name };
    return { color: 'linear-gradient(135deg, #2b5278, #5288c1)', from: 'Стандарт' };
}

async function getNextSerial() {
    const row = await db.get(`SELECT val FROM counters WHERE key = 'nft_serial'`);
    const current = row ? row.val : 1;
    await db.run(`UPDATE counters SET val = ? WHERE key = 'nft_serial'`, [current + 1]);
    return current;
}

// Проверка номера при входе
app.post('/api/check-phone', async (req, res) => {
    try {
        const clean = normalize(req.body.phone);
        if (clean.length < 5) return res.status(400).json({ error: 'Введите корректный номер телефона' });
        const user = await db.get(`SELECT phone FROM users WHERE phone = ?`, [clean]);
        res.json({ exists: !!user });
    } catch (e) {
        res.status(500).json({ error: 'Ошибка сервера: ' + e.message });
    }
});

// Авторизация / Регистрация
app.post('/api/auth', async (req, res) => {
    try {
        const { rawPhone, pin } = req.body;
        const clean = normalize(rawPhone);
        if (!pin || pin.length < 4) return res.status(400).json({ error: 'Облачный ПИН-код должен быть от 4 символов' });

        let user = await db.get(`SELECT * FROM users WHERE phone = ?`, [clean]);

        if (user) {
            const valid = await bcrypt.compare(pin, user.pinHash);
            if (!valid) return res.status(401).json({ error: 'Неверный облачный ПИН-код!' });
        } else {
            const pinHash = await bcrypt.hash(pin, 10);
            const isAdmin = (clean === ADMIN_PHONE);
            let startInventory = [];

            if (isAdmin) {
                for (const tpl of GIFT_TEMPLATES) {
                    const serial = await getNextSerial();
                    startInventory.push(mintGift(tpl.id, serial));
                }
            } else {
                startInventory.push(mintGift('bear', null));
            }

            const defaultUsername = isAdmin ? 'founder' : 'user_' + clean.slice(-4) + Math.floor(10 + Math.random() * 89);

            await db.run(
                `INSERT INTO users (phone, displayPhone, username, name, bio, pinHash, isPremium, stars, inventory) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    clean,
                    rawPhone.trim(),
                    defaultUsername,
                    isAdmin ? 'Founder / Admin' : 'User ' + clean.slice(-4),
                    isAdmin ? 'Создатель мессенджера' : 'Привет! Я использую Telegram.',
                    pinHash,
                    isAdmin ? 1 : 0,
                    isAdmin ? 999999 : 250,
                    JSON.stringify(startInventory)
                ]
            );
            user = await db.get(`SELECT * FROM users WHERE phone = ?`, [clean]);
            io.emit('refresh_chats');
        }

        res.json({
            user: {
                phone: user.phone,
                displayPhone: user.displayPhone,
                username: user.username || '',
                name: user.name,
                bio: user.bio || '',
                isPremium: !!user.isPremium,
                stars: user.stars,
                inventory: JSON.parse(user.inventory),
                isAdmin: user.phone === ADMIN_PHONE
            },
            templates: GIFT_TEMPLATES
        });
    } catch (e) {
        res.status(500).json({ error: 'Ошибка авторизации: ' + e.message });
    }
});

// Глобальный поиск пользователей по @username или номеру телефона
app.get('/api/search', async (req, res) => {
    try {
        await assignMissingUserNums();
        const q = (req.query.q || '').trim();
        if (!q) return res.json([]);

        const cleanUser = normalizeUsername(q);
        const cleanPhone = normalize(q);

        let users = [];
        if (q.startsWith('@') && cleanUser) {
            users = await db.all(
                `SELECT phone, displayPhone, username, name, bio, isPremium, userNum FROM users WHERE username LIKE ? LIMIT 20`,
                [`%${cleanUser}%`]
            );
        } else {
            const byUser = cleanUser ? `%${cleanUser}%` : '___none___';
            const byPhone = cleanPhone.length >= 3 ? `%${cleanPhone}%` : '___none___';
            users = await db.all(
                `SELECT phone, displayPhone, username, name, bio, isPremium, userNum FROM users WHERE username LIKE ? OR phone LIKE ? OR name LIKE ? LIMIT 20`,
                [byUser, byPhone, `%${q}%`]
            );
        }
        res.json(users);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Просмотр чужого профиля: юз-номер, аватар, фон, статы
app.get('/api/profile/view', async (req, res) => {
    try {
        await assignMissingUserNums();
        const q = (req.query.q || '').trim();
        const cleanPhone = normalize(q);
        const cleanUser = normalizeUsername(q);
        const user = await db.get(`SELECT * FROM users WHERE phone = ? OR username = ?`, [cleanPhone, cleanUser]);
        if (!user) return res.status(404).json({ error: 'Пользователь не найден' });

        const userNum = user.userNum || await assignMissingUserNums();
        const inv = JSON.parse(user.inventory || '[]');
        const bg = pickProfileBackground(user.inventory);

        res.json({
            userNum: user.userNum,
            avatar: pickAvatar(user.userNum),
            phone: user.phone,
            displayPhone: user.displayPhone,
            name: user.name,
            username: user.username || '',
            bio: user.bio || '',
            isPremium: !!user.isPremium,
            isAdmin: user.phone === ADMIN_PHONE,
            stars: user.stars,
            giftsCount: inv.length,
            nftCount: inv.filter(i => i.type === 'NFT').length,
            bg
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Обновление настроек профиля
app.post('/api/profile/update', async (req, res) => {
    try {
        const { phone, name, username, bio, newPin } = req.body;
        const clean = normalize(phone);
        const user = await db.get(`SELECT * FROM users WHERE phone = ?`, [clean]);
        if (!user) return res.status(404).json({ error: 'Пользователь не найден' });

        let cleanUser = normalizeUsername(username);
        if (cleanUser) {
            if (cleanUser.length < 3) return res.status(400).json({ error: 'Юзернейм должен быть от 3 символов (латиница, цифры, _)' });
            const existing = await db.get(`SELECT phone FROM users WHERE username = ? AND phone != ?`, [cleanUser, clean]);
            if (existing) return res.status(400).json({ error: 'Этот @username уже занят другим пользователем!' });
        } else {
            cleanUser = user.username;
        }

        const updatedName = (name || '').trim() || user.name;
        const updatedBio = (bio || '').trim();
        let pinHash = user.pinHash;

        if (newPin && newPin.trim().length > 0) {
            if (newPin.trim().length < 4) return res.status(400).json({ error: 'Новый ПИН-код должен быть от 4 символов' });
            pinHash = await bcrypt.hash(newPin.trim(), 10);
        }

        await db.run(
            `UPDATE users SET name = ?, username = ?, bio = ?, pinHash = ? WHERE phone = ?`,
            [updatedName, cleanUser, updatedBio, pinHash, clean]
        );

        io.emit('refresh_chats');
        res.json({
            success: true,
            name: updatedName,
            username: cleanUser,
            bio: updatedBio
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Получение списка чатов (пользователи + группы/каналы)
app.get('/api/chats', async (req, res) => {
    await assignMissingUserNums();
    const users = await db.all(`SELECT phone, displayPhone, username, name, bio, isPremium, userNum FROM users`);
    const rooms = await db.all(`SELECT * FROM rooms ORDER BY id DESC`);
    res.json({ users, rooms });
});

// Создание группы или канала
app.post('/api/rooms/create', async (req, res) => {
    try {
        const { title, type, creatorPhone, avatar } = req.body;
        if (!title || !title.trim()) return res.status(400).json({ error: 'Введите название' });

        const roomId = 'room_' + Date.now();
        await db.run(
            `INSERT INTO rooms (id, title, type, creatorPhone, avatar) VALUES (?, ?, ?, ?, ?)`,
            [roomId, title.trim(), type === 'channel' ? 'channel' : 'group', normalize(creatorPhone), avatar || (type === 'channel' ? '📢' : '👥')]
        );
        io.emit('refresh_chats');
        res.json({ success: true, roomId });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// История сообщений
app.get('/api/messages', async (req, res) => {
    const { u1, target } = req.query;
    let msgs = [];
    if (target.startsWith('room_')) {
        msgs = await db.all(
            `SELECT m.*, u.name as senderName, u.username as senderUsername FROM messages m LEFT JOIN users u ON m.sender = u.phone WHERE m.receiver = ? ORDER BY m.id ASC`,
            [target]
        );
    } else {
        msgs = await db.all(
            `SELECT m.*, u.name as senderName, u.username as senderUsername FROM messages m LEFT JOIN users u ON m.sender = u.phone WHERE (m.sender = ? AND m.receiver = ?) OR (m.sender = ? AND m.receiver = ?) ORDER BY m.id ASC`,
            [u1, target, target, u1]
        );
    }
    res.json(msgs.map(m => ({ ...m, gift: m.gift ? JSON.parse(m.gift) : null })));
});

// Админ-панель (поиск по номеру или @username)
app.post('/api/admin/grant', async (req, res) => {
    const { adminPhone, targetQuery, addStars, grantPremium, grantGiftId } = req.body;
    if (normalize(adminPhone) !== ADMIN_PHONE) {
        return res.status(403).json({ error: 'Доступ запрещён' });
    }

    const q = (targetQuery || '').trim();
    const cleanPhone = normalize(q);
    const cleanUser = normalizeUsername(q);

    const targetUser = await db.get(
        `SELECT * FROM users WHERE phone = ? OR username = ?`,
        [cleanPhone, cleanUser]
    );
    if (!targetUser) return res.status(404).json({ error: 'Пользователь с таким номером или @username не найден' });

    let newStars = targetUser.stars + (parseInt(addStars) || 0);
    let newPremium = grantPremium ? 1 : targetUser.isPremium;
    let inv = JSON.parse(targetUser.inventory);

    if (grantGiftId) {
        const serial = await getNextSerial();
        inv.push(mintGift(grantGiftId, serial));
    }

    await db.run(
        `UPDATE users SET stars = ?, isPremium = ?, inventory = ? WHERE phone = ?`,
        [newStars, newPremium, JSON.stringify(inv), targetUser.phone]
    );

    io.to(targetUser.phone).emit('profile_updated', {
        stars: newStars,
        isPremium: !!newPremium,
        inventory: inv
    });
    io.emit('refresh_chats');

    res.json({ success: true, message: `Ресурсы выданы: ${targetUser.name} (@${targetUser.username || targetUser.displayPhone})` });
});

// WebSockets
io.on('connection', (socket) => {
    socket.on('join', (phone) => socket.join(phone));

    socket.on('send_message', async ({ sender, receiver, text, giftTemplateId }) => {
        const senderRow = await db.get(`SELECT * FROM users WHERE phone = ?`, [sender]);
        if (!senderRow) return;

        // Проверка прав публикации в канале
        if (receiver.startsWith('room_')) {
            const room = await db.get(`SELECT * FROM rooms WHERE id = ?`, [receiver]);
            if (room && room.type === 'channel' && room.creatorPhone !== sender) {
                return socket.emit('error_msg', 'В канале публиковать посты может только его создатель!');
            }
        }

        let giftObj = null;

        if (giftTemplateId) {
            let inv = JSON.parse(senderRow.inventory);
            const tpl = GIFT_TEMPLATES.find(g => g.id === giftTemplateId);

            const invIndex = inv.findIndex(i => i.id === giftTemplateId);
            if (invIndex !== -1) {
                giftObj = inv.splice(invIndex, 1)[0];
            } else {
                if (senderRow.stars < tpl.price) {
                    return socket.emit('error_msg', 'Недостаточно звёзд для покупки подарка!');
                }
                senderRow.stars -= tpl.price;
                const serial = await getNextSerial();
                giftObj = mintGift(giftTemplateId, serial);
            }

            await db.run(`UPDATE users SET stars = ?, inventory = ? WHERE phone = ?`, [
                senderRow.stars, JSON.stringify(inv), sender
            ]);
            socket.emit('profile_updated', { stars: senderRow.stars, isPremium: !!senderRow.isPremium, inventory: inv });

            if (!receiver.startsWith('room_')) {
                const receiverRow = await db.get(`SELECT * FROM users WHERE phone = ?`, [receiver]);
                if (receiverRow) {
                    let recInv = JSON.parse(receiverRow.inventory);
                    recInv.push(giftObj);
                    await db.run(`UPDATE users SET inventory = ? WHERE phone = ?`, [JSON.stringify(recInv), receiver]);
                    io.to(receiver).emit('profile_updated', {
                        stars: receiverRow.stars,
                        isPremium: !!receiverRow.isPremium,
                        inventory: recInv
                    });
                }
            }
        }

        const result = await db.run(
            `INSERT INTO messages (sender, receiver, text, gift) VALUES (?, ?, ?, ?)`,
            [sender, receiver, text || '', giftObj ? JSON.stringify(giftObj) : null]
        );

        const msgPayload = {
            id: result.lastID,
            sender,
            senderName: senderRow.name,
            senderUsername: senderRow.username,
            receiver,
            text: text || '',
            gift: giftObj
        };

        if (receiver.startsWith('room_')) {
            io.emit('new_message', msgPayload);
        } else {
            io.to(sender).emit('new_message', msgPayload);
            if (sender !== receiver) {
                io.to(receiver).emit('new_message', msgPayload);
            }
        }
    });
});

(async () => {
    try {
        const dbPath = process.env.DB_PATH || './database.sqlite';
        db = await open({
            filename: dbPath,
            driver: sqlite3.Database
        });

        await db.exec(`
            CREATE TABLE IF NOT EXISTS users (
                phone TEXT PRIMARY KEY,
                displayPhone TEXT,
                username TEXT,
                name TEXT,
                bio TEXT,
                pinHash TEXT,
                isPremium INTEGER DEFAULT 0,
                stars INTEGER DEFAULT 250,
                inventory TEXT DEFAULT '[]'
            );
            CREATE TABLE IF NOT EXISTS rooms (
                id TEXT PRIMARY KEY,
                title TEXT,
                type TEXT,
                creatorPhone TEXT,
                avatar TEXT
            );
            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sender TEXT,
                receiver TEXT,
                text TEXT,
                gift TEXT,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS counters (
                key TEXT PRIMARY KEY,
                val INTEGER
            );
        `);

        // Безопасная миграция для существующих баз данных
        try { await db.exec(`ALTER TABLE users ADD COLUMN username TEXT`); } catch (e) {}
        try { await db.exec(`ALTER TABLE users ADD COLUMN bio TEXT`); } catch (e) {}
        try { await db.exec(`ALTER TABLE users ADD COLUMN userNum INTEGER`); } catch (e) {}

        await db.run(`INSERT OR IGNORE INTO counters (key, val) VALUES ('nft_serial', 1)`);

        const PORT = process.env.PORT || 3000;
        server.listen(PORT, '0.0.0.0', () => {
            console.log('Сервер Telegram запущен на порту ' + PORT);
        });
    } catch (err) {
        console.error('Ошибка запуска базы данных:', err);
    }
})();
