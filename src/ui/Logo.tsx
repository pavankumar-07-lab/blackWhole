import { motion } from 'framer-motion';

export function BlackwholeLogo({
  size = 32,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="256" cy="256" r="168" stroke="currentColor" strokeOpacity="0.18" strokeWidth="4" />
      <path
        d="M 104 282 C 110 164, 214 96, 326 122 C 378 134, 412 174, 420 222"
        stroke="currentColor"
        strokeWidth="16"
        strokeLinecap="round"
      />
      <path
        d="M 384 342 C 344 398, 266 420, 198 394"
        stroke="currentColor"
        strokeOpacity="0.6"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <circle cx="256" cy="256" r="112" stroke="currentColor" strokeWidth="20" />
      <circle cx="336" cy="176" r="9" fill="currentColor" />
    </svg>
  );
}

export function IntroPortal({ onDone }: { onDone: () => void }) {
  return (
    <motion.div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-void text-pure"
      initial={{ opacity: 1 }}
      animate={{ opacity: 0, scale: 1.12 }}
      transition={{ delay: 1.05, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      onAnimationComplete={onDone}
      aria-hidden="true"
    >
      <motion.div
        initial={{ scale: 0.72, rotate: -25, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="relative"
      >
        <BlackwholeLogo size={96} />
        <motion.div
          className="absolute inset-0 rounded-full border border-white/30"
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1.65, opacity: [0, 0.5, 0] }}
          transition={{ delay: 0.45, duration: 0.6 }}
        />
      </motion.div>
      <motion.span
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3, duration: 0.4 }}
        className="mt-4 text-sm font-semibold tracking-[0.28em] uppercase text-silver"
      >
        Blackwhole
      </motion.span>
    </motion.div>
  );
}
