/**
 * glaze-worker.js — Web Worker for glaze search
 *
 * Loads spectral.js and glaze-engine.js via importScripts.
 * Receives search requests and returns ranked results.
 *
 * This file is loaded as a separate file (not inlined in a Blob)
 * to keep the architecture clean and avoid Blob URL complications.
 */

importScripts('https://cdn.jsdelivr.net/npm/spectral.js/spectral.min.js');
importScripts('glaze-engine.js');

self.onmessage = function (e) {
  var msg = e.data;
  if (msg.type === 'search') {
    try {
      var results = GlazeEngine.findGlaze(msg.paints, msg.targetLab, {
        thickness: msg.thickness || 0.043,
        maxResults: msg.maxResults || 5,
        huePrune: msg.huePrune !== false,
        extraBases: msg.extraBases || []
      });
      self.postMessage({ type: 'results', results: results });
    } catch (err) {
      self.postMessage({ type: 'error', message: err.message });
    }
  } else if (msg.type === 'calculate') {
    // Single glaze calculation (for custom calculator)
    try {
      var result = GlazeEngine.glaze(msg.baseHex, msg.glazeHex, msg.thickness);
      var rgb = result.sRGB.map(function (v) { return Math.round(v); });
      var hex = '#' + rgb.map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');
      var lab = GlazeEngine.rgbToLab(rgb);
      self.postMessage({
        type: 'calculateResult',
        hex: hex,
        lab: lab,
        rgb: rgb
      });
    } catch (err) {
      self.postMessage({ type: 'error', message: err.message });
    }
  }
};
