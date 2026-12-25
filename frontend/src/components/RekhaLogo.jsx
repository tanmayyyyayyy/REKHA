export default function RekhaLogo({ light = false }) {
  const textColor = light ? "#F7F3E9" : "#151A2D";
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="w-8 h-8 rounded-md overflow-hidden bg-[#F7F3E9] shrink-0">
        <img
          src="/rekha-logo.jpg"
          alt="REKHA logo"
          className="w-full h-[145%] object-cover object-top"
        />
      </div>
      <span className="text-xl font-bold tracking-tight" style={{ color: textColor }}>
        REKHA
      </span>
    </div>
  );
}
