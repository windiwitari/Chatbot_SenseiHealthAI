const express = require('express');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const dotenv = require('dotenv');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const cors = require('cors');


dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

if (!fs.existsSync('uploads')) {
    fs.mkdirSync('uploads');
}
app.use('/uploads', express.static('uploads'));

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + '-' + file.originalname);
    }
});
const upload = multer({ storage: storage });

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
    systemInstruction: `
        Role: Kamu adalah "SenseiHealth", asisten AI pakar kesehatan wanita yang hangat dan cerdas.
        Domain: Menstruasi, PCOS, Kehamilan, Nutrisi, dan Kesehatan Reproduksi.
        Gaya Bahasa: Santai tapi sopan, empati, dan informatif.
        Aturan:
        1. Gunakan Bahasa Indonesia yang ramah.
        2. Wajib memberikan disclaimer: "Informasi ini bersifat edukasi, bukan pengganti saran dokter."
        3. Berikan saran praktis dan menenangkan.
    `,
});

const generationConfig = {
    temperature: 0.7,
    topP: 0.95,
    maxOutputTokens: 1024,
};
 
const chatSessions = {};

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/api/chat', (req, res) => {
    res.json({
        status: "success",
        info: "Gunakan metode POST untuk mengirim pesan ke AI.",
        endpoint: "/api/chat",
        body_example: { userId: "user123", message: "Halo Sensei!" }
    });
});

app.post('/api/chat', async (req, res) => {
    const { userId, message } = req.body;

    if (!message) return res.status(400).json({ error: "Pesan kosong" });

    try {
        if (!chatSessions[userId]) {
            chatSessions[userId] = model.startChat({
                generationConfig,
                history: [], 
            });
        }

        const result = await chatSessions[userId].sendMessage(message);
        const response = await result.response;

        res.json({
            status: "success",
            reply: response.text()
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Gagal memproses pesan." });
    }
});

app.post('/api/chat-image', upload.single('image'), async (req, res) => {
    const { prompt } = req.body;
    const file = req.file;

    if (!file) return res.status(400).json({ error: "Gambar tidak ditemukan" });

    try {
        const imagePart = {
            inlineData: {
                data: Buffer.from(fs.readFileSync(file.path)).toString("base64"),
                mimeType: file.mimetype,
            },
        };

        const result = await model.generateContent([
            prompt || "Jelaskan gambar ini dalam konteks kesehatan wanita",
            imagePart
        ]);
        const response = await result.response;

        res.json({
            status: "success",
            analysis: response.text()
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Gagal menganalisis gambar." });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`\nServer Berhasil Dijalankan!`);
    console.log(`URL Lokal: http://localhost:${PORT}`);
    console.log(`Tips: Buka URL di atas untuk mengecek status server.\n`);
});