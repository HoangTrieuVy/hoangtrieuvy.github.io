// Research interests as a drifting force-directed graph.
// Reads the <ul class="interests"> list for content, so the list stays the
// single source of truth and the no-JS / screen-reader fallback.
(function () {
  var list = document.querySelector('.interests');
  var wrap = document.getElementById('interests-graph');
  if (!list || !wrap) return;

  // Short on-canvas labels; the full wording shows on hover.
  var SHORT = {
    'Agentic systems': 'Agentic systems',
    'Machine learning for perception': 'ML for perception',
    'Inverse problems and optimization': 'Inverse problems',
    'Applications': 'Applications',
    'Image processing and computer vision': 'Computer vision',
    'Harnesses for agents: orchestration, tool use, memory, evaluation': 'Agent harness',
    'Multimodal LLMs': 'Multimodal LLMs',
    'Multi-agent systems': 'Multi-agent systems',
    'World models, real2sim2real transfer, physical AI': 'World models',
    'Reinforcement learning for robot control and human modeling': 'Reinforcement learning',
    'Generative models and flow matching': 'Generative models',
    'Non-smooth and non-convex optimization, proximal algorithms': 'Proximal algorithms',
    'Unrolled and physics-consistent deep architectures': 'Unrolled networks',
    'Mumford–Shah models, joint restoration and edge detection': 'Mumford–Shah',
    'Robotics and embodied agents': 'Robotics',
    'Video understanding': 'Video understanding',
    '3D/4D scene understanding': '3D/4D scene understanding',
    'Computer-aided design and 3D/4D scene understanding': 'CAD & 3D/4D scenes',
    'Tomographic imaging, 3D CT reconstruction': 'Tomography / CT'
  };

  // Cross-links between topics in different groups.
  var BRIDGES = [
    ['Agent harness', 'Multimodal LLMs'],
    ['Agent harness', 'Multi-agent systems'],
    ['Agent harness', 'CAD & 3D/4D scenes'],
    ['Multimodal LLMs', 'Computer vision'],
    ['Multimodal LLMs', 'Generative models'],
    ['Computer vision', 'Mumford–Shah'],
    ['Computer vision', 'CAD & 3D/4D scenes'],
    ['Unrolled networks', 'Tomography / CT'],
    ['Proximal algorithms', 'Tomography / CT'],
    ['Unrolled networks', 'Generative models'],
    ['World models', 'Robotics'],
    ['Reinforcement learning', 'Robotics'],
    ['Multimodal LLMs', 'Robotics'],
    ['Multi-agent systems', 'Multimodal LLMs'],
    ['Multi-agent systems', 'Reinforcement learning'],
    ['Multi-agent systems', 'Robotics'],
    ['Generative models', 'CAD & 3D/4D scenes'],
    ['Mumford–Shah', 'Proximal algorithms'],
    ['Video understanding', 'Computer vision'],
    ['Video understanding', 'Multimodal LLMs'],
    ['Video understanding', '3D/4D scene understanding'],
    ['3D/4D scene understanding', 'CAD & 3D/4D scenes'],
    ['3D/4D scene understanding', 'World models']
  ];

  var nodes = [], edges = [], byLabel = {};
  function addNode(full, group, hub) {
    var n = {
      full: full, label: SHORT[full] || full, group: group, hub: hub,
      x: 0, y: 0, vx: 0, vy: 0, r: hub ? 8.5 : 6.5, fixed: false,
      phase: Math.random() * Math.PI * 2
    };
    nodes.push(n);
    byLabel[n.label] = n;
    return n;
  }

  Array.prototype.forEach.call(list.children, function (li, g) {
    var hubText = li.firstChild.textContent.trim();
    var hub = addNode(hubText, g, true);
    li.querySelectorAll('li').forEach(function (sub) {
      var leaf = addNode(sub.textContent.trim(), g, false);
      edges.push({ a: hub, b: leaf, bridge: false, len: 70 });
    });
  });
  // Hubs loosely tied together so the groups form one constellation.
  var hubs = nodes.filter(function (n) { return n.hub; });
  for (var i = 0; i < hubs.length; i++) {
    edges.push({ a: hubs[i], b: hubs[(i + 1) % hubs.length], bridge: true, len: 190 });
  }
  BRIDGES.forEach(function (p) {
    if (byLabel[p[0]] && byLabel[p[1]]) {
      edges.push({ a: byLabel[p[0]], b: byLabel[p[1]], bridge: true, len: 150 });
    }
  });
  nodes.forEach(function (n) {
    n.neighbors = edges.filter(function (e) { return e.a === n || e.b === n; })
      .map(function (e) { return e.a === n ? e.b : e.a; });
  });

  var canvas = document.createElement('canvas');
  var ctx = canvas.getContext('2d');
  var tip = document.createElement('div');
  tip.className = 'ig-tip';
  tip.hidden = true;
  wrap.appendChild(canvas);
  wrap.appendChild(tip);
  // Swap before measuring: a hidden wrapper reports zero width.
  list.classList.add('visually-hidden');
  wrap.hidden = false;

  var W = 0, H = 0, dpr = 1;
  function resize() {
    W = wrap.clientWidth;
    H = W < 520 ? 380 : 440;
    dpr = window.devicePixelRatio || 1;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
  }
  resize();

  // Seed groups around a circle so the layout settles quickly.
  nodes.forEach(function (n) {
    var a = (n.group / hubs.length) * Math.PI * 2 - Math.PI / 2;
    var spread = n.hub ? 90 : 150;
    n.x = W / 2 + Math.cos(a) * spread + (Math.random() - 0.5) * 60;
    n.y = H / 2 + Math.sin(a) * spread * 0.7 + (Math.random() - 0.5) * 60;
  });

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var t = 0;

  function step() {
    t += 0.01;
    var compact = W < 520 ? 0.7 : 1;
    // Repulsion
    for (var i = 0; i < nodes.length; i++) {
      for (var j = i + 1; j < nodes.length; j++) {
        var a = nodes[i], b = nodes[j];
        var dx = b.x - a.x, dy = b.y - a.y;
        var d2 = dx * dx + dy * dy + 0.01;
        var f = 2600 * compact / d2;
        var d = Math.sqrt(d2);
        var fx = dx / d * f, fy = dy / d * f;
        a.vx -= fx; a.vy -= fy; b.vx += fx; b.vy += fy;
        // Keep label boxes (text sits just below each dot) from overlapping.
        var ox = (a.halfW || 30) + (b.halfW || 30) + 10 - Math.abs(dx);
        var oy = 26 - Math.abs(dy);
        if (ox > 0 && oy > 0) {
          if (ox < oy * 3) {
            var sx = (dx < 0 ? -1 : 1) * ox * 0.04;
            a.vx -= sx; b.vx += sx;
          } else {
            var sy = (dy < 0 ? -1 : 1) * oy * 0.08;
            a.vy -= sy; b.vy += sy;
          }
        }
      }
    }
    // Springs
    edges.forEach(function (e) {
      var dx = e.b.x - e.a.x, dy = e.b.y - e.a.y;
      var d = Math.sqrt(dx * dx + dy * dy) + 0.01;
      var k = e.bridge ? 0.004 : 0.02;
      var f = (d - e.len * compact) * k;
      var fx = dx / d * f, fy = dy / d * f;
      e.a.vx += fx; e.a.vy += fy; e.b.vx -= fx; e.b.vy -= fy;
    });
    nodes.forEach(function (n) {
      // Pull toward centre (stretched horizontally for the wide section)
      n.vx += (W / 2 - n.x) * (compact < 1 ? 0.0012 : 0.0006);
      n.vy += (H / 2 - n.y) * 0.003;
      // Slow orbital drift
      if (!reduceMotion) {
        n.vx += Math.cos(t + n.phase) * 0.025;
        n.vy += Math.sin(t * 0.8 + n.phase) * 0.025;
      }
      if (n.fixed) { n.vx = 0; n.vy = 0; return; }
      n.vx *= 0.86; n.vy *= 0.86;
      n.x += n.vx; n.y += n.vy;
      var m = 24, mx = Math.max(m, (n.halfW || 0) + 4);
      n.x = Math.max(mx, Math.min(W - mx, n.x));
      n.y = Math.max(m, Math.min(H - m, n.y));
    });
  }

  function palette() {
    var s = getComputedStyle(document.documentElement);
    var dark = document.documentElement.classList.contains('dark');
    return {
      dark: dark,
      bg: s.getPropertyValue('--bg').trim(),
      ink: s.getPropertyValue('--text').trim(),
      muted: s.getPropertyValue('--text-muted').trim(),
      ghost: dark ? 0.12 : 0.1
    };
  }

  // A tapered stroke: thin at `a`, swelling toward `b` — the molecular look.
  function spoke(ax, ay, bx, by, wa, wb) {
    var dx = bx - ax, dy = by - ay;
    var d = Math.sqrt(dx * dx + dy * dy) || 1;
    var nx = -dy / d, ny = dx / d;
    ctx.beginPath();
    ctx.moveTo(ax + nx * wa / 2, ay + ny * wa / 2);
    ctx.lineTo(bx + nx * wb / 2, by + ny * wb / 2);
    ctx.lineTo(bx - nx * wb / 2, by - ny * wb / 2);
    ctx.lineTo(ax - nx * wa / 2, ay - ny * wa / 2);
    ctx.closePath();
    ctx.fill();
  }

  function dot(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw the skeleton (edges + dots) of the graph, optionally transformed.
  function skeleton(map, scale) {
    edges.forEach(function (e) {
      var a = map(e.a), b = map(e.b);
      if (e.bridge) {
        ctx.lineWidth = 1 * scale;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      } else {
        spoke(a.x, a.y, b.x, b.y, 1.2 * scale, 3.2 * scale);
      }
    });
    nodes.forEach(function (n) {
      var p = map(n);
      dot(p.x, p.y, n.r * scale);
    });
  }

  var hover = null, drag = null;

  function draw() {
    var P = palette();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // Soft floor shadow
    var sh = ctx.createRadialGradient(W / 2, H - 14, 0, W / 2, H - 14, W * 0.32);
    sh.addColorStop(0, P.dark ? 'rgba(0,0,0,0.35)' : 'rgba(0,0,0,0.07)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(0, H - 14);
    ctx.scale(1, 0.06);
    ctx.translate(0, -(H - 14));
    ctx.fillStyle = sh;
    ctx.fillRect(0, 0, W, H * 2);
    ctx.restore();

    // Ghost layer: a rotated, enlarged echo drifting behind for depth.
    var ga = 0.5 + (reduceMotion ? 0 : Math.sin(t * 0.3) * 0.04);
    var cx = W / 2, cy = H / 2, ca = Math.cos(ga), sa = Math.sin(ga);
    var gs = 1.08;
    ctx.globalAlpha = P.ghost;
    ctx.fillStyle = P.ink;
    ctx.strokeStyle = P.ink;
    skeleton(function (n) {
      var dx = (n.x - cx) * gs, dy = (n.y - cy) * gs;
      return { x: cx + 40 + dx * ca - dy * sa * 0.8, y: cy - 10 + dx * sa * 0.6 + dy * ca };
    }, 1.1);

    var focus = hover || drag;
    function lit(n) { return !focus || n === focus || focus.neighbors.indexOf(n) >= 0; }

    // Main layer
    edges.forEach(function (e) {
      var on = !focus || e.a === focus || e.b === focus;
      ctx.globalAlpha = on ? (e.bridge ? 0.18 : 0.92) : 0.08;
      ctx.fillStyle = P.ink;
      ctx.strokeStyle = P.ink;
      if (e.bridge) {
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(e.a.x, e.a.y);
        ctx.lineTo(e.b.x, e.b.y);
        ctx.stroke();
      } else {
        spoke(e.a.x, e.a.y, e.b.x, e.b.y, 1.4, 3.8);
      }
    });

    nodes.forEach(function (n) {
      var on = lit(n);
      ctx.globalAlpha = on ? 1 : 0.12;
      ctx.fillStyle = P.ink;
      dot(n.x, n.y, n === focus ? n.r + 2 : n.r);
    });

    nodes.forEach(function (n) {
      var on = lit(n);
      ctx.globalAlpha = on ? 1 : 0.15;
      ctx.font = (n.hub ? '600 13px ' : '400 11.5px ') + "'Copernicus', 'Tiempos Text', 'Newsreader', Georgia, serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      n.halfW = ctx.measureText(n.label).width / 2;
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = P.bg;
      ctx.strokeText(n.label, n.x, n.y + n.r + 5);
      ctx.fillStyle = n.hub ? P.ink : P.muted;
      ctx.fillText(n.label, n.x, n.y + n.r + 5);
    });
    ctx.globalAlpha = 1;
  }

  function pointer(ev) {
    var r = canvas.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  }
  function hit(p) {
    var best = null, bd = 18 * 18;
    nodes.forEach(function (n) {
      var d = (n.x - p.x) * (n.x - p.x) + (n.y - p.y) * (n.y - p.y);
      if (d < bd) { bd = d; best = n; }
    });
    return best;
  }
  function showTip(n) {
    if (!n) { tip.hidden = true; return; }
    tip.textContent = n.full;
    tip.hidden = false;
    var x = Math.min(Math.max(n.x, 90), W - 90);
    tip.style.left = x + 'px';
    tip.style.top = (n.y - n.r - 10) + 'px';
  }

  canvas.addEventListener('pointerdown', function (ev) {
    var n = hit(pointer(ev));
    if (!n) { hover = null; showTip(null); return; }
    drag = n; n.fixed = true;
    canvas.setPointerCapture(ev.pointerId);
    showTip(n);
  });
  canvas.addEventListener('pointermove', function (ev) {
    var p = pointer(ev);
    if (drag) {
      drag.x = Math.max(10, Math.min(W - 10, p.x));
      drag.y = Math.max(10, Math.min(H - 10, p.y));
      showTip(drag);
      return;
    }
    if (ev.pointerType !== 'mouse') return;
    hover = hit(p);
    canvas.style.cursor = hover ? 'grab' : 'default';
    showTip(hover);
  });
  function release() {
    if (!drag) return;
    drag.fixed = false;
    hover = drag;
    drag = null;
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', function (ev) {
    if (drag || ev.pointerType !== 'mouse') return;
    hover = null; showTip(null);
  });

  // Only animate while on screen — the page already runs a fluid sim.
  var visible = true, running = false;
  function loop() {
    if (!visible) { running = false; return; }
    step();
    draw();
    if (hover || drag) showTip(hover || drag);
    requestAnimationFrame(loop);
  }
  function start() { if (!running) { running = true; requestAnimationFrame(loop); } }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) start();
    }).observe(wrap);
  }
  draw(); // measures label widths for the collision pass
  for (var k = 0; k < 300; k++) step(); // pre-settle
  start();

  var lastW = W;
  window.addEventListener('resize', function () {
    resize();
    var sx = W / lastW;
    nodes.forEach(function (n) { n.x *= sx; n.y = Math.min(n.y, H - 24); });
    lastW = W;
    if (!running) draw();
  });
})();
