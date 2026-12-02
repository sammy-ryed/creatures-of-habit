const fs = require('node:fs');
const path = require('node:path');

// Keep one canonical writer in the Electron main process. A rename commits a
// complete save, so an interruption leaves either the old file or the new one.
function jsonStore(filename) {
  return {
    load() {
      let raw;
      try {
        raw = fs.readFileSync(filename, 'utf8');
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
      try {
        return JSON.parse(raw);
      } catch {
        fs.renameSync(filename, filename + '.unreadable-' + Date.now());
        return null;
      }
    },
    save(value) {
      fs.mkdirSync(path.dirname(filename), { recursive: true });
      const temp = filename + '.writing';
      const data = JSON.stringify(value);
      fs.writeFileSync(temp, data, { encoding: 'utf8', mode: 0o600, flush: true });
      fs.renameSync(temp, filename);
    }
  };
}

const OVERLAY = Object.freeze({ width: 200, height: 180 });

function fitPosition(position, areas) {
  const home = areas[0];
  if (!home) throw new Error('A display work area is required');
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
  const centerX = position?.x + OVERLAY.width / 2;
  const centerY = position?.y + OVERLAY.height / 2;
  const visible = areas.find(a => centerX >= a.x && centerX < a.x + a.width && centerY >= a.y && centerY < a.y + a.height);
  const area = visible || home;
  const right = area.x + area.width - OVERLAY.width;
  const bottom = area.y + area.height - OVERLAY.height;
  return {
    x: clamp(visible ? Math.round(position.x) : right - 16, area.x, right),
    y: clamp(visible ? Math.round(position.y) : bottom - 16, area.y, bottom)
  };
}

module.exports = { jsonStore, fitPosition, OVERLAY };
