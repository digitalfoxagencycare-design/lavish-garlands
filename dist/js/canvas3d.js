import { STUDIO_COLORS, STUDIO_HUES } from './catalog.js';

export function drawGarland3d(canvas, designIndex, angle = 0.22) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const styleKind = designIndex % 5;
  const toneIndex = Math.floor(designIndex / 5);
  const accentColor = STUDIO_COLORS[toneIndex] || STUDIO_COLORS[0];
  const dots = [];
  const sin = Math.sin;
  const cos = Math.cos;

  function addPetal(x, y, z, radius, color) {
    const depth = x * sin(angle) + z * cos(angle);
    const scale = 680 / (680 - depth);
    dots.push([
      depth,
      200 + (x * cos(angle) - z * sin(angle)) * scale,
      190 + (y - 190) * scale,
      radius * scale,
      color,
    ]);
  }

  for (const side of [-1, 1]) {
    for (let j = 0; j <= 57; j += 1) {
      const t = j / 57;
      const x = side * (48 + 65 * sin(t * 3.14)) * (1 - t ** 9);
      const y = 42 + 281 * t;
      const z = 19 * sin(t * 5);
      const color =
        styleKind === 3
          ? `hsl(${STUDIO_HUES[toneIndex]} 70% ${94 - 56 * t}%)`
          : j % (12 + styleKind) < (styleKind === 1 ? 3 : 6)
            ? accentColor
            : '#fff8df';

      for (let l = 0; l < 7; l += 1) {
        const ringAngle = l * 0.898 + j * 0.38;
        addPetal(
          x + 10 * cos(ringAngle),
          y + 2 * sin(ringAngle),
          z + 10 * sin(ringAngle),
          6,
          color
        );
      }

      if (styleKind === 2) {
        addPetal(x * 0.73, y * 0.93, z, 7, j % 9 < 5 ? accentColor : '#fffaef');
      }

      if (j % 12 === 6 || (styleKind === 1 && j % 6 === 0)) {
        for (let l = 0; l < 10; l += 1) {
          addPetal(x + 15 * cos(l * 0.628), y, z + 15 * sin(l * 0.628), 3, '#e6aa42');
        }
      }
    }
  }

  for (let a = 0; a < 3.15; a += 0.06) {
    addPetal(48 * cos(a), 42 - 22 * sin(a), 0, 2, '#bd883e');
  }

  for (let m = -1; m <= 1; m += 1) {
    for (let j = 0; j < 7; j += 1) {
      addPetal(
        m * j * (styleKind === 4 ? 6 : 3),
        330 + j * 6 - Math.abs(m) * 9,
        4,
        j === 6 ? 10 : 4,
        j === 6 ? accentColor : '#cb912e'
      );
    }
  }

  ctx.clearRect(0, 0, 400, 400);
  for (const [, x, y, radius, color] of dots.sort((a, b) => a[0] - b[0])) {
    const grad = ctx.createRadialGradient(x - radius * 0.4, y - radius * 0.5, 0, x, y, radius);
    grad.addColorStop(0, '#ffefe2');
    grad.addColorStop(0.33, color);
    grad.addColorStop(0.78, color);
    grad.addColorStop(1, '#62311f');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 7);
    ctx.fill();
  }
}

export function attachCanvasRotation(canvas, designIndex, initialAngle = 0.18) {
  let angle = initialAngle;
  let pointerStartX = 0;

  drawGarland3d(canvas, designIndex, angle);

  canvas.addEventListener('pointerdown', (event) => {
    pointerStartX = event.clientX;
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener('pointermove', (event) => {
    if (canvas.hasPointerCapture(event.pointerId)) {
      angle += (event.clientX - pointerStartX) * 0.016;
      pointerStartX = event.clientX;
      drawGarland3d(canvas, designIndex, angle);
    }
  });

  canvas.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      angle += event.key === 'ArrowLeft' ? -0.25 : 0.25;
      drawGarland3d(canvas, designIndex, angle);
    }
  });
}
