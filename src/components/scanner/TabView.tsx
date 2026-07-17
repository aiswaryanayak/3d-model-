'use client'

import { motion } from 'framer-motion'

interface TabViewProps {
  activeTab: 'scan' | 'model'
  onTabChange: (tab: 'scan' | 'model') => void
  scanProgress: number
  totalWalls: number
}

export default function TabView({ activeTab, onTabChange, scanProgress, totalWalls }: TabViewProps) {
  return (
    <div className="relative flex items-center justify-center gap-1 p-1 rounded-2xl glass">
      {/* Active Tab Background */}
      <motion.div
        className="absolute top-1 bottom-1 rounded-xl bg-gradient-accent"
        initial={false}
        animate={{
          left: activeTab === 'scan' ? '4px' : '50%',
          right: activeTab === 'scan' ? '50%' : '4px',
        }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      />

      {/* Scan Tab */}
      <button
        onClick={() => onTabChange('scan')}
        className={`relative z-10 flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-medium transition-colors ${
          activeTab === 'scan' ? 'text-white' : 'text-text-secondary hover:text-text-primary'
        }`}
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
        Scan
      </button>

      {/* Model Tab */}
      <button
        onClick={() => onTabChange('model')}
        className={`relative z-10 flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-medium transition-colors ${
          activeTab === 'model' ? 'text-white' : 'text-text-secondary hover:text-text-primary'
        }`}
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
        </svg>
        3D Model
        {scanProgress > 0 && (
          <span className="ml-1 px-1.5 py-0.5 rounded-full bg-white/20 text-xs">
            {scanProgress}/{totalWalls}
          </span>
        )}
      </button>
    </div>
  )
}
