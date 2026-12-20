export default function BeamBorder({ children, tone = 'danger', className = '' }) {
  const gradient =
    tone === 'safe'
      ? 'conic-gradient(from var(--beam-angle, 0deg), transparent 0%, #193B29 25%, #52B788 50%, #193B29 75%, transparent 100%)'
      : 'conic-gradient(from var(--beam-angle, 0deg), transparent 0%, #991B1B 25%, #EF4444 50%, #991B1B 75%, transparent 100%)';

  return (
    <div className={`relative p-[1.5px] overflow-hidden ${className}`}>
      <div
        aria-hidden="true"
        style={{
          background: gradient,
          animation: 'ownlyBeamSpin 3.2s linear infinite',
        }}
        className="pointer-events-none absolute inset-[-50%] z-0"
      />
      <div className="relative z-10 h-full w-full bg-white">{children}</div>
      <style>{`
        @keyframes ownlyBeamSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
