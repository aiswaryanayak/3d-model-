'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ValidationStats } from '@/lib/detection/detectionValidator'
import { getLastValidationStats, getHeuristicStats } from '@/lib/detection/mlDetector'

interface DebugOverlayProps {
  isVisible: boolean
  onToggle: () => void
  wallNumber: number
  totalDetections: number
}

export default function DebugOverlay({ 
  isVisible, 
  onToggle, 
  wallNumber,
  totalDetections 
}: DebugOverlayProps) {
  const [stats, setStats] = useState<ValidationStats | null>(null)
  const [heuristicStats, setHeuristicStats] = useState({ switches: 0, outlets: 0, hangings: 0 })
  const [expanded, setExpanded] = useState(false)
  
  // Update stats when they change
  useEffect(() => {
    const interval = setInterval(() => {
      const newStats = getLastValidationStats()
      if (newStats) {
        setStats(newStats)
      }
      setHeuristicStats(getHeuristicStats())
    }, 500)
    return () => clearInterval(interval)
  }, [])

  if (!isVisible) {
    return (
      <button
        onClick={onToggle}
        className="fixed bottom-24 right-4 z-50 w-10 h-10 rounded-full bg-indigo-600/80 backdrop-blur-sm flex items-center justify-center shadow-lg"
        title="Show debug panel"
      >
        <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
        </svg>
      </button>
    )
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 20 }}
        className="fixed bottom-24 right-4 z-50 w-72 bg-gray-900/95 backdrop-blur-sm rounded-lg shadow-xl border border-gray-700 overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2 bg-gray-800/50 border-b border-gray-700">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            <span className="text-sm font-medium text-white">Detection Debug</span>
          </div>
          <button onClick={onToggle} className="text-gray-400 hover:text-white">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Current state */}
        <div className="px-3 py-2 border-b border-gray-700/50">
          <div className="flex justify-between text-xs">
            <span className="text-gray-400">Current Wall</span>
            <span className="text-white font-mono">{wallNumber}/4</span>
          </div>
          <div className="flex justify-between text-xs mt-1">
            <span className="text-gray-400">Total Detections</span>
            <span className="text-white font-mono">{totalDetections}</span>
          </div>
        </div>

        {/* Validation Stats */}
        {stats && (
          <div className="px-3 py-2">
            <div className="text-xs font-medium text-gray-300 mb-2">YOLO (doors/windows)</div>
            
            {/* Summary bar - use new stats structure */}
            <div className="flex gap-1 mb-2">
              <div 
                className="h-2 rounded-l bg-green-500" 
                style={{ flex: stats.autoAccepted || 0 }}
                title={`Auto-accepted: ${stats.autoAccepted || 0}`}
              />
              <div 
                className="h-2 bg-yellow-500" 
                style={{ flex: stats.needsReview || 0 }}
                title={`Needs Review: ${stats.needsReview || 0}`}
              />
              <div 
                className="h-2 rounded-r bg-red-500" 
                style={{ flex: stats.hardRejected || 0 }}
                title={`Hard Rejected: ${stats.hardRejected || 0}`}
              />
            </div>
            
            {/* Numbers - show included vs rejected */}
            <div className="grid grid-cols-3 gap-2 text-center mb-2">
              <div>
                <div className="text-lg font-bold text-green-400">{stats.included || 0}</div>
                <div className="text-[10px] text-gray-500 uppercase">In 3D</div>
              </div>
              <div>
                <div className="text-lg font-bold text-yellow-400">{stats.needsReview || 0}</div>
                <div className="text-[10px] text-gray-500 uppercase">Review</div>
              </div>
              <div>
                <div className="text-lg font-bold text-red-400">{stats.hardRejected || 0}</div>
                <div className="text-[10px] text-gray-500 uppercase">Rejected</div>
              </div>
            </div>
            
            {/* BUG WARNING */}
            {stats.total > 0 && stats.included === 0 && (
              <div className="bg-red-900/50 border border-red-500 rounded px-2 py-1 mb-2">
                <div className="text-[10px] text-red-400 font-bold">
                  🚨 BUG: {stats.total} detected but 0 in 3D!
                </div>
              </div>
            )}

            {/* By type breakdown */}
            <button 
              onClick={() => setExpanded(!expanded)}
              className="w-full flex items-center justify-between text-xs text-gray-400 hover:text-white py-1"
            >
              <span>By Type</span>
              <svg 
                className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''}`} 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            
            {expanded && (
              <div className="mt-1 space-y-1">
                {(['door', 'window', 'table', 'tv', 'wardrobe', 'photoFrame'] as const).map(type => {
                  const typeStats = stats.byType[type]
                  if (!typeStats) return null
                  const total = typeStats.included + typeStats.rejected
                  if (total === 0) return null
                  return (
                    <div key={type} className="flex items-center justify-between text-xs">
                      <span className="text-gray-400 capitalize">{type}</span>
                      <span className="font-mono">
                        <span className="text-green-400">{typeStats.included}</span>
                        <span className="text-gray-600">/</span>
                        <span className="text-yellow-400">{typeStats.review}</span>
                        <span className="text-gray-600">/</span>
                        <span className="text-red-400">{typeStats.rejected}</span>
                      </span>
                    </div>
                  )
                })}
              </div>
            )}

            {/* Warning reasons (not hard rejections) */}
            {stats.warningLog && stats.warningLog.length > 0 && (
              <div className="mt-2 pt-2 border-t border-gray-700/50">
                <div className="text-[10px] font-medium text-yellow-400 uppercase mb-1">
                  Review Warnings ({stats.warningLog.length})
                </div>
                <div className="max-h-24 overflow-y-auto space-y-1">
                  {stats.warningLog.slice(0, 5).map((log, i) => (
                    <div key={i} className="text-[10px] text-gray-400 bg-gray-800/50 rounded px-1.5 py-1">
                      <span className="text-yellow-400 font-medium capitalize">{log.type}</span>
                      {': '}
                      {log.reasons.join(', ')}
                    </div>
                  ))}
                  {stats.warningLog.length > 5 && (
                    <div className="text-[10px] text-gray-500 italic">
                      +{stats.warningLog.length - 5} more...
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Heuristic Stats (sockets/switches/hangings) */}
        <div className="px-3 py-2 border-t border-gray-700/50">
          <div className="text-xs font-medium text-gray-300 mb-2">🔌 Heuristics (small elements)</div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-gray-800/50 rounded p-2">
              <div className="text-lg font-bold text-orange-400">{heuristicStats.switches}</div>
              <div className="text-[10px] text-gray-500 uppercase">Switches</div>
            </div>
            <div className="bg-gray-800/50 rounded p-2">
              <div className="text-lg font-bold text-orange-400">{heuristicStats.outlets}</div>
              <div className="text-[10px] text-gray-500 uppercase">Outlets</div>
            </div>
            <div className="bg-gray-800/50 rounded p-2">
              <div className="text-lg font-bold text-orange-400">{heuristicStats.hangings}</div>
              <div className="text-[10px] text-gray-500 uppercase">Hangings</div>
            </div>
          </div>
          <div className="text-[10px] text-gray-500 mt-1 text-center">
            All heuristic detections need review
          </div>
        </div>

        {/* No stats yet */}
        {!stats && !heuristicStats.switches && !heuristicStats.outlets && !heuristicStats.hangings && (
          <div className="px-3 py-4 text-center">
            <div className="text-xs text-gray-500">
              Capture a wall to see detection stats
            </div>
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  )
}
