/** Decorative contour lines evoking ploughed fields; purely presentational. */
export function FieldLines() {
  const rows = Array.from({ length: 18 }, (_, i) => i);
  return (
    <svg aria-hidden="true" viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice"
         className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.16]">
      {rows.map((i) => (
        <path
          key={i}
          d={`M-20 ${120 + i * 38} C 140 ${80 + i * 38 + (i % 3) * 18}, 300 ${170 + i * 36}, 620 ${100 + i * 40}`}
          fill="none"
          stroke="#a8bba2"
          strokeWidth={i % 4 === 0 ? 1.4 : 0.8}
        />
      ))}
      <circle cx="455" cy="190" r="70" fill="none" stroke="#d99a38" strokeWidth="1" opacity="0.7" />
    </svg>
  );
}
