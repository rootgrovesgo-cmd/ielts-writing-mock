(() => {
  const canvas = document.getElementById('hands-canvas');
  const toggle = document.getElementById('motion-toggle');
  if (!canvas || !canvas.dataset.source) return;

  const art = canvas.parentElement;
  const context = canvas.getContext('2d');
  if (!context) return;

  const image = new Image();
  const cat = new Image();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const handCrops = [[.53, .06, .47, .40], [.53, .55, .47, .40]];
  const sampler = document.createElement('canvas');
  const samplerContext = sampler.getContext('2d', { willReadFrequently: true });
  if (!samplerContext) return;

  const poses = handCrops.map(() => document.createElement('canvas'));
  const opacities = [.26, .43, .59, .74, .87];
  const shadesPerColor = opacities.length;
  const inkColors = ['24, 24, 24', '192, 88, 116'].flatMap((color) =>
    opacities.map((opacity) => `rgba(${color}, ${opacity})`),
  );
  const dots = [];
  const clamp = (value) => Math.min(1, Math.max(0, value));
  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let pitch = 4;
  let ready = false;
  let inView = true;
  let paused = false;
  let frame = null;
  let lastFrame = null;
  let elapsed = 0;

  function samplePose([x, y, cropWidth, cropHeight], columns, rows, poseIndex) {
    sampler.width = columns;
    sampler.height = rows;
    samplerContext.fillStyle = '#fff';
    samplerContext.fillRect(0, 0, columns, rows);
    samplerContext.imageSmoothingEnabled = true;
    samplerContext.imageSmoothingQuality = 'high';

    const pixelAspect = (width / columns) / (height / rows);
    const handAspect = (image.naturalHeight * cropHeight) / (image.naturalWidth * cropWidth) * pixelAspect;
    const handWidth = Math.min(columns * .49, rows * .81 / handAspect);
    const handHeight = handWidth * handAspect;
    const handTop = Math.max(0, (rows - handHeight) / 2 - rows * .14);
    samplerContext.drawImage(
      image, x * image.naturalWidth, y * image.naturalHeight,
      cropWidth * image.naturalWidth, cropHeight * image.naturalHeight,
      columns * .965 - handWidth, handTop, handWidth, handHeight,
    );

    if (cat.naturalWidth) {
      const catAspect = (cat.naturalHeight / cat.naturalWidth) * pixelAspect;
      const catHeight = Math.min(rows * .94, columns * .39 * catAspect);
      const catWidth = catHeight / catAspect;
      const catLeft = columns * (.503 - poseIndex * .01) - catWidth;
      const catTop = (rows - catHeight) * .56 + poseIndex * rows * .018;
      samplerContext.drawImage(cat, catLeft, catTop, catWidth, catHeight);
    }

    return samplerContext.getImageData(0, 0, columns, rows).data;
  }

  function tonedInk(data, offset) {
    const red = data[offset];
    const green = data[offset + 1];
    const blue = data[offset + 2];
    const brightness = (.299 * red + .587 * green + .114 * blue) / 255;
    const density = Math.pow(clamp((.94 - brightness) / .82), .78);
    const pink = red > 105 && red - green > 24 && red - blue > 9;
    return { density: pink ? Math.max(density, clamp((red - green) / 105)) : density, pink };
  }

  function mixInk(dot, blend) {
    if (blend === 0) return dot.first;
    if (blend === 1) return dot.second;
    const progress = clamp((blend - dot.threshold + .10) / .20);
    const eased = progress * progress * (3 - 2 * progress);
    return dot.first + (dot.second - dot.first) * eased;
  }

  function drawDots(target, blend) {
    const shades = inkColors.map(() => []);
    for (const dot of dots) {
      const ink = mixInk(dot, blend);
      if (ink >= .055) {
        const intensity = Math.min(shadesPerColor - 1, Math.floor(ink * shadesPerColor));
        const shade = (dot.pink ? shadesPerColor : 0) + intensity;
        shades[shade].push([dot, pitch * (.075 + ink * .33) * dot.scale]);
      }
    }
    for (const [shade, points] of shades.entries()) {
      target.beginPath();
      for (const [{ x, y }, radius] of points) {
        target.moveTo(x + radius, y);
        target.arc(x, y, radius, 0, Math.PI * 2);
      }
      target.fillStyle = inkColors[shade];
      target.fill();
    }
  }

  function poseBlend(time) {
    const cycle = time % 18000;
    if (cycle < 4600) return 0;
    if (cycle < 7600) return (cycle - 4600) / 3000;
    if (cycle < 12700) return 1;
    if (cycle < 15700) return 1 - (cycle - 12700) / 3000;
    return 0;
  }

  function paint() {
    if (!ready) return;
    context.clearRect(0, 0, width, height);
    const time = reducedMotion.matches ? 0 : elapsed;
    const blend = poseBlend(time);
    const scroll = reducedMotion.matches ? 0 : clamp(window.scrollY / Math.max(height, 1));
    const idleShift = Math.sin(time / 3800) * Math.min(3, width * .003);
    const scrollShift = Math.min(6, height * .025) * scroll;
    context.save();
    context.translate(idleShift, Math.sin(time / 4600) * 1.7 - scrollShift);
    if (blend === 0 || blend === 1) {
      context.drawImage(poses[blend], 0, 0, width, height);
    } else {
      drawDots(context, blend);
    }
    context.restore();
  }

  function sizeToArt() {
    const bounds = art.getBoundingClientRect();
    const nextWidth = Math.round(bounds.width);
    const nextHeight = Math.round(bounds.height);
    const nextRatio = Math.min(2, window.devicePixelRatio || 1);
    if (!nextWidth || !nextHeight || (ready && width === nextWidth && height === nextHeight && pixelRatio === nextRatio)) return;

    width = nextWidth;
    height = nextHeight;
    pixelRatio = nextRatio;
    pitch = Math.max(3.15, Math.min(5.25, width / 195));
    const verticalPitch = pitch * 1.22;
    const columns = Math.max(2, Math.floor(width / pitch));
    const rows = Math.max(2, Math.floor(height / verticalPitch));
    const [first, second] = handCrops.map((crop, poseIndex) => samplePose(crop, columns, rows, poseIndex));
    dots.length = 0;
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const index = row * columns + column;
        const firstInk = tonedInk(first, index * 4);
        const secondInk = tonedInk(second, index * 4);
        if (Math.max(firstInk.density, secondInk.density) < .055) continue;
        const grain = (Math.imul(column + 17, 374761393) ^ Math.imul(row + 23, 668265263)) >>> 0;
        const scrambled = (grain ^ (grain >>> 13)) >>> 0;
        const threshold = .14 + .72 * (scrambled % 997) / 996;
        dots.push({
          x: (column + .5) * width / columns + ((scrambled % 29) / 28 - .5) * pitch * .30,
          y: (row + .5) * height / rows + (((scrambled >>> 8) % 31) / 30 - .5) * pitch * .32,
          first: firstInk.density,
          second: secondInk.density,
          pink: firstInk.pink || secondInk.pink,
          threshold,
          scale: .76 + ((scrambled >>> 16) % 41) / 100,
        });
      }
    }

    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    for (const [index, pose] of poses.entries()) {
      pose.width = canvas.width;
      pose.height = canvas.height;
      const poseContext = pose.getContext('2d');
      poseContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      drawDots(poseContext, index);
    }
    ready = true;
    art.dataset.ready = '';
    paint();
  }

  function canAnimate() {
    return ready && inView && !document.hidden && !reducedMotion.matches && !paused;
  }

  function tick(timestamp) {
    frame = null;
    if (!canAnimate()) return;
    lastFrame ??= timestamp;
    if (timestamp - lastFrame >= 32) {
      elapsed += Math.min(timestamp - lastFrame, 72);
      lastFrame = timestamp;
      paint();
    }
    frame = requestAnimationFrame(tick);
  }

  function syncMotion() {
    if (toggle) {
      toggle.hidden = !ready || reducedMotion.matches;
      toggle.setAttribute('aria-pressed', String(paused));
    }
    if (canAnimate() && frame === null) {
      lastFrame = null;
      frame = requestAnimationFrame(tick);
    } else if (!canAnimate() && frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  }

  function onPreferenceChange() {
    if (reducedMotion.matches) paint();
    syncMotion();
  }

  function resize() {
    try {
      sizeToArt();
      syncMotion();
    } catch (error) {
      if (error.name !== 'SecurityError') throw error;
      ready = false;
      delete art.dataset.ready;
      syncMotion();
    }
  }

  function loadImage(target, source) {
    return new Promise((resolve) => {
      if (!source) {
        resolve(false);
        return;
      }
      target.addEventListener('load', () => resolve(true), { once: true });
      target.addEventListener('error', () => resolve(false), { once: true });
      target.src = source;
    });
  }

  Promise.all([loadImage(image, canvas.dataset.source), loadImage(cat, canvas.dataset.cat)]).then(([handLoaded]) => {
    if (!handLoaded) return;
    resize();
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(art);
    window.addEventListener('resize', resize, { passive: true });
  });
  toggle?.addEventListener('click', () => {
    paused = !paused;
    syncMotion();
  });
  if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', onPreferenceChange);
  else reducedMotion.addListener(onPreferenceChange);
  document.addEventListener('visibilitychange', syncMotion);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncMotion();
    }).observe(art);
  }
})();
