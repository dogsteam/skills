const arena = document.querySelector('.arena');
const canvas = document.getElementById('handoff-canvas');
const context = canvas.getContext('2d');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let edges = [];
let recent;
let started = 0;
let drawRequest;

function anchor(from, to) {
  const horizontal = Math.abs(from.x - to.x) >= Math.abs(from.y - to.y) * .6;
  if (horizontal) return { x: from.x + (from.width / 2 + 3) * Math.sign(to.x - from.x), y: from.y };
  return { x: from.x, y: from.y + (from.height / 2 + 3) * Math.sign(to.y - from.y) };
}

function controls(a, b) {
  if (Math.abs(a.x - b.x) >= Math.abs(a.y - b.y) * .6) {
    const mid = (a.x + b.x) / 2;
    return [{ x: mid, y: a.y }, { x: mid, y: b.y }];
  }
  const mid = (a.y + b.y) / 2;
  return [{ x: a.x, y: mid }, { x: b.x, y: mid }];
}

function point(a, c1, c2, b, t) {
  const inverse = 1 - t;
  return ['x', 'y'].map(k => inverse ** 3 * a[k] + 3 * inverse ** 2 * t * c1[k] + 3 * inverse * t ** 2 * c2[k] + t ** 3 * b[k]);
}

function arrow(b, c2, color) {
  const angle = Math.atan2(b.y - c2.y, b.x - c2.x);
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(b.x, b.y);
  for (const side of [-1, 1]) {
    context.lineTo(b.x - 8 * Math.cos(angle + side * .48), b.y - 8 * Math.sin(angle + side * .48));
  }
  context.closePath();
  context.fill();
}

function draw(now) {
  drawRequest = undefined;
  const box = arena.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const scale = Math.min(devicePixelRatio || 1, 2);
  const width = Math.ceil(box.width * scale);
  const height = Math.ceil(box.height * scale);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, box.width, box.height);
  const locations = new Map([...arena.querySelectorAll('[data-map-role]')].map(node => {
    const rect = node.getBoundingClientRect();
    return [node.dataset.mapRole, {
      x: rect.x + rect.width / 2 - box.x, y: rect.y + rect.height / 2 - box.y,
      width: rect.width, height: rect.height
    }];
  }));
  const progress = (now - started) / 1100;
  for (const edge of edges) {
    const from = locations.get(edge.from);
    const to = locations.get(edge.to);
    if (!from || !to || from === to) continue;
    const a = anchor(from, to);
    const b = anchor(to, from);
    const [c1, c2] = controls(a, b);
    const active = edge.id === recent;
    const color = active ? '#c7a3ff' : 'rgba(167, 141, 222, .48)';
    context.strokeStyle = color;
    context.lineWidth = active ? 2 : 1.5;
    context.setLineDash(active ? [] : [5, 6]);
    context.beginPath();
    context.moveTo(a.x, a.y);
    context.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, b.x, b.y);
    context.stroke();
    arrow(b, c2, color);
    if (active && progress < 1 && !motion.matches) {
      const [x, y] = point(a, c1, c2, b, Math.max(0, progress));
      context.fillStyle = '#f0dfff';
      context.beginPath();
      context.arc(x, y, 4, 0, 2 * Math.PI);
      context.fill();
    }
  }
  if (recent && progress < 1 && !motion.matches) scheduleDraw();
}

function scheduleDraw() {
  if (drawRequest === undefined) drawRequest = requestAnimationFrame(draw);
}

export function drawHandoffs(events, newest) {
  const pairs = new Map();
  for (const event of events) pairs.set(event.from + '>' + event.to, event);
  edges = [...pairs.values()].slice(-12);
  if (newest && newest !== recent) started = performance.now();
  recent = newest;
  scheduleDraw();
}

new ResizeObserver(scheduleDraw).observe(arena);
motion.addEventListener('change', scheduleDraw);
