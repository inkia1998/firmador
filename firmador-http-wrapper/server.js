import express from 'express';
import { exec } from 'child_process';
import fs from 'fs';
import path from 'path';

const app = express();
app.use(express.json({ limit: '10mb' }));

// Environment configuration
const PORT = process.env.PORT || 8080;
const SIGN_CMD = process.env.SIGN_CMD || 'java -jar /app/dist/QuijoteLuiFirmador.jar';

// SIGN_ARGS supports placeholders: {xmlIn} {xmlOut} {p12} {password}
// Default assumes the JAR reads (xmlIn, p12, password, xmlOut) in that order.
// If your signer works differently, override SIGN_ARGS in Easypanel env.
const DEFAULT_ARGS = '{xmlIn} {p12} {password} {xmlOut}';
const SIGN_ARGS = process.env.SIGN_ARGS || DEFAULT_ARGS;

// If not sending p12 as base64 in the request, this path is used (mounted volume)
const DEFAULT_P12_PATH = process.env.DEFAULT_P12_PATH || '/certs/cert.p12';
const P12_PASSWORD_ENV = process.env.P12_PASSWORD || '';

function writeTemp(fileName, content) {
  const p = path.join('/tmp', fileName);
  fs.writeFileSync(p, content);
  return p;
}

app.get('/health', (req, res) => res.json({ ok: true }));

app.post('/sign', async (req, res) => {
  try {
    const { xml, xmlBase64, p12Base64, password, fileName } = req.body || {};

    // 1) Save XML to /tmp
    let xmlBuf;
    if (xmlBase64) xmlBuf = Buffer.from(xmlBase64, 'base64');
    else if (typeof xml === 'string') xmlBuf = Buffer.from(xml, 'utf8');
    else throw new Error('Body must include xml (string) or xmlBase64 (base64 string).');

    const inName = fileName && typeof fileName === 'string' ? fileName : 'input.xml';
    const xmlInPath = writeTemp(inName, xmlBuf);

    // 2) Determine P12 path
    let p12Path = DEFAULT_P12_PATH;
    if (p12Base64) {
      p12Path = writeTemp('cert.p12', Buffer.from(p12Base64, 'base64'));
    }
    const p12Pwd = (password && typeof password === 'string') ? password : P12_PASSWORD_ENV;
    if (!p12Pwd) {
      throw new Error('Missing certificate password (provide "password" in body or set P12_PASSWORD env).');
    }

    // 3) Output path
    const xmlOutPath = path.join('/tmp', 'output.xml');
    try { fs.unlinkSync(xmlOutPath); } catch {}

    // 4) Build command
    const argsStr = SIGN_ARGS
      .replaceAll('{xmlIn}', JSON.stringify(xmlInPath))
      .replaceAll('{xmlOut}', JSON.stringify(xmlOutPath))
      .replaceAll('{p12}', JSON.stringify(p12Path))
      .replaceAll('{password}', JSON.stringify(p12Pwd));

    const cmd = `${SIGN_CMD} ${argsStr}`;

    // 5) Run signer
    await new Promise((resolve, reject) => {
      exec(cmd, { timeout: 60_000 }, (err, stdout, stderr) => {
        if (err) {
          const msg = `Signer failed: ${err.message}\nSTDERR:\n${stderr}\nSTDOUT:\n${stdout}`;
          return reject(new Error(msg));
        }
        resolve();
      });
    });

    // 6) Try to read out file first; if not exists, maybe signer wrote over input
    let outBuf = null;
    if (fs.existsSync(xmlOutPath)) {
      outBuf = fs.readFileSync(xmlOutPath);
    } else {
      outBuf = fs.readFileSync(xmlInPath);
    }

    res.json({
      ok: true,
      xmlBase64: outBuf.toString('base64')
    });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

app.listen(PORT, () => {
  console.log(`Signer wrapper listening on :${PORT}`);
});
