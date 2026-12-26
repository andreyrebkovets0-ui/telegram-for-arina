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

const GIFT_TEMPLATES = [
    { id: 'doshirak', icon: '🍜', name: 'Золотой Доширак', type: 'NFT', price: 5000 },
    { id: 'pepe', icon: '🐸', name: 'Plush Pepe', type: 'NFT', price: 15000 },
    { id: 'cap', icon: '🧢', name: 'Durov’s Cap', type: 'NFT', price: 10000 },
    { id: 'skull', icon: '💀', name: 'Electric Skull', type: 'NFT', price: 8000 },
    { id: 'watch', icon: '⌚', name: 'Swiss Watch', type: 'NFT', price: 7500 },
    { id: 'ring', icon: '💍', name: 'Diamond Ring', type: 'NFT', price: 6000 },
    { id: 'star_nft', icon: '🌟', name: 'Astral Shard', type: 'NFT', price: 12000 },
    { id: 'bear', icon: '🧸', name: 'Плюшевый мишка', type: 'Подарок', price: 15 },
    { id: 'heart', icon: '💝', name: 'Сердце', type: 'Подарок', price: 15 },
    { id: 'rose', icon: '🌹', name: 'Красная роза', type: 'Подарок', price: 25 },
    { id: 'cake', icon: '🎂', name: 'Праздничный торт', type: 'Подарок', price: 50 },
    { id: 'champagne', icon: '🍾', name: 'Шампанское', type: 'Подарок', price: 50 },
    { id: 'rocket', icon: '🚀', name: 'Ракета', type: 'Подарок', price: 100 }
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

async function getNextSerial() {
    const row = await db.get(`SELECT val FROM counters WHERE key = 'nft_serial'`);
    const current = row ? row.val : 1;
    await db.run(`UPDATE counters SET val = ? WHERE key = 'nft_serial'`, [current + 1]);
    return current;
}

app.post('/api/check-phone', async (req, res) => {
    try {
        const clean = normalize(req.body.phone);
        if (clean.length < 5) return res.status(400).json({ error: 'Введите корректный номер' });
        const user = await db.get(`SELECT phone FROM users WHERE phone = ?`, [clean]);
        res.json({ exists: !!user });
    } catch (e) {
        res.status(500).json({ error: 'Ошибка сервера: ' + e.message });
    }
});

app.post('/api/auth', async (req, res) => {
    try {
        const { rawPhone, pin } = req.body;
        const clean = normalize(rawPhone);
        if (!pin || pin.length < 4) return res.status(400).json({ error: 'ПИН-код должен быть от 4 символов' });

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

            await db.run(
                `INSERT INTO users (phone, displayPhone, name, pinHash, isPremium, stars, inventory) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    clean,
                    rawPhone.trim(),
                    isAdmin ? 'Founder / Admin' : 'User ' + clean.slice(-4),
                    pinHash,
                    isAdmin ? 1 : 0,
                    isAdmin ? 999999 : 100,
                    JSON.stringify(startInventory)
                ]
            );
            user = await db.get(`SELECT * FROM users WHERE phone = ?`, [clean]);
            io.emit('user_joined');
        }

        res.json({
            user: {
                phone: user.phone,
                displayPhone: user.displayPhone,
                name: user.name,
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

app.get('/api/users', async (req, res) => {
    const users = await db.all(`SELECT phone, displayPhone, name, isPremium FROM users`);
    res.json(users);
});

app.get('/api/messages', async (req, res) => {
    const { u1, u2 } = req.query;
    const msgs = await db.all(
        `SELECT * FROM messages WHERE (sender = ? AND receiver = ?) OR (sender = ? AND receiver = ?) ORDER BY id ASC`,
        [u1, u2, u2, u1]
    );
    res.json(msgs.map(m => ({ ...m, gift: m.gift ? JSON.parse(m.gift) : null })));
});

app.post('/api/admin/grant', async (req, res) => {
    const { adminPhone, targetPhone, addStars, grantPremium, grantGiftId } = req.body;
    if (normalize(adminPhone) !== ADMIN_PHONE) {
        return res.status(403).json({ error: 'Доступ запрещён' });
    }

    const targetClean = normalize(targetPhone);
    const targetUser = await db.get(`SELECT * FROM users WHERE phone = ?`, [targetClean]);
    if (!targetUser) return res.status(404).json({ error: 'Пользователь с таким номером не найден' });

    let newStars = targetUser.stars + (parseInt(addStars) || 0);
    let newPremium = grantPremium ? 1 : targetUser.isPremium;
    let inv = JSON.parse(targetUser.inventory);

    if (grantGiftId) {
        const serial = await getNextSerial();
        inv.push(mintGift(grantGiftId, serial));
    }

    await db.run(
        `UPDATE users SET stars = ?, isPremium = ?, inventory = ? WHERE phone = ?`,
        [newStars, newPremium, JSON.stringify(inv), targetClean]
    );

    io.to(targetClean).emit('profile_updated', {
        stars: newStars,
        isPremium: !!newPremium,
        inventory: inv
    });

    res.json({ success: true, message: 'Ресурсы успешно выданы пользователю ' + targetUser.displayPhone });
});

io.on('connection', (socket) => {
    socket.on('join', (phone) => socket.join(phone));

    socket.on('send_message', async ({ sender, receiver, text, giftTemplateId }) => {
        let giftObj = null;

        if (giftTemplateId) {
            const senderRow = await db.get(`SELECT * FROM users WHERE phone = ?`, [sender]);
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

        const result = await db.run(
            `INSERT INTO messages (sender, receiver, text, gift) VALUES (?, ?, ?, ?)`,
            [sender, receiver, text || '', giftObj ? JSON.stringify(giftObj) : null]
        );

        const msgPayload = {
            id: result.lastID,
            sender,
            receiver,
            text: text || '',
            gift: giftObj
        };

        io.to(sender).emit('new_message', msgPayload);
        if (sender !== receiver) {
            io.to(receiver).emit('new_message', msgPayload);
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
                name TEXT,
                pinHash TEXT,
                isPremium INTEGER DEFAULT 0,
                stars INTEGER DEFAULT 50,
                inventory TEXT DEFAULT '[]'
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

        await db.run(`INSERT OR IGNORE INTO counters (key, val) VALUES ('nft_serial', 1)`);

        const PORT = process.env.PORT || 3000;
        server.listen(PORT, '0.0.0.0', () => {
            console.log('База данных готова. Сервер запущен на порту ' + PORT);
        });
    } catch (err) {
        console.error('Ошибка запуска базы данных:', err);
    }
})();
