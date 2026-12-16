interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width={compact ? 26 : 30}
        height={compact ? 26 : 30}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="3"
          y="5"
          width="17"
          height="14"
          rx="5"
          fill="#20B889"
        />
        <path d="M7 18.5L5.5 23.5L11 19.5" fill="#20B889" />
        <rect
          x="12"
          y="12"
          width="17"
          height="14"
          rx="5"
          fill="#FF5575"
          fillOpacity="0.95"
        />
        <path d="M25 25.5L26.5 29.5L21 26" fill="#FF5575" />
      </svg>
      <span className="font-bold tracking-tight text-lg text-[#0A1B15] dark:text-[#F2F7F4]">
        Two Strangers <span className="text-[#20B889]">BD</span>
      </span>
    </span>
  );
}
