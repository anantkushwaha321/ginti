"use client";

import { motion, useReducedMotion } from "framer-motion";

/**
 * GinTi Brand Mark: Sculpted Coral-Orange "G" ribbon with Golden Checkmark.
 */
export function GinTiTallyMark({
  size = 24,
  animated = false,
  className = "",
}: {
  size?: number;
  animated?: boolean;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const shouldAnimate = animated && !reduced;

  return (
    <motion.img
      src="/brand/icon-192.png"
      alt="GinTi"
      width={size}
      height={size}
      initial={shouldAnimate ? { scale: 0.84, opacity: 0 } : false}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className={`block shrink-0 rounded-xl object-cover ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
