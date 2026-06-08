import { forwardRef } from "react";

const LiquidGlassLayer = forwardRef(({
  children,
  blurAmount = 0.12,
  saturation = 130,
  cornerRadius = 12,
  className = "",
  style = {},
  as: Component = "div",
}, ref) => {
  const blur = 4 + blurAmount * 32;

  return (
    <Component
      ref={ref}
      className={className}
      style={{
        position: "relative",
        overflow: "hidden",
        borderRadius: cornerRadius,
        ...style,
      }}
    >
      <span
        style={{
          position: "absolute", inset: 0, borderRadius: cornerRadius,
          backdropFilter: `blur(${blur}px) saturate(${saturation}%)`,
          pointerEvents: "none",
          background: "rgba(120,120,140,0.15)",
          boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.10)",
        }}
      />
      <div style={{ position: "relative", zIndex: 1 }}>
        {children}
      </div>
    </Component>
  );
});

LiquidGlassLayer.displayName = "LiquidGlassLayer";
export default LiquidGlassLayer;
