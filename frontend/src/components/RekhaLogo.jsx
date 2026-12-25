export default function RekhaLogo({ size = 36 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="REKHA Logo"
    >
      <path
        d="M20 3L6 9V19C6 28.2 12 34.8 20 37C28 34.8 34 28.2 34 19V9L20 3Z"
        fill="#0F172A"
        stroke="#1D4ED8"
        strokeWidth="2.5"
      />
      <text
        x="20"
        y="24"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="16"
        fontWeight="700"
        fontFamily="Inter, sans-serif"
      >
        ₹
      </text>
      <line x1="8" y1="27" x2="32" y2="15" stroke="#B91C1C" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
