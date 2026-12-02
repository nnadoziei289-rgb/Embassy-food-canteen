import { useId } from 'react';

interface AdireDividerProps {
  tone?: 'light' | 'dark';
  className?: string;
}

/**
 * Yoruba adire / woven-cloth inspired geometric hairline pattern
 * cycling through Chili Crimson, Ewedu Leaf Green, and Orda Palm Ochre.
 */
export default function AdireDivider({ tone = 'light', className = '' }: AdireDividerProps) {
  const patternId = useId();
  const strokeColor = tone === 'dark' ? 'rgba(250, 245, 236, 0.24)' : 'rgba(29, 25, 23, 0.20)';
  const chiliColor = tone === 'dark' ? '#F07178' : '#A61C24';
  const leafColor = tone === 'dark' ? '#6FD09C' : '#2F5D46';
  const palmColor = tone === 'dark' ? '#F4A24B' : '#D95D16';

  return (
    <div aria-hidden="true" className={`w-full overflow-hidden select-none ${className}`}>
      <svg
        width="100%"
        height="10"
        className="block w-full h-[10px]"
        preserveAspectRatio="none"
      >
        <defs>
          <pattern
            id={patternId}
            width="108"
            height="10"
            patternUnits="userSpaceOnUse"
          >
            {/* Unit 1: Chili Crimson Diamond */}
            <path d="M0 5H10M26 5H46" stroke={strokeColor} strokeWidth="1" />
            <polygon points="18,1 23,5 18,9 13,5" fill="none" stroke={chiliColor} strokeWidth="1.1" />
            <circle cx="18" cy="5" r="1.2" fill={chiliColor} />

            {/* Unit 2: Ewedu Leaf Green Diamond */}
            <path d="M62 5H82" stroke={strokeColor} strokeWidth="1" />
            <polygon points="54,1 59,5 54,9 49,5" fill="none" stroke={leafColor} strokeWidth="1.1" />
            <circle cx="54" cy="5" r="1.2" fill={leafColor} />

            {/* Unit 3: Orda Palm Ochre Diamond */}
            <path d="M98 5H108" stroke={strokeColor} strokeWidth="1" />
            <polygon points="90,1 95,5 90,9 85,5" fill="none" stroke={palmColor} strokeWidth="1.1" />
            <circle cx="90" cy="5" r="1.2" fill={palmColor} />
          </pattern>
        </defs>
        <rect width="100%" height="10" fill={`url(#${patternId})`} />
      </svg>
    </div>
  );
}
