/** Pastille du logo MediCare : plaquette de comprimés. */
export default function LogoMediCare({ className = '' }) {
  return (
    <svg viewBox="0 0 60 60" className={className} aria-hidden="true">
      <circle cx="30" cy="30" r="30" fill="#ffffff" />
      <rect x="20" y="15" width="17" height="30" rx="4" fill="#115e59" />
      {[21, 29, 37].map((y) => (
        <g key={y} fill="#ffffff">
          <circle cx="25" cy={y} r="1.9" />
          <circle cx="32" cy={y} r="1.9" />
        </g>
      ))}
      <circle cx="38" cy="36" r="5.5" fill="#2dd4bf" />
      <path d="M38 30.5 A5.5 5.5 0 0 0 38 41.5 Z" fill="#115e59" opacity="0.35" />
    </svg>
  );
}
