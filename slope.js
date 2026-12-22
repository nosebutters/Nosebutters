/* Slope steepness overlay, computed in the browser from open terrain-height tiles.
   Yellow 30–35°, orange 35–40°, red 40–45°, purple over 45°. */
window.SlopeLayer = (() => {
  'use strict';
  const SRC = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
  // Steepness limits as rise over run, squared, so no square root or arctangent is needed for each pixel.
  const BANDS = [[45, [160, 32, 240]], [40, [255, 45, 45]], [35, [255, 153, 0]], [30, [245, 228, 0]]].map(([deg, c]) => [Math.tan(deg * Math.PI / 180) ** 2, c]);

  return L.GridLayer.extend({
    options: { minZoom: 11, maxNativeZoom: 14, maxZoom: 18, opacity: 0.55, tileSize: 256,
      attribution: 'Slopes from <a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles</a>' },

    createTile(coords, done) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 256;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0);
          const src = ctx.getImageData(0, 0, 256, 256).data;
          const h = new Float32Array(256 * 256);
          for (let i = 0; i < h.length; i++) h[i] = src[i * 4] * 256 + src[i * 4 + 1] + src[i * 4 + 2] / 256 - 32768;

          // Ground size of one pixel at this tile's latitude.
          const n = Math.PI - 2 * Math.PI * (coords.y + 0.5) / 2 ** coords.z;
          const lat = Math.atan(Math.sinh(n));
          const px = 40075016.686 * Math.cos(lat) / 2 ** (coords.z + 8);

          const out = ctx.createImageData(256, 256);
          const o = out.data;
          const at = (x, y) => h[Math.min(255, Math.max(0, y)) * 256 + Math.min(255, Math.max(0, x))];
          for (let y = 0; y < 256; y++) {
            for (let x = 0; x < 256; x++) {
              const dx = (at(x + 1, y) - at(x - 1, y)) / (2 * px);
              const dy = (at(x, y + 1) - at(x, y - 1)) / (2 * px);
              const steep = dx * dx + dy * dy;
              if (steep >= BANDS[3][0]) {
                const band = BANDS[steep >= BANDS[0][0] ? 0 : steep >= BANDS[1][0] ? 1 : steep >= BANDS[2][0] ? 2 : 3];
                const k = (y * 256 + x) * 4;
                o[k] = band[1][0]; o[k + 1] = band[1][1]; o[k + 2] = band[1][2]; o[k + 3] = 255;
              }
            }
          }
          ctx.putImageData(out, 0, 0);
          done(null, canvas);
        } catch (e) { done(e, canvas); }
      };
      img.onerror = () => done(new Error('slope tile'), canvas);
      img.src = L.Util.template(SRC, coords);
      return canvas;
    }
  });
})();
