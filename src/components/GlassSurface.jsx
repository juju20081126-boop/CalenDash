import { useId } from "react";

export default function GlassSurface({ children, blur = 8, displacement = 30, saturation = 150, cornerRadius = 0, padding = "0", contentStyle = {}, className = "", style = {} }) {
  const id = useId();
  return (
    <div className={className} style={{ position: "relative", overflow: "hidden", borderRadius: cornerRadius, ...style }}>
      <svg style={{ position: "absolute", width: 0, height: 0 }} aria-hidden="true">
        <defs>
          <filter id={id} x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.015" numOctaves="2" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale={displacement} xChannelSelector="R" yChannelSelector="G" result="warp" />
            <feGaussianBlur in="warp" stdDeviation="0.5" />
          </filter>
        </defs>
      </svg>
      <div
        style={{
          position: "absolute", inset: 0, zIndex: 0,
          filter: `url(#${id})`,
          backdropFilter: `blur(${blur}px) saturate(${saturation}%)`,
          WebkitBackdropFilter: `blur(${blur}px) saturate(${saturation}%)`,
          borderRadius: cornerRadius,
        }}
      />
      <div style={{ position: "relative", zIndex: 1, padding, ...contentStyle }}>
        {children}
      </div>
    </div>
  );
}
