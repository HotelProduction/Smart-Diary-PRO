import React, { useMemo } from 'react';

interface ParticlesLayerProps {
  enabled: boolean;
}

export function ParticlesLayer({ enabled }: ParticlesLayerProps) {
  const dots = useMemo(() => {
    // Deterministic positions so particles never jump across re-renders
    return Array.from({ length: 20 }, (_, i) => ({
      id: i,
      left: `${(i * 37 + 11) % 98}%`,
      top: `${(i * 53 + 7) % 96}%`,
      delay: `-${(i * 1.3) % 15}s`,
    }));
  }, []);

  if (!enabled) return null;

  return (
    <div className="sd-particles" aria-hidden="true">
      {dots.map((d) => (
        <div
          key={d.id}
          className="sd-particle"
          style={{
            left: d.left,
            top: d.top,
            animationDelay: d.delay,
          }}
        />
      ))}
    </div>
  );
}
