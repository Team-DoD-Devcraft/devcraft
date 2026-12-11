import React, { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

type Node = {x: number;y: number;vx: number;vy: number;r: number;};
type Pulse = {a: number;b: number;t: number;};

const LINK_DISTANCE = 140;
const MOUSE_DISTANCE = 180;
const BRAND = "31, 94, 255";

/**
 * Calm, page-wide animated network: slowly drifting nodes, hairline links,
 * occasional data pulses travelling between nodes, and a gentle response
 * to the pointer and to scrolling.
 */
export function TechBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;
    let raf = 0;
    let nodes: Node[] = [];
    const pulses: Pulse[] = [];
    const mouse = { x: -9999, y: -9999 };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(90, Math.floor(width * height / 16000));
      nodes = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.22,
        vy: (Math.random() - 0.5) * 0.22,
        r: Math.random() * 1.3 + 0.8
      }));
    };

    const positions = () => {
      const offset = window.scrollY * 0.12 % height;
      return nodes.map((n) => {
        let y = n.y - offset;
        if (y < 0) y += height;
        return { x: n.x, y };
      });
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      if (!reduce) {
        for (const n of nodes) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < 0 || n.x > width) n.vx *= -1;
          if (n.y < 0 || n.y > height) n.vy *= -1;
        }
      }

      const pts = positions();

      // Links between nearby nodes
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const dx = pts[i].x - pts[j].x;
          const dy = pts[i].y - pts[j].y;
          const d = Math.hypot(dx, dy);
          if (d < LINK_DISTANCE) {
            ctx.strokeStyle = `rgba(${BRAND}, ${(1 - d / LINK_DISTANCE) * 0.16})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(pts[i].x, pts[i].y);
            ctx.lineTo(pts[j].x, pts[j].y);
            ctx.stroke();
          }
        }
        // Links to the pointer
        const md = Math.hypot(pts[i].x - mouse.x, pts[i].y - mouse.y);
        if (md < MOUSE_DISTANCE) {
          ctx.strokeStyle = `rgba(${BRAND}, ${(1 - md / MOUSE_DISTANCE) * 0.35})`;
          ctx.beginPath();
          ctx.moveTo(pts[i].x, pts[i].y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.stroke();
        }
      }

      // Nodes
      pts.forEach((p, i) => {
        ctx.fillStyle = `rgba(${BRAND}, 0.42)`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, nodes[i].r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Data pulses travelling along links
      if (!reduce) {
        if (pulses.length < 5 && Math.random() < 0.03 && pts.length > 1) {
          const a = Math.floor(Math.random() * pts.length);
          let best = -1;
          let bestD = LINK_DISTANCE;
          pts.forEach((p, k) => {
            if (k === a) return;
            const d = Math.hypot(p.x - pts[a].x, p.y - pts[a].y);
            if (d < bestD) {
              bestD = d;
              best = k;
            }
          });
          if (best >= 0) pulses.push({ a, b: best, t: 0 });
        }
        for (let k = pulses.length - 1; k >= 0; k--) {
          const pulse = pulses[k];
          pulse.t += 0.014;
          const pa = pts[pulse.a];
          const pb = pts[pulse.b];
          const far = Math.hypot(pa.x - pb.x, pa.y - pb.y) > LINK_DISTANCE * 1.2;
          if (pulse.t >= 1 || far) {
            pulses.splice(k, 1);
            continue;
          }
          const x = pa.x + (pb.x - pa.x) * pulse.t;
          const y = pa.y + (pb.y - pa.y) * pulse.t;
          ctx.fillStyle = `rgba(${BRAND}, 0.15)`;
          ctx.beginPath();
          ctx.arc(x, y, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(${BRAND}, 0.9)`;
          ctx.beginPath();
          ctx.arc(x, y, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        raf = requestAnimationFrame(draw);
      }
    };

    const onMove = (e: PointerEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      if (reduce) draw();
    };
    const onLeave = () => {
      mouse.x = -9999;
      mouse.y = -9999;
    };
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) draw();
    };
    const onResize = () => {
      resize();
      if (reduce) draw();
    };

    resize();
    draw();
    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onMove);
    document.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reduce]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-white">
      {/* Faint engineering grid, fading toward the edges */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
          "linear-gradient(rgba(11,20,48,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(11,20,48,0.045) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: "radial-gradient(ellipse 80% 70% at 50% 40%, #000 30%, transparent 100%)",
          WebkitMaskImage: "radial-gradient(ellipse 80% 70% at 50% 40%, #000 30%, transparent 100%)"
        }} />
      
      <canvas ref={canvasRef} className="absolute inset-0" />
    </div>);

}