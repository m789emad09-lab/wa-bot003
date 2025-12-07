// index.js — WhatsApp Bot كامل + Express server
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys')
const Pino = require('pino')
const qrcode = require('qrcode-terminal')
const express = require('express')

// === Express server (ضروري لسيرفر Glitch) ===
const app = express()
app.get('/', (req, res) => res.send('Bot is running ✅'))
const PORT = process.env.PORT || 3000
app.listen(PORT, () => console.log('Server running on port', PORT))

// === Baileys WhatsApp Bot ===
async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState('./auth')
  const sock = makeWASocket({
    auth: state,
    logger: Pino({ level: 'silent' }),
    browser: ['WaBot','Chrome','1.0']
  })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update
    if (qr) {
      console.log('📱 QR RECEIVED — scan with WhatsApp')
      qrcode.generate(qr, { small: true })
    }
    if (connection === 'open') console.log('✅ BOT READY')
    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode
      console.log('⚠ Connection closed, code:', code)
      if (code !== DisconnectReason.loggedOut) startBot()
      else console.log('❌ Logged out — delete ./auth and re-run')
    }
  })

  sock.ev.on('messages.upsert', async (m) => {
    try { await handleMessage(m.messages || m, sock) }
    catch(err){ console.error('Error in handleMessage:', err) }
  })
}

// === الردود ===
async function handleMessage(messages, sock) {
  if (!Array.isArray(messages) || !messages.length) return
  const msg = messages[0]
  if (!msg?.message || msg.key.fromMe) return
  if (msg.key.remoteJid === 'status@broadcast') return

  const remoteJid = msg.key.remoteJid
  if (!remoteJid) return

  const text =
    msg.message.conversation ||
    msg.message.extendedTextMessage?.text ||
    msg.message.imageMessage?.caption ||
    msg.message.videoMessage?.caption

  if (typeof text !== 'string') return
  const msgText = text.toLowerCase().trim()
  if (!msgText) return

  // === الكلمات المفتاحية ===
  const replies = {
    schedule: ['المواعيد','ميعاد التسجيل','امتى التسجيل'],
    location: ['الموقع','اللوكيشن','location','مكان الفرع'],
    requirements: ['الورق المطلوب','مطلوب اي','requirements']
  }

  const responseText = `
دي مواعيد التسجيل لكل الفروع:

⬛ فرع فيصل:
يوم الثلاثاء فقط من الساعة ٢ إلى ٨ مساءا
📍 العنوان: الطوابق كعابيش أمام سيد الشربينى ناصية قهوة دهب بجوار مدرسة الرسالة السودانية سنتر
🔗 الخريطة: https://maps.app.goo.gl/EiHuF2WXksRmE5cL6

🟥 فرع مدينتي:
يوم السبت من الساعة ١١ صباحا إلى ٧ مساءا
📍 العنوان: B11 مجموعة 114 مدرسة مدينتي MIOLS
🔗 الخريطة: https://maps.app.goo.gl/DByni8q4wADNJYvE8

🟦 العجمي:
الجمعة فقط — من 11 صباحًا إلى 5 مساءً
📍 العنوان: منتجع ميرا شارع ٥٣/١٠ في وش ماركت احباب الرسول
🔗 الخريطة: https://maps.app.goo.gl/N8AQFQtJvNrMk4UZ6

🟩 الهرم:
الأحد — من ٢ عصرًا إلى ٨ مساءً
📍 العنوان: ٢٨ شارع السحاب من شارع أحمد كامل الهرم خلف مبنى محافظة الجيزة، اسمه العلمى المتقدم للحاسبات و تكنولوجيا المعلومات
🔗 الخريطة: https://maps.app.goo.gl/daeFFAWn2gtaqnHk7

🟨 بدر:
الخميس — من 3 إلى 8 مساءً
📍 العنوان: الحى الثالث المجاوره الاولى بخلف مشتل الزهور المفارق اللى قبل القسم، اسمه سنتر التفوق
🔗 الخريطة: https://maps.app.goo.gl/grFCoRaKiDfGaRi38

🟧 الرحاب:
الاثنين — من 11 صباحًا إلى 2 ظهرًا
📍 العنوان: نادى الرحاب بوابة ١٥ او ١٦
🔗 الخريطة: https://maps.app.goo.gl/grFCoRaKiDfGaRi38

🟪 سيدي بشر (إسكندرية):
الجمعة — من 5:30 إلى 9 مساءً
📍 العنوان: سنتر كايرو (Cairo) شارع القاهرة سيدى بشر فوق كازيون ماركت الشارع الثالث من السكة الحديد
🔗 الخريطة: https://maps.app.goo.gl/sycWBEhXr413zx3a8

⬜ مدينة نصر:
الاثنين — من 4 إلى 6:30 مساءً
📍 العنوان: زهراء مدينة نصر خلف مطعم مخيمر بجوار مدرسة مصطفى كمال حلمى الابتدائية والإعدادية في مسجد الإمام علي بن أبي طالب
🔗 الخريطة: https://maps.app.goo.gl/kzmJMHHYoDKazi739

1️⃣ صورة بطاقة أو جواز سفر
2️⃣ الرسوم: 450 جنيه لكل Level
`

  const hasKeyword = (list=[]) => list.some(word => msgText.includes(word))

  if (hasKeyword(replies.schedule) || hasKeyword(replies.location) || hasKeyword(replies.requirements)) {
    console.log('→ sending auto-reply to', remoteJid)
    await sock.sendMessage(remoteJid, { text: responseText }, { quoted: msg })
  }
}

// === تشغيل البوت ===
startBot()