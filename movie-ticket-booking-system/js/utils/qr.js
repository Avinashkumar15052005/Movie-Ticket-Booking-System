/**
 * QR code rendering utility using self-hosted qrcode-generator (MIT).
 * Generates scannable SVG markup and Data URLs for e-tickets (SRS 3.2.8).
 */

import qrcode from '../vendor/qrcode.mjs';

/**
 * Creates a QR code matrix object for the given payload text.
 * @param {string} text
 * @returns {ReturnType<typeof qrcode>}
 */
function buildQr(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr;
}

/**
 * Generates scalable SVG markup for a QR code.
 * @param {string} text
 * @param {number} [cellSize]
 * @param {number} [margin]
 * @returns {string}
 */
export function generateQrSvg(text, cellSize = 4, margin = 2) {
  const qr = buildQr(text);
  return qr.createSvgTag({ cellSize, margin, scalable: true });
}

/**
 * Generates a PNG-compatible data URL (GIF/SVG data URL) for download/display.
 * @param {string} text
 * @param {number} [cellSize]
 * @param {number} [margin]
 * @returns {string}
 */
export function generateQrDataUrl(text, cellSize = 5, margin = 2) {
  const qr = buildQr(text);
  return qr.createDataURL(cellSize, margin);
}
