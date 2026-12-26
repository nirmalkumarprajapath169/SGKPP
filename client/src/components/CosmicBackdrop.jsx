import { useEffect, useRef } from 'react';

export function CosmicBackdrop() {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d', { alpha: true });
    if (!canvas || !context) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const stars = [], sparks = [];
    let width = 0, height = 0, raf = 0, nextShootingStar = 0, hidden = document.hidden, lastFrame = -1;
    const lowPower = window.matchMedia('(max-width: 700px), (pointer: coarse)').matches || (navigator.deviceMemory && navigator.deviceMemory <= 4);
    const frameInterval = lowPower ? 1000 / 30 - 3 : 1000 / 45 - 3;
    let dayMode = document.documentElement.dataset.theme === 'day';
    const random = (min, max) => min + Math.random() * (max - min);
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      width = window.innerWidth; height = window.innerHeight;
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
      canvas.style.width = width + 'px'; canvas.style.height = height + 'px';
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars.length = 0;
      const count = lowPower
        ? Math.min(54, Math.max(26, Math.floor(width * height / 15000)))
        : Math.min(115, Math.max(48, Math.floor(width * height / 8500)));
      for (let i = 0; i < count; i++) stars.push({ x: random(0, width), y: random(0, height), r: random(.45, 1.55), alpha: random(.3, .95), depth: random(.1, 1), phase: random(0, 6) });
    }
    function shoot(now) {
      const x = random(width * .3, width * .95), y = random(8, height * .54);
      const length = random(90, 190), angle = random(.32, .7);
      sparks.push({ x, y, vx: Math.cos(angle) * random(430, 650), vy: Math.sin(angle) * random(430, 650), age: 0, duration: random(.65, 1.05), tail: length, breakAt: random(.22, .4), broken: false });
      nextShootingStar = now + random(3600, 6500);
    }
    function paint(now) {
      if (hidden || motion.matches || dayMode) return;
      if (lastFrame >= 0 && now - lastFrame < frameInterval) { raf = requestAnimationFrame(paint); return; }
      const elapsed = lastFrame >= 0 ? Math.min((now - lastFrame) / 1000, .05) : .016;
      lastFrame = now;
      const time = now / 1000, scroll = window.scrollY || 0;
      context.clearRect(0, 0, width, height);
      for (const star of stars) {
        const y = ((star.y - scroll * star.depth * .11) % height + height) % height;
        const glow = .72 + Math.sin(time * .75 + star.phase) * .2;
        context.fillStyle = `rgba(239,233,255,${star.alpha * glow})`;
        context.beginPath(); context.arc(star.x, y, star.r, 0, Math.PI * 2); context.fill();
      }
      if (now >= nextShootingStar) shoot(now);
      for (let i = sparks.length - 1; i >= 0; i--) {
        const star = sparks[i]; star.age += elapsed;
        const progress = star.age / star.duration;
        if (!star.broken && progress >= star.breakAt) {
          star.broken = true;
          for (let n = 0; n < 7; n++) {
            const angle = random(0, Math.PI * 2), speed = random(35, 150);
            star.particles ||= [];
            star.particles.push({ x: star.x, y: star.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: random(.18, .48) });
          }
        }
        if (progress >= 1) { sparks.splice(i, 1); continue; }
        if (!star.broken) {
          star.x += star.vx * elapsed; star.y += star.vy * elapsed;
          const gradient = context.createLinearGradient(star.x - star.vx / 42, star.y - star.vy / 42, star.x, star.y);
          gradient.addColorStop(0, 'rgba(207,190,255,0)'); gradient.addColorStop(1, 'rgba(255,250,255,.95)');
          context.strokeStyle = gradient; context.lineWidth = 1.8; context.beginPath();
          context.moveTo(star.x - Math.cos(Math.atan2(star.vy, star.vx)) * star.tail, star.y - Math.sin(Math.atan2(star.vy, star.vx)) * star.tail);
          context.lineTo(star.x, star.y); context.stroke();
        }
        for (let p = (star.particles || []).length - 1; p >= 0; p--) {
          const spark = star.particles[p]; spark.life -= elapsed; spark.x += spark.vx * elapsed; spark.y += spark.vy * elapsed;
          if (spark.life <= 0) { star.particles.splice(p, 1); continue; }
          context.fillStyle = `rgba(255,229,190,${spark.life * 1.7})`; context.fillRect(spark.x, spark.y, 2, 2);
        }
      }
      raf = requestAnimationFrame(paint);
    }
    function start() { cancelAnimationFrame(raf); if (!hidden && !motion.matches && !dayMode) { nextShootingStar = performance.now() + 900; raf = requestAnimationFrame(paint); } else context.clearRect(0, 0, width, height); }
    const visibility = () => { hidden = document.hidden; start(); };
    const themeChange = event => { dayMode = event.detail === 'day'; start(); };
    resize(); start();
    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('sgkpp-theme-change', themeChange);
    motion.addEventListener?.('change', start);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', visibility); window.removeEventListener('sgkpp-theme-change', themeChange); motion.removeEventListener?.('change', start); };
  }, []);
  return <canvas className="cosmic-canvas" aria-hidden="true" ref={canvasRef}/>;
}
