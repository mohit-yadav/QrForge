const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');

// Load .env natively in Node >= 20.12
try {
  process.loadEnvFile(path.join(ROOT_DIR, '.env'));
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
}

const PORT = Number(process.env.PORT) || 3050;
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;
const DEFAULT_URL = process.env.QR_URL || '';
const DEFAULT_LOGO_PATH = process.env.QR_LOGO
  ? path.resolve(ROOT_DIR, process.env.QR_LOGO)
  : '';
const DATA_DIR = path.join(ROOT_DIR, 'data');

module.exports = {
  ROOT_DIR,
  PORT,
  BASE_URL,
  DEFAULT_URL,
  DEFAULT_LOGO_PATH,
  DATA_DIR,
};
