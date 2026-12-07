import React, { useEffect, useRef } from 'react';
import { motion, useMotionValue, useSpring, useScroll, useTransform } from 'motion/react';

interface HeroParticlesProps {
  luxeMode?: 'midnight' | 'aurora';
}

interface HelixParticle {
  t: number;
  strand: 0 | 1;
  yNorm: number;
  size: number;
  colorIndex: 0 | 1 | 2;
  jitterPhase: number;
  jitterAmp: number;
  dx: number;
  dy: number;
  vx: number;
  vy: number;
}

interface ConstellationNode {
  // Normalized 0..1 screen coordinates
  nx: number;
  ny: number;
  z: number; // 0.3 .. 1.0 depth
  vx: number;
  vy: number;
  size: number;
  colorIndex: 0 | 1 | 2;
  pulsePhase: number;
  // Computed screen coords per frame
  sx: number;
  sy: number;
  dx: number;
  dy: number;
  pushVx: number;
  pushVy: number;
}

interface RungPair {
  t: number;
  yNorm: number;
}

interface RippleWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

export const HeroParticles: React.FC<HeroParticlesProps> = ({ luxeMode = 'midnight' }) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: -9999,
    y: -9999,
    active: false,
  });
  const ripplesRef = useRef<RippleWave[]>([]);
  const luxeModeRef = useRef(luxeMode);
  luxeModeRef.current = luxeMode;

  // Motion JS cursor-following ambient spotlight
  const spotX = useMotionValue(-400);
  const spotY = useMotionValue(-400);
  const smoothSpotX = useSpring(spotX, { stiffness: 120, damping: 24, mass: 0.5 });
  const smoothSpotY = useSpring(spotY, { stiffness: 120, damping: 24, mass: 0.5 });

  // Motion JS scroll-linked parallax depth
  const { scrollY } = useScroll();
  const scrollParallaxY = useTransform(scrollY, [0, 700], [0, 110]);
  const scrollOpacity = useTransform(scrollY, [0, 620], [1, 0.15]);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    // Pre-bake 32x32 soft radial glow sprites for 60fps additive rendering
    const makeGlowSprite = (innerColor: string, midColor: string) => {
      const sprite = document.createElement('canvas');
      sprite.width = 32;
      sprite.height = 32;
      const sCtx = sprite.getContext('2d');
      if (sCtx) {
        const grad = sCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.2, innerColor);
        grad.addColorStop(0.55, midColor);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        sCtx.fillStyle = grad;
        sCtx.fillRect(0, 0, 32, 32);
      }
      return sprite;
    };

    const spritesMidnight = [
      makeGlowSprite('rgba(56, 189, 248, 0.95)', 'rgba(59, 130, 246, 0.35)'), // Cyan-Blue
      makeGlowSprite('rgba(168, 85, 247, 0.95)', 'rgba(139, 92, 246, 0.35)'), // Violet
      makeGlowSprite('rgba(103, 232, 249, 0.95)', 'rgba(34, 211, 238, 0.35)'), // Aqua
    ];

    const spritesAurora = [
      makeGlowSprite('rgba(217, 70, 239, 0.95)', 'rgba(168, 85, 247, 0.35)'), // Fuchsia
      makeGlowSprite('rgba(139, 92, 246, 0.95)', 'rgba(99, 102, 241, 0.35)'), // Indigo-Violet
      makeGlowSprite('rgba(56, 189, 248, 0.95)', 'rgba(56, 189, 248, 0.35)'), // Starlight Cyan
    ];

    // 1. Build sculptural 3D DNA-Wave Helix particles
    const helixParticles: HelixParticle[] = [];
    const rungs: RungPair[] = [];
    const strandCount = 58;
    const turns = 2.6;

    for (let i = 0; i < strandCount; i++) {
      const progress = i / (strandCount - 1);
      const yNorm = (progress - 0.5) * 2.0;
      const t = progress * Math.PI * 2 * turns;

      // Primary Strand A + subtle accompanying micro-particle
      helixParticles.push({
        t,
        strand: 0,
        yNorm,
        size: 1.7 + (i % 3) * 0.3,
        colorIndex: i % 5 === 0 ? 2 : 0,
        jitterPhase: i * 0.7,
        jitterAmp: 0,
        dx: 0,
        dy: 0,
        vx: 0,
        vy: 0,
      });

      // Secondary Strand B (180deg offset)
      helixParticles.push({
        t: t + Math.PI,
        strand: 1,
        yNorm,
        size: 1.7 + ((i + 1) % 3) * 0.3,
        colorIndex: i % 5 === 0 ? 2 : 1,
        jitterPhase: i * 0.9,
        jitterAmp: 0,
        dx: 0,
        dy: 0,
        vx: 0,
        vy: 0,
      });

      // Ethereal mist particles along the helix envelope
      if (i % 2 === 0) {
        helixParticles.push({
          t: t + (i % 4 === 0 ? 0.35 : Math.PI - 0.35),
          strand: i % 4 === 0 ? 0 : 1,
          yNorm,
          size: 0.9 + (i % 3) * 0.25,
          colorIndex: (i % 3) as 0 | 1 | 2,
          jitterPhase: i * 1.3,
          jitterAmp: 14 + (i % 4) * 5,
          dx: 0,
          dy: 0,
          vx: 0,
          vy: 0,
        });
      }

      if (i % 3 === 1 && i > 2 && i < strandCount - 3) {
        rungs.push({ t, yNorm });
      }
    }

    // 2. Build full-screen ambient neural constellation nodes
    const nodes: ConstellationNode[] = [];
    const nodeCount = 76;
    for (let i = 0; i < nodeCount; i++) {
      // Deterministic pseudo-random spread for zero-jank consistent composition
      const seedA = Math.sin(i * 12.9898) * 43758.5453;
      const seedB = Math.sin(i * 78.233) * 24634.6345;
      const rx = seedA - Math.floor(seedA);
      const ry = seedB - Math.floor(seedB);

      nodes.push({
        nx: rx,
        ny: ry,
        z: 0.35 + ((i * 19) % 65) / 100,
        vx: (((i % 7) - 3) * 0.000045) || 0.00003,
        vy: ((((i * 3) % 7) - 3) * 0.00004) || -0.000025,
        size: 0.85 + (i % 3) * 0.45,
        colorIndex: (i % 3) as 0 | 1 | 2,
        pulsePhase: i * 0.65,
        sx: 0,
        sy: 0,
        dx: 0,
        dy: 0,
        pushVx: 0,
        pushVy: 0,
      });
    }

    let width = window.innerWidth;
    let height = window.innerHeight;

    const syncSize = () => {
      const rect = wrapper.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncSize();
    const resizeObserver = new ResizeObserver(syncSize);
    resizeObserver.observe(wrapper);

    // Track pointer smoothly across the entire hero without blocking UI clicks
    const onPointerMove = (e: PointerEvent) => {
      const rect = wrapper.getBoundingClientRect();
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;

      if (!inside) {
        pointerRef.current.active = false;
        return;
      }

      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      pointerRef.current.x = x;
      pointerRef.current.y = y;
      pointerRef.current.active = true;

      spotX.set(x);
      spotY.set(y);
    };

    const onPointerDown = (e: PointerEvent) => {
      // Ignore clicks on buttons/links/dock so UI interactions stay focused
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, nav')) return;

      const rect = wrapper.getBoundingClientRect();
      if (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      ) {
        return;
      }

      if (ripplesRef.current.length >= 3) {
        ripplesRef.current.shift();
      }
      ripplesRef.current.push({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        radius: 8,
        maxRadius: Math.min(width, height) * 0.45,
        alpha: 0.45,
      });
    };

    const onWindowBlur = () => {
      pointerRef.current.active = false;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('blur', onWindowBlur);

    let isVisible = true;
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 },
    );
    intersectionObserver.observe(wrapper);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const renderFrame = (now: number) => {
      rafId = requestAnimationFrame(renderFrame);
      if (!isVisible || document.hidden) {
        lastTime = now;
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (!prefersReducedMotion) {
        elapsed += dt;
      }

      ctx.clearRect(0, 0, width, height);

      const isMobile = width < 768;
      const isAurora = luxeModeRef.current === 'aurora';
      const sprites = isAurora ? spritesAurora : spritesMidnight;
      const ptr = pointerRef.current;

      // Update active click ripples
      const ripples = ripplesRef.current;
      for (let r = ripples.length - 1; r >= 0; r--) {
        const wave = ripples[r];
        wave.radius += dt * 420;
        wave.alpha *= Math.pow(0.18, dt);
        if (wave.radius >= wave.maxRadius || wave.alpha < 0.015) {
          ripples.splice(r, 1);
        } else {
          ctx.beginPath();
          ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
          ctx.strokeStyle = isAurora
            ? `rgba(217, 70, 239, ${wave.alpha.toFixed(3)})`
            : `rgba(56, 189, 248, ${wave.alpha.toFixed(3)})`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      // ─── LAYER 1: Full-screen ambient neural constellation ───
      const mouseConnDist = isMobile ? 120 : 190;
      const mouseConnDistSq = mouseConnDist * mouseConnDist;
      const nodeConnDist = isMobile ? 95 : 135;
      const nodeConnDistSq = nodeConnDist * nodeConnDist;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!prefersReducedMotion) {
          n.nx += n.vx * (dt * 60);
          n.ny += n.vy * (dt * 60);
          if (n.nx < -0.04) n.nx = 1.04;
          if (n.nx > 1.04) n.nx = -0.04;
          if (n.ny < -0.04) n.ny = 1.04;
          if (n.ny > 1.04) n.ny = -0.04;
        }

        // Subtle pointer parallax shift by depth
        const parallaxX = ptr.active ? ((ptr.x / width) - 0.5) * -28 * n.z : 0;
        const parallaxY = ptr.active ? ((ptr.y / height) - 0.5) * -22 * n.z : 0;

        let bx = n.nx * width + parallaxX;
        let by = n.ny * height + parallaxY;

        // Cursor gentle magnetic attraction / swirl
        if (ptr.active) {
          const dx = ptr.x - (bx + n.dx);
          const dy = ptr.y - (by + n.dy);
          const d2 = dx * dx + dy * dy;
          if (d2 < 26000 && d2 > 4) {
            const d = Math.sqrt(d2);
            const force = ((160 - d) / 160) * 0.45;
            n.pushVx += (dx / d) * force;
            n.pushVy += (dy / d) * force;
          }
        }

        // Ripple wave push
        for (let r = 0; r < ripples.length; r++) {
          const wave = ripples[r];
          const rx = bx + n.dx - wave.x;
          const ry = by + n.dy - wave.y;
          const dist = Math.sqrt(rx * rx + ry * ry);
          if (Math.abs(dist - wave.radius) < 36 && dist > 1) {
            n.pushVx += (rx / dist) * 2.6;
            n.pushVy += (ry / dist) * 2.6;
          }
        }

        n.pushVx += -n.dx * 0.04;
        n.pushVy += -n.dy * 0.04;
        n.pushVx *= 0.9;
        n.pushVy *= 0.9;
        n.dx += n.pushVx;
        n.dy += n.pushVy;

        n.sx = bx + n.dx;
        n.sy = by + n.dy;
      }

      // Draw soft constellation connections (stronger near cursor, subtle across canvas)
      ctx.lineWidth = 0.85;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        let aMouseFactor = 0;
        if (ptr.active) {
          const mdx = a.sx - ptr.x;
          const mdy = a.sy - ptr.y;
          const md2 = mdx * mdx + mdy * mdy;
          if (md2 < mouseConnDistSq) {
            aMouseFactor = 1 - Math.sqrt(md2) / mouseConnDist;
            // Subtle filament from node to cursor
            ctx.strokeStyle = isAurora
              ? `rgba(216, 180, 254, ${(aMouseFactor * 0.22).toFixed(3)})`
              : `rgba(56, 189, 248, ${(aMouseFactor * 0.2).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(ptr.x, ptr.y);
            ctx.stroke();
          }
        }

        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.sx - b.sx;
          const dy = a.sy - b.sy;
          const d2 = dx * dx + dy * dy;
          if (d2 < nodeConnDistSq) {
            const distAlpha = 1 - Math.sqrt(d2) / nodeConnDist;
            const boost = aMouseFactor > 0 ? 0.16 + aMouseFactor * 0.22 : 0.055;
            const alpha = distAlpha * boost;
            if (alpha > 0.015) {
              ctx.strokeStyle = isAurora
                ? `rgba(167, 139, 250, ${alpha.toFixed(3)})`
                : `rgba(148, 163, 184, ${alpha.toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(a.sx, a.sy);
              ctx.lineTo(b.sx, b.sy);
              ctx.stroke();
            }
          }
        }
      }

      // ─── LAYER 2: Sculptural Full-Screen 3D DNA-Wave Ribbon ───
      // Positioned gracefully on the right side on desktop, softly centered behind on mobile
      const cx = isMobile ? width * 0.56 : width * 0.74;
      const cy = isMobile ? height * 0.54 : height * 0.5;
      const helixRadius = isMobile ? Math.min(width, height) * 0.19 : Math.min(width * 0.125, 175);
      const helixHalfHeight = isMobile ? height * 0.34 : Math.min(height * 0.44, 420);
      const perspective = 680;
      const spin = elapsed * 0.72;

      // Smooth pointer-driven 3D angle tilt
      const tiltOffset = ptr.active ? ((ptr.x / width) - 0.5) * 0.14 : 0;
      const tiltAngle = -0.46 + tiltOffset;
      const cosTilt = Math.cos(tiltAngle);
      const sinTilt = Math.sin(tiltAngle);
      const mobileDim = isMobile ? 0.42 : 1;

      // Draw luminous base-pair rungs
      ctx.lineWidth = 1.2;
      for (let i = 0; i < rungs.length; i++) {
        const r = rungs[i];
        const waveSway = Math.sin(r.yNorm * 2.1 + elapsed * 0.9) * 18;
        const angleA = r.t + spin;
        const angleB = angleA + Math.PI;
        const localY = r.yNorm * helixHalfHeight;

        const xA0 = Math.cos(angleA) * helixRadius + waveSway;
        const zA = Math.sin(angleA) * helixRadius;
        const xB0 = Math.cos(angleB) * helixRadius + waveSway;
        const zB = Math.sin(angleB) * helixRadius;

        const rxA = xA0 * cosTilt - localY * sinTilt;
        const ryA = xA0 * sinTilt + localY * cosTilt;
        const rxB = xB0 * cosTilt - localY * sinTilt;
        const ryB = xB0 * sinTilt + localY * cosTilt;

        const scaleA = perspective / (perspective + zA);
        const scaleB = perspective / (perspective + zB);

        const sxA = cx + rxA * scaleA;
        const syA = cy + ryA * scaleA;
        const sxB = cx + rxB * scaleB;
        const syB = cy + ryB * scaleB;

        const avgDepth = ((zA + zB) * 0.5 + helixRadius) / (helixRadius * 2);
        const alpha = (0.1 + (1 - avgDepth) * 0.24) * mobileDim;
        ctx.strokeStyle = isAurora
          ? `rgba(216, 180, 254, ${alpha.toFixed(3)})`
          : `rgba(125, 211, 252, ${alpha.toFixed(3)})`;

        ctx.beginPath();
        ctx.moveTo(sxA, syA);
        ctx.lineTo(sxB, syB);
        ctx.stroke();
      }

      // Draw glowing particles with additive blending
      ctx.globalCompositeOperation = 'lighter';

      // Render ambient constellation nodes as glowing stars
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const pulse = 0.72 + 0.28 * Math.sin(elapsed * 2 + n.pulsePhase);
        const spriteSize = (n.size * 5.2 + 3) * n.z;
        ctx.globalAlpha = (0.28 + n.z * 0.45) * pulse;
        ctx.drawImage(
          sprites[n.colorIndex],
          n.sx - spriteSize * 0.5,
          n.sy - spriteSize * 0.5,
          spriteSize,
          spriteSize,
        );
      }

      // Render 3D sculptural helix particles
      for (let i = 0; i < helixParticles.length; i++) {
        const p = helixParticles[i];
        const waveSway = Math.sin(p.yNorm * 2.1 + elapsed * 0.9) * 18;
        const ang = p.t + spin;

        let lx = Math.cos(ang) * helixRadius + waveSway;
        let lz = Math.sin(ang) * helixRadius;
        let ly = p.yNorm * helixHalfHeight;

        if (p.jitterAmp > 0) {
          lx += Math.cos(elapsed * 1.3 + p.jitterPhase) * p.jitterAmp;
          ly += Math.sin(elapsed * 1.1 + p.jitterPhase) * (p.jitterAmp * 0.65);
        }

        const rx = lx * cosTilt - ly * sinTilt;
        const ry = lx * sinTilt + ly * cosTilt;

        const depthScale = perspective / (perspective + lz);
        let px = cx + rx * depthScale;
        let py = cy + ry * depthScale;

        // Interactive cursor wake repulsion
        if (ptr.active) {
          const distX = px + p.dx - ptr.x;
          const distY = py + p.dy - ptr.y;
          const distSq = distX * distX + distY * distY;
          const radiusLimit = 110;
          if (distSq < radiusLimit * radiusLimit && distSq > 0.01) {
            const dist = Math.sqrt(distSq);
            const push = ((radiusLimit - dist) / radiusLimit) * 4.0;
            p.vx += (distX / dist) * push;
            p.vy += (distY / dist) * push;
          }
        }

        // Click shockwave impulse
        for (let r = 0; r < ripples.length; r++) {
          const wave = ripples[r];
          const wx = px + p.dx - wave.x;
          const wy = py + p.dy - wave.y;
          const dist = Math.sqrt(wx * wx + wy * wy);
          if (Math.abs(dist - wave.radius) < 42 && dist > 1) {
            p.vx += (wx / dist) * 4.5;
            p.vy += (wy / dist) * 4.5;
          }
        }

        p.vx += -p.dx * 0.075;
        p.vy += -p.dy * 0.075;
        p.vx *= 0.85;
        p.vy *= 0.85;
        p.dx += p.vx;
        p.dy += p.vy;

        px += p.dx;
        py += p.dy;

        const depthFactor = Math.max(0.25, Math.min(1, 1 - (lz + helixRadius) / (helixRadius * 2.4)));
        const spriteSize = p.size * depthScale * 7.2 + 4;
        const edgeFade = 1 - Math.pow(Math.abs(p.yNorm), 3.4) * 0.65;
        const alpha = (0.32 + depthFactor * 0.68) * edgeFade * mobileDim;

        ctx.globalAlpha = Math.max(0.05, alpha);
        ctx.drawImage(
          sprites[p.colorIndex],
          px - spriteSize * 0.5,
          py - spriteSize * 0.5,
          spriteSize,
          spriteSize,
        );
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [spotX, spotY]);

  const isAurora = luxeMode === 'aurora';

  return (
    <motion.div
      ref={wrapperRef}
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
      style={{ y: scrollParallaxY, opacity: scrollOpacity }}
      className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none z-0"
      aria-hidden="true"
    >
      {/* Motion JS interactive cursor spotlight bloom */}
      <motion.div
        className="absolute w-[520px] h-[520px] -ml-[260px] -mt-[260px] rounded-full pointer-events-none blur-3xl opacity-45"
        style={{
          x: smoothSpotX,
          y: smoothSpotY,
          background: isAurora
            ? 'radial-gradient(circle, rgba(217,70,239,0.22) 0%, rgba(139,92,246,0.1) 45%, transparent 70%)'
            : 'radial-gradient(circle, rgba(56,189,248,0.2) 0%, rgba(59,130,246,0.08) 45%, transparent 70%)',
        }}
      />

      {/* Ambient sculptural nebula glow behind the right-side 3D wave */}
      <motion.div
        className="hidden md:block absolute right-[4%] top-1/2 -translate-y-1/2 w-[520px] h-[640px] rounded-full blur-[110px] pointer-events-none"
        style={{
          background: isAurora
            ? 'radial-gradient(circle, rgba(168,85,247,0.22) 0%, rgba(217,70,239,0.12) 45%, transparent 72%)'
            : 'radial-gradient(circle, rgba(56,189,248,0.18) 0%, rgba(139,92,246,0.12) 45%, transparent 72%)',
        }}
        animate={{ scale: [0.96, 1.04, 0.96], opacity: [0.6, 0.85, 0.6] }}
        transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Full-screen borderless particle canvas */}
      <canvas ref={canvasRef} className="relative z-10 w-full h-full block" />
    </motion.div>
  );
};
