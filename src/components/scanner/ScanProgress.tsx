'use client'

import { motion } from 'framer-motion'

interface ScanProgressProps {
  current: number
  total: number
}

export default function ScanProgress({ current, total }: ScanProgressProps) {
  const progress = (current / total) * 100

  return (
    <div className="flex flex-col items-center gap-2">
      {/* Progress Dots */}
      <div className="flex items-center gap-2">
        {Array.from({ length: total }).map((_, index) => (
          <motion.div
            key={index}
            initial={{ scale: 0.8 }}
            animate={{ 
              scale: index < current ? 1 : 0.8,
              backgroundColor: index < current ? '#6366f1' : '#3f3f46'
            }}
            transition={{ delay: index * 0.1, duration: 0.3 }}
            className="w-3 h-3 rounded-full"
          />
        ))}
      </div>

      {/* Progress Text */}
      <span className="text-xs text-text-secondary">
        {current} of {total} walls captured
      </span>

      {/* Progress Bar (optional, for larger screens) */}
      <div className="hidden sm:block w-48 h-1 rounded-full bg-surface overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className="h-full rounded-full bg-gradient-accent"
        />
      </div>
    </div>
  )
}
