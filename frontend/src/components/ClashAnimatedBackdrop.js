import React, { useEffect, useRef } from "react";

/**
 * Smooth 60fps ambient animated Clash valley backdrop (drifting clouds, golden sunbeams,
 * rising Elixir droplets, and warm gold sparks) so the No-Code studio feels alive like a
 * looping background video without obscuring workflow nodes.
 */
export default function ClashAnimatedBackdrop() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let animId = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      canvas.width = parent.clientWidth;
      canvas.height = parent.clientHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    // Floating Elixir & Gold Clash orbs
    const particles = Array.from({ length: 34 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      r: 3 + (i % 5) * 2.2,
      speedY: 0.00025 + (i % 4) * 0.00012,
      drift: (Math.random() - 0.5) * 0.00018,
      phase: Math.random() * Math.PI * 2,
      kind: i % 3 === 0 ? "elixir" : i % 3 === 1 ? "gold" : "spark",
    }));

    // Soft drifting sunlit clouds
    const clouds = Array.from({ length: 7 }, (_, i) => ({
      x: i / 7,
      y: 0.1 + (i % 3) * 0.16,
      scale: 0.7 + (i % 3) * 0.35,
      speed: 0.00008 + (i % 4) * 0.00003,
    }));

    let t = 0;
    const draw = () => {
      t += 0.016;
      const w = canvas.width;
      const h = canvas.height;
      if (!w || !h) {
        animId = requestAnimationFrame(draw);
        return;
      }

      // 1. Warm sunlit Clash valley gradient sky
      const sky = ctx.createLinearGradient(0, 0, w, h);
      sky.addColorStop(0, "#fdf2e2");
      sky.addColorStop(0.55, "#f7e0c0");
      sky.addColorStop(1, "#efd0a8");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // 2. Animated warm sunbeams sweeping slowly from top-left
      ctx.save();
      ctx.translate(w * 0.18, h * 0.08);
      for (let i = 0; i < 5; i++) {
        const angle = 0.25 + i * 0.22 + Math.sin(t * 0.3 + i) * 0.04;
        ctx.save();
        ctx.rotate(angle);
        const beam = ctx.createLinearGradient(0, 0, w * 0.9, 0);
        beam.addColorStop(0, "rgba(255, 224, 150, 0.28)");
        beam.addColorStop(1, "rgba(255, 224, 150, 0)");
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(0, -18);
        ctx.lineTo(w * 0.95, -95);
        ctx.lineTo(w * 0.95, 95);
        ctx.lineTo(0, 18);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // 3. Rolling distant Clash hills (warm parallax silhouettes)
      ctx.fillStyle = "rgba(218, 174, 122, 0.24)";
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 40) {
        const y = h * 0.78 + Math.sin(x * 0.004 + t * 0.25) * 18;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgba(198, 146, 88, 0.18)";
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 40) {
        const y = h * 0.86 + Math.cos(x * 0.005 - t * 0.32) * 14;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // 4. Drifting Clash valley clouds
      clouds.forEach((c) => {
        c.x += c.speed;
        if (c.x > 1.2) c.x = -0.2;
        const cx = c.x * w;
        const cy = c.y * h;
        const s = c.scale * 44;
        ctx.fillStyle = "rgba(255, 252, 245, 0.45)";
        ctx.beginPath();
        ctx.arc(cx, cy, s, 0, Math.PI * 2);
        ctx.arc(cx + s * 0.85, cy - s * 0.2, s * 0.8, 0, Math.PI * 2);
        ctx.arc(cx + s * 1.6, cy + s * 0.08, s * 0.7, 0, Math.PI * 2);
        ctx.fill();
      });

      // 5. Rising Elixir droplets & Gold sparks
      particles.forEach((p) => {
        p.y -= p.speedY;
        p.x += p.drift + Math.sin(t + p.phase) * 0.00012;
        if (p.y < -0.05) {
          p.y = 1.05;
          p.x = Math.random();
        }
        const px = p.x * w;
        const py = p.y * h;
        const pulse = 0.7 + 0.3 * Math.sin(t * 2 + p.phase);

        if (p.kind === "elixir") {
          ctx.fillStyle = `rgba(184, 51, 217, ${0.18 * pulse})`;
          ctx.beginPath();
          ctx.arc(px, py, p.r * 1.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(213, 103, 255, ${0.42 * pulse})`;
          ctx.beginPath();
          ctx.arc(px, py, p.r * 0.75, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === "gold") {
          ctx.fillStyle = `rgba(245, 178, 40, ${0.24 * pulse})`;
          ctx.beginPath();
          ctx.arc(px, py, p.r * 1.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(255, 214, 92, ${0.5 * pulse})`;
          ctx.beginPath();
          ctx.arc(px, py, p.r * 0.65, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(255, 255, 255, ${0.45 * pulse})`;
          ctx.beginPath();
          ctx.arc(px, py, p.r * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div className="clash-video-backdrop" aria-hidden="true">
      <canvas ref={canvasRef} className="clash-video-canvas" />
      <div className="clash-video-vignette" />
    </div>
  );
}
