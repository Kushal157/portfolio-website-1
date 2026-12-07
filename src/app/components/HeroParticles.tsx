import React, { useEffect, useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';

interface HeroParticlesProps {
  luxeMode?: 'midnight' | 'aurora';
}

interface HelixParticle {
  // Parametric helix coordinates
  t: number;
  strand: 0 | 1 | 2; // 0 = strand A, 1 = strand B, 2 = ambient orbital
  baseRadius: number;
  yOffset: number;
  phase: number;
  size: number;
  colorIndex: 0 | 1 | 2;
  // Interactive spring displacement
  dx: number;
  dy: number;
  vx: number;
  vy: number;
  // Orbital-only properties
  orbitSpeed: number;
  orbitTilt: number;
}

interface RungPair {
  t: number;
  yOffset: number;
  colorIndex: 0 | 1 | 2;
}

export const HeroParticles: React.FC<HeroParticlesProps> = ({ luxeMode = 'midnight' }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: -9999,
    y: -9999,
    active: false,
  });
  const luxeModeRef = useRef(luxeMode);
  luxeModeRef.current = luxeMode;

  // Motion JS interactive 3D tilt springs
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const springConfig = { stiffness: 140, damping: 18, mass: 0.6 };
  const smoothX = useSpring(mouseX, springConfig);
  const smoothY = useSpring(mouseY, springConfig);

  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-14, 14]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [14, -14]);
  const glowX = useTransform(smoothX, [-0.5, 0.5], [-18, 18]);
  const glowY = useTransform(smoothY, [-0.5, 0.5], [-18, 18]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(nx);
    mouseY.set(ny);

    pointerRef.current.x = e.clientX - rect.left;
    pointerRef.current.y = e.clientY - rect.top;
    pointerRef.current.active = true;
  };

  const handlePointerLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
    pointerRef.current.active = false;
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    // Pre-bake radial glow sprites for zero-cost particle rendering
    const makeGlowSprite = (innerColor: string, midColor: string) => {
      const sprite = document.createElement('canvas');
      sprite.width = 32;
      sprite.height = 32;
      const sCtx = sprite.getContext('2d');
      if (sCtx) {
        const grad = sCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.22, innerColor);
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
      makeGlowSprite('rgba(103, 232, 249, 0.95)', 'rgba(34, 211, 238, 0.35)'), // Bright Aqua
    ];

    const spritesAurora = [
      makeGlowSprite('rgba(217, 70, 239, 0.95)', 'rgba(168, 85, 247, 0.35)'), // Fuchsia
      makeGlowSprite('rgba(139, 92, 246, 0.95)', 'rgba(99, 102, 241, 0.35)'), // Indigo-Violet
      makeGlowSprite('rgba(56, 189, 248, 0.95)', 'rgba(56, 189, 248, 0.35)'), // Starlight Cyan
    ];

    // Build particles once: 2 helix strands + rung dots + ambient orbitals
    const particles: HelixParticle[] = [];
    const rungs: RungPair[] = [];

    const strandPoints = 46;
    const turns = 2.15;

    for (let i = 0; i < strandPoints; i++) {
      const progress = i / (strandPoints - 1);
      const yOffset = (progress - 0.5) * 2.0; // normalized -1 to 1
      const t = progress * Math.PI * 2 * turns;

      // Strand A
      particles.push({
        t,
        strand: 0,
        baseRadius: 1,
        yOffset,
        phase: 0,
        size: 1.55 + (i % 3) * 0.25,
        colorIndex: i % 4 === 0 ? 2 : 0,
        dx: 0,
        dy: 0,
        vx: 0,
        vy: 0,
        orbitSpeed: 0,
        orbitTilt: 0,
      });

      // Strand B (180deg offset)
      particles.push({
        t: t + Math.PI,
        strand: 1,
        baseRadius: 1,
        yOffset,
        phase: Math.PI,
        size: 1.55 + ((i + 1) % 3) * 0.25,
        colorIndex: i % 4 === 0 ? 2 : 1,
        dx: 0,
        dy: 0,
        vx: 0,
        vy: 0,
        orbitSpeed: 0,
        orbitTilt: 0,
      });

      // Base-pair rung every 3rd step
      if (i % 3 === 1 && i > 1 && i < strandPoints - 2) {
        rungs.push({
          t,
          yOffset,
          colorIndex: i % 2 === 0 ? 0 : 1,
        });
      }
    }

    // Ambient quantum orbital particles
    const ambientCount = 64;
    for (let i = 0; i < ambientCount; i++) {
      particles.push({
        t: (i / ambientCount) * Math.PI * 2,
        strand: 2,
        baseRadius: 1.05 + (i % 5) * 0.18,
        yOffset: ((i * 37) % 100) / 50 - 1,
        phase: (i * 1.618) % (Math.PI * 2),
        size: 0.75 + (i % 3) * 0.35,
        colorIndex: (i % 3) as 0 | 1 | 2,
        dx: 0,
        dy: 0,
        vx: 0,
        vy: 0,
        orbitSpeed: 0.25 + (i % 4) * 0.12,
        orbitTilt: ((i % 7) - 3) * 0.12,
      });
    }

    let width = 320;
    let height = 320;
    const syncSize = () => {
      const rect = container.getBoundingClientRect();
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
    resizeObserver.observe(container);

    let isVisible = true;
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    intersectionObserver.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    // Pre-computed 28deg diagonal tilt for the DNA helix
    const tiltAngle = -0.48;
    const cosTilt = Math.cos(tiltAngle);
    const sinTilt = Math.sin(tiltAngle);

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

      const cx = width * 0.5;
      const cy = height * 0.5;
      const helixRadius = width * 0.165;
      const helixHalfHeight = height * 0.34;
      const perspective = 520;
      const spin = elapsed * 0.85;

      const isAurora = luxeModeRef.current === 'aurora';
      const sprites = isAurora ? spritesAurora : spritesMidnight;
      const ptr = pointerRef.current;

      // Draw glowing base-pair rungs first (behind particles)
      ctx.lineWidth = 1.15;
      for (let i = 0; i < rungs.length; i++) {
        const r = rungs[i];
        const angleA = r.t + spin;
        const angleB = angleA + Math.PI;
        const localY = r.yOffset * helixHalfHeight;

        const xA0 = Math.cos(angleA) * helixRadius;
        const zA = Math.sin(angleA) * helixRadius;
        const xB0 = Math.cos(angleB) * helixRadius;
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
        const alpha = 0.12 + (1 - avgDepth) * 0.25;
        ctx.strokeStyle = isAurora
          ? `rgba(216, 180, 254, ${alpha.toFixed(3)})`
          : `rgba(125, 211, 252, ${alpha.toFixed(3)})`;

        ctx.beginPath();
        ctx.moveTo(sxA, syA);
        ctx.lineTo(sxB, syB);
        ctx.stroke();
      }

      // Update and render particles with additive glow blending
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        let lx: number;
        let ly: number;
        let lz: number;

        if (p.strand === 2) {
          // Ambient quantum orbital particle
          const ang = p.t + elapsed * p.orbitSpeed + p.phase;
          const orbR = helixRadius * p.baseRadius * 1.26;
          lx = Math.cos(ang) * orbR;
          lz = Math.sin(ang) * orbR;
          ly = p.yOffset * helixHalfHeight * 0.95 + Math.sin(ang * 1.5) * 10;
        } else {
          // Helix strand particle
          const ang = p.t + spin;
          lx = Math.cos(ang) * helixRadius * p.baseRadius;
          lz = Math.sin(ang) * helixRadius * p.baseRadius;
          ly = p.yOffset * helixHalfHeight;
        }

        // Apply diagonal helix tilt
        const rx = lx * cosTilt - ly * sinTilt;
        const ry = lx * sinTilt + ly * cosTilt;

        const depthScale = perspective / (perspective + lz);
        let px = cx + rx * depthScale;
        let py = cy + ry * depthScale;

        // Interactive cursor repulsion with damped spring return
        if (ptr.active) {
          const distX = px + p.dx - ptr.x;
          const distY = py + p.dy - ptr.y;
          const distSq = distX * distX + distY * distY;
          const radiusLimit = 72;
          if (distSq < radiusLimit * radiusLimit && distSq > 0.01) {
            const dist = Math.sqrt(distSq);
            const push = ((radiusLimit - dist) / radiusLimit) * 3.2;
            p.vx += (distX / dist) * push;
            p.vy += (distY / dist) * push;
          }
        }

        // Spring return & damping
        p.vx += -p.dx * 0.085;
        p.vy += -p.dy * 0.085;
        p.vx *= 0.84;
        p.vy *= 0.84;
        p.dx += p.vx;
        p.dy += p.vy;

        px += p.dx;
        py += p.dy;

        // Normalized depth (front = ~1, back = ~0.25)
        const depthFactor = Math.max(0.25, Math.min(1, 1 - (lz + helixRadius) / (helixRadius * 2.5)));
        const spriteSize = (p.size * depthScale * 6.5) + 4;
        const alpha = p.strand === 2 ? depthFactor * 0.68 : 0.35 + depthFactor * 0.65;

        ctx.globalAlpha = alpha;
        const sprite = sprites[p.colorIndex];
        ctx.drawImage(sprite, px - spriteSize * 0.5, py - spriteSize * 0.5, spriteSize, spriteSize);
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
    };
  }, []);

  const isAurora = luxeMode === 'aurora';

  return (
    <motion.div
      ref={containerRef}
      initial={{ opacity: 0, scale: 0.86 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 120, damping: 18, delay: 0.15 }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerCancel={handlePointerLeave}
      className="relative flex items-center justify-center w-72 h-72 md:w-96 md:h-96 select-none cursor-crosshair"
      style={{ perspective: 1000 }}
    >
      {/* Dynamic reactive ambient halo */}
      <motion.div
        className="absolute inset-[-14%] rounded-full blur-3xl pointer-events-none"
        style={{
          x: glowX,
          y: glowY,
          background: isAurora
            ? 'radial-gradient(circle, rgba(217,70,239,0.28) 0%, rgba(139,92,246,0.2) 45%, transparent 72%)'
            : 'radial-gradient(circle, rgba(56,189,248,0.26) 0%, rgba(139,92,246,0.18) 45%, transparent 72%)',
        }}
        animate={{ scale: [0.96, 1.05, 0.96], opacity: [0.65, 0.9, 0.65] }}
        transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Interactive 3D tilted frame via Motion JS */}
      <motion.div
        className="relative w-full h-full flex items-center justify-center will-change-transform"
        style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
      >
        {/* Outer organic spinning liquid energy ring */}
        <div
          className={`absolute inset-0 border-[4px] rounded-[38%_62%_55%_45%/45%_38%_62%_55%] animate-[spin_18s_linear_infinite] will-change-transform pointer-events-none ${
            isAurora
              ? 'border-fuchsia-400/40 shadow-[0_0_24px_rgba(217,70,239,0.25)]'
              : 'border-blue-500/40 shadow-[0_0_24px_rgba(59,130,246,0.28)]'
          }`}
          style={{ transform: 'translateZ(0)' }}
        />

        {/* Middle counter-spinning ring */}
        <div
          className={`absolute inset-[3%] border-[3px] rounded-[55%_45%_38%_62%/62%_55%_45%_38%] animate-[spin_14s_linear_infinite_reverse] will-change-transform pointer-events-none ${
            isAurora
              ? 'border-violet-400/45 shadow-[0_0_18px_rgba(139,92,246,0.25)]'
              : 'border-cyan-400/45 shadow-[0_0_18px_rgba(34,211,238,0.25)]'
          }`}
          style={{ transform: 'translateZ(0)' }}
        />

        {/* Inner crisp ring */}
        <div
          className={`absolute inset-[6%] border-[2.5px] rounded-[45%_55%_62%_38%/38%_45%_55%_62%] animate-[spin_10s_linear_infinite] will-change-transform pointer-events-none ${
            isAurora
              ? 'border-sky-300/45 shadow-[0_0_18px_rgba(56,189,248,0.25)]'
              : 'border-[#a5f3fc]/50 shadow-[0_0_18px_rgba(165,243,252,0.28)]'
          }`}
          style={{ transform: 'translateZ(0)' }}
        />

        {/* Central Deep Cosmos Sphere & Real-time Particle Canvas */}
        <div className="absolute inset-[8%] rounded-full overflow-hidden border border-white/15 shadow-[inset_0_0_40px_rgba(56,189,248,0.18),0_0_32px_rgba(34,211,238,0.22)] bg-[#070b18]/90 z-10">
          {/* Subtle inner radial sheen */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: isAurora
                ? 'radial-gradient(circle at 35% 30%, rgba(217,70,239,0.16), rgba(15,23,42,0.88) 72%)'
                : 'radial-gradient(circle at 35% 30%, rgba(56,189,248,0.15), rgba(7,11,24,0.9) 72%)',
            }}
          />

          <canvas ref={canvasRef} className="relative z-10 w-full h-full block" />
        </div>
      </motion.div>
    </motion.div>
  );
};
