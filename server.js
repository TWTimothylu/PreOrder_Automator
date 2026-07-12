const express = require('express');
const cors = require('cors');
const multer = require('multer');
const dotenv = require('dotenv');
const csv = require('csv-parser');
const iconv = require('iconv-lite');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { calculateDiscounts } = require('./calculator');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS and JSON parsing
app.use(cors());
app.use(express.json());

// In-memory session store (simple token auth)
const SESSIONS = new Set();

// Configure multer for CSV uploads (keep in memory)
const upload = multer({ storage: multer.memoryStorage() });

// Middleware to protect API routes
function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: '未提供驗證 Token' });
  }
  const token = authHeader.substring(7);
  if (!SESSIONS.has(token)) {
    return res.status(401).json({ error: 'Token 無效或已過期' });
  }
  next();
}

// 1. Authentication Router
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  const expectedUser = process.env.ADMIN_USER || 'admin';
  const expectedPass = process.env.ADMIN_PASS || 'admin123';

  if (username === expectedUser && password === expectedPass) {
    const token = crypto.randomBytes(32).toString('hex');
    SESSIONS.add(token);
    return res.json({ token, username: expectedUser });
  }
  return res.status(401).json({ error: '帳號或密碼錯誤' });
});

app.post('/api/logout', (req, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    SESSIONS.delete(token);
  }
  res.json({ message: '登出成功' });
});


// 3. Upload and Parse CSV
app.post('/api/csv/upload', authenticate, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '請上傳 CSV 檔案' });
  }

  const encoding = req.body.encoding || 'utf-8';
  let buffer = req.file.buffer;

  try {
    // Decode based on the selected encoding
    let decodedText;
    if (encoding.toLowerCase() === 'big5') {
      decodedText = iconv.decode(buffer, 'big5');
    } else {
      decodedText = iconv.decode(buffer, 'utf-8');
    }

    const results = [];
    let headers = [];
    let isFirstRow = true;

    // Use a stream-like approach from string
    const Readable = require('stream').Readable;
    const stream = new Readable();
    stream.push(decodedText);
    stream.push(null); // end of stream

    stream
      .pipe(csv())
      .on('headers', (hdrList) => {
        headers = hdrList;
      })
      .on('data', (data) => {
        results.push(data);
      })
      .on('end', () => {
        res.json({ headers, data: results });
      })
      .on('error', (err) => {
        res.status(500).json({ error: `CSV 解析錯誤: ${err.message}` });
      });

  } catch (error) {
    console.error('CSV error:', error);
    res.status(500).json({ error: `無法處理 CSV: ${error.message}` });
  }
});

// 4. Calculate Discounts and Batch Generate Messages
app.post('/api/calculate', authenticate, (req, res) => {
  const { data, mappings, products, template } = req.body;
  
  if (!data || !mappings || !products || !template) {
    return res.status(400).json({ error: '缺少計算所需的參數' });
  }

  try {
    const results = calculateDiscounts(data, mappings, products, template);
    res.json({ results });
  } catch (error) {
    console.error('Calculation error:', error);
    res.status(500).json({ error: `計算折扣失敗: ${error.message}` });
  }
});

// Serve frontend assets in production
const frontendBuildPath = path.join(__dirname, 'frontend', 'dist');
if (fs.existsSync(frontendBuildPath)) {
  app.use(express.static(frontendBuildPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(frontendBuildPath, 'index.html'));
  });
}

// Start Server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
