import { motion, useReducedMotion } from "framer-motion";

export function RouteArt({ compact = false }: { compact?: boolean }) {
  const reduce = useReducedMotion();
  return (
    <div
      className={`route-art ${compact ? "route-art--compact" : ""}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 600 430" role="presentation">
        <defs>
          <linearGradient id="route" x1="0" x2="1">
            <stop stopColor="#fb2b74" />
            <stop offset="1" stopColor="#ff594f" />
          </linearGradient>
          <filter id="glow">
            <feGaussianBlur stdDeviation="8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <path
          className="map-line"
          d="M-30 330C70 310 83 195 184 202c116 8 56 151 177 133 91-14 72-126 151-159 43-17 82-4 116 17"
        />
        <path
          className="map-line map-line--two"
          d="M70-15c33 66 2 112 50 153 54 47 117 6 158 62 40 54 1 119 66 160 61 39 109-16 182 18"
        />
        <motion.path
          d="M-20 344C78 318 95 224 190 226c110 2 82 126 175 114 90-12 72-108 143-146 49-26 95-13 129 11"
          fill="none"
          stroke="url(#route)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray="12 16"
          initial={reduce ? {} : { pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 1.8, ease: "easeInOut" }}
        />
        <motion.circle
          cx="190"
          cy="226"
          r="13"
          fill="#fff"
          stroke="#5916d2"
          strokeWidth="7"
          initial={reduce ? {} : { scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.75, type: "spring" }}
        />
        <motion.g
          initial={reduce ? {} : { x: -30, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ delay: 0.7, duration: 0.7 }}
          filter="url(#glow)"
        >
          <circle cx="506" cy="194" r="22" fill="#5916d2" />
          <path
            d="m495 194 8 8 15-19"
            fill="none"
            stroke="#fff"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </motion.g>
      </svg>
      <div className="route-art__parcel">
        <span>Y</span>
        <i />
      </div>
    </div>
  );
}
