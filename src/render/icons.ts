// Original player icons, drawn with paths. All coordinates are in "icon units": a 30x30 cube centred on 0,0.
export const ICON_SHAPES = 12;

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

/** Cube face design `shape` (0..11). */
export function drawCube(c: CanvasRenderingContext2D, shape: number, c1: string, c2: string) {
  c.lineJoin = 'round';
  rr(c, -15, -15, 30, 30, 2.5);
  c.fillStyle = c1; c.fill();
  c.lineWidth = 2.2; c.strokeStyle = '#000'; c.stroke();
  c.fillStyle = c2; c.strokeStyle = '#000'; c.lineWidth = 1.6;
  const box = (x: number, y: number, w: number, h: number, r = 1.5) => { rr(c, x, y, w, h, r); c.fill(); c.stroke(); };
  switch (shape % ICON_SHAPES) {
    case 0: box(-9, -9, 18, 18); c.fillStyle = c1; box(-4, -4, 8, 8, 1); break;                     // nested squares
    case 1: box(-10, -7, 7, 7); box(3, -7, 7, 7); box(-8, 4, 16, 4, 1); break;                        // face
    case 2: c.beginPath(); c.moveTo(0, -11); c.lineTo(11, 0); c.lineTo(0, 11); c.lineTo(-11, 0); c.closePath(); c.fill(); c.stroke(); break; // diamond
    case 3: c.beginPath(); c.arc(0, 0, 9, 0, Math.PI * 2); c.fill(); c.stroke(); c.fillStyle = c1; c.beginPath(); c.arc(0, 0, 4, 0, Math.PI * 2); c.fill(); c.stroke(); break; // ring
    case 4: box(-11, -3, 22, 6, 1); box(-3, -11, 6, 22, 1); break;                                    // plus
    case 5: for (let i = 0; i < 3; i++) box(-11, -10 + i * 7.5, 22, 4.5, 1); break;                   // stripes
    case 6: c.beginPath(); c.moveTo(-10, 9); c.lineTo(0, -10); c.lineTo(10, 9); c.closePath(); c.fill(); c.stroke(); break; // triangle
    case 7: for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) box(-10 + i * 11, -10 + j * 11, 9, 9, 1); break; // grid
    case 8: box(-10, -8, 20, 7, 2); c.fillStyle = '#000'; c.fillRect(-7, -6, 4, 3); c.fillRect(3, -6, 4, 3); c.fillStyle = c2; box(-6, 4, 12, 4, 1); break; // visor
    case 9: c.beginPath(); c.moveTo(-11, -11); c.lineTo(11, 11); c.moveTo(11, -11); c.lineTo(-11, 11); c.lineWidth = 5; c.strokeStyle = c2; c.stroke(); c.lineWidth = 1.6; break; // X
    case 10: c.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 0.8; c.lineTo(Math.cos(a) * 11, Math.sin(a) * 11); } c.closePath(); c.fill(); c.stroke(); break; // star
    case 11: box(-11, -11, 10, 10, 1); box(1, 1, 10, 10, 1); break;                                   // checker
  }
}

export interface IconStyle { shape: number; c1: string; c2: string }

/** Draw the player for a game mode. ctx is already translated to the player centre and scaled to units (y down). */
export function drawPlayer(c: CanvasRenderingContext2D, mode: string, st: IconStyle, rot: number, time: number, flip: number, onGround: boolean) {
  const { shape, c1, c2 } = st;
  c.save();
  if (flip < 0 && mode !== 'cube' && mode !== 'ball') c.scale(1, -1);
  switch (mode) {
    case 'cube':
      c.rotate(rot * Math.PI / 180); drawCube(c, shape, c1, c2); break;
    case 'ship':
      c.rotate(rot * Math.PI / 180 * (flip < 0 ? -1 : 1));
      c.save(); c.translate(-1, -6); c.scale(0.55, 0.55); drawCube(c, shape, c1, c2); c.restore();
      c.beginPath(); c.moveTo(-17, -1); c.lineTo(15, -1); c.lineTo(19, 4); c.lineTo(10, 10); c.lineTo(-14, 10); c.lineTo(-19, 5); c.closePath();
      c.fillStyle = c1; c.fill(); c.lineWidth = 2; c.strokeStyle = '#000'; c.stroke();
      c.beginPath(); c.moveTo(-12, 4); c.lineTo(10, 4); c.lineTo(6, 8); c.lineTo(-10, 8); c.closePath(); c.fillStyle = c2; c.fill(); c.lineWidth = 1.4; c.stroke();
      break;
    case 'ball': {
      c.rotate(rot * Math.PI / 180);
      c.beginPath(); c.arc(0, 0, 14.5, 0, Math.PI * 2); c.fillStyle = c1; c.fill(); c.lineWidth = 2.2; c.strokeStyle = '#000'; c.stroke();
      c.fillStyle = c2; c.lineWidth = 1.6;
      for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 10, i * Math.PI / 2, i * Math.PI / 2 + Math.PI / 4); c.closePath(); c.fill(); c.stroke(); }
      c.beginPath(); c.arc(0, 0, 4, 0, Math.PI * 2); c.fillStyle = c1; c.fill(); c.stroke();
      break;
    }
    case 'ufo':
      c.rotate(rot * Math.PI / 180);
      c.save(); c.translate(0, -5); c.scale(0.5, 0.5); drawCube(c, shape, c1, c2); c.restore();
      c.beginPath(); c.arc(0, -4, 11, Math.PI, 0); c.fillStyle = 'rgba(180,240,255,0.25)'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#000'; c.stroke();
      c.beginPath(); c.ellipse(0, 4, 18, 6.5, 0, 0, Math.PI * 2); c.fillStyle = c1; c.fill(); c.lineWidth = 2; c.stroke();
      c.beginPath(); c.ellipse(0, 3, 11, 2.5, 0, 0, Math.PI * 2); c.fillStyle = c2; c.fill(); c.lineWidth = 1.2; c.stroke();
      break;
    case 'wave':
      c.rotate(rot * Math.PI / 180 * (flip < 0 ? -1 : 1));
      c.beginPath(); c.moveTo(13, 0); c.lineTo(-9, -9); c.lineTo(-5, 0); c.lineTo(-9, 9); c.closePath();
      c.fillStyle = c1; c.fill(); c.lineWidth = 2; c.strokeStyle = '#000'; c.stroke();
      c.beginPath(); c.moveTo(6, 0); c.lineTo(-5, -4); c.lineTo(-3, 0); c.lineTo(-5, 4); c.closePath(); c.fillStyle = c2; c.fill();
      break;
    case 'robot': {
      const step = onGround ? Math.sin(time * 18) : 0.6;
      c.lineWidth = 2; c.strokeStyle = '#000';
      for (const s of [-1, 1]) {
        const k = s * step * 4;
        c.beginPath(); c.moveTo(s * 5, 4); c.lineTo(s * 6 + k, 11); c.lineTo(s * 9 + k, 15); c.lineWidth = 4.5; c.strokeStyle = '#000'; c.stroke();
        c.lineWidth = 2.5; c.strokeStyle = c2; c.stroke();
      }
      c.save(); c.translate(0, -3); c.scale(0.75, 0.62); drawCube(c, shape, c1, c2); c.restore();
      break;
    }
    case 'spider': {
      const ph = time * 22;
      for (let i = 0; i < 4; i++) {
        const s = i < 2 ? -1 : 1, o = (i % 2) * 4, k = onGround ? Math.sin(ph + i * 1.7) * 2.5 : 0;
        c.beginPath(); c.moveTo(s * (3 + o), 3); c.lineTo(s * (9 + o), -2 + k); c.lineTo(s * (12 + o), 13);
        c.lineWidth = 4; c.strokeStyle = '#000'; c.stroke(); c.lineWidth = 2; c.strokeStyle = c2; c.stroke();
      }
      c.save(); c.translate(0, -1); c.scale(0.7, 0.55); drawCube(c, shape, c1, c2); c.restore();
      break;
    }
    case 'swing':
      c.rotate(rot * Math.PI / 180 * (flip < 0 ? -1 : 1));
      for (const s of [-1, 1]) {
        c.beginPath(); c.moveTo(-6, s * 6); c.lineTo(-17, s * 14); c.lineTo(-2, s * 11); c.closePath();
        c.fillStyle = c2; c.fill(); c.lineWidth = 1.6; c.strokeStyle = '#000'; c.stroke();
      }
      c.beginPath(); c.arc(0, 0, 12, 0, Math.PI * 2); c.fillStyle = c1; c.fill(); c.lineWidth = 2; c.strokeStyle = '#000'; c.stroke();
      c.save(); c.scale(0.45, 0.45); drawCube(c, shape, c1, c2); c.restore();
      break;
  }
  c.restore();
}
