const fs = require('fs');
const path = require('path');
const { DEFAULT_URL } = require('./src/config');
const { renderQrPng, renderQrSvg } = require('./src/qrEngine');

/**
 * Generates static PNG and SVG QR code files on disk.
 */
async function generateFiles(text = DEFAULT_URL, outDir = __dirname) {
  if (!text) {
    throw new Error('QR_URL is not set in .env and no URL argument was provided.');
  }
  const pngPath = path.join(outDir, 'qr-code.png');
  const svgPath = path.join(outDir, 'qr-code.svg');

  const options = {};
  const [svg, pngBuffer] = await Promise.all([
    renderQrSvg(text, options),
    renderQrPng(text, options),
  ]);

  await Promise.all([
    fs.promises.writeFile(svgPath, svg, 'utf8'),
    fs.promises.writeFile(pngPath, pngBuffer),
  ]);

  return { pngPath, svgPath };
}

if (require.main === module) {
  const target = process.argv[2] || DEFAULT_URL;
  generateFiles(target)
    .then(({ pngPath, svgPath }) => {
      console.log('Generated static QR codes:');
      console.log('  PNG:', pngPath);
      console.log('  SVG:', svgPath);
    })
    .catch((err) => {
      console.error('Failed to generate QR code:', err);
      process.exit(1);
    });
}

module.exports = { DEFAULT_URL, generateFiles };
