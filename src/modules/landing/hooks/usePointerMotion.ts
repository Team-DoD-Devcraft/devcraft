import React from "react";
import { useMotionValue, useSpring, useTransform } from "framer-motion";

const spring = { stiffness: 220, damping: 22, mass: 0.6 };

/** 3D tilt that follows the pointer across an element. */
export function useTilt(max = 6) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotateX = useSpring(useTransform(y, [-0.5, 0.5], [max, -max]), spring);
  const rotateY = useSpring(useTransform(x, [-0.5, 0.5], [-max, max]), spring);

  const onMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    x.set((e.clientX - r.left) / r.width - 0.5);
    y.set((e.clientY - r.top) / r.height - 0.5);
  };
  const onMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  return { rotateX, rotateY, onMouseMove, onMouseLeave };
}

/** Element drifts slightly toward the pointer, then springs back. */
export function useMagnetic(strength = 0.3) {
  const x = useSpring(0, spring);
  const y = useSpring(0, spring);

  const onMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    x.set((e.clientX - (r.left + r.width / 2)) * strength);
    y.set((e.clientY - (r.top + r.height / 2)) * strength);
  };
  const onMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  return { x, y, onMouseMove, onMouseLeave };
}