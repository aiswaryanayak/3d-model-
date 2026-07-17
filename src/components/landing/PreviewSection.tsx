'use client'

import { motion } from 'framer-motion'

export default function PreviewSection() {
  return (
    <section className="py-24 px-4 sm:px-6 lg:px-8 overflow-hidden">
      <div className="max-w-6xl mx-auto">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <h2 className="text-3xl sm:text-4xl font-bold text-text-primary mb-4">
            From Scan to Model
          </h2>
          <p className="text-text-secondary max-w-2xl mx-auto">
            Watch your room transform in real-time as you scan
          </p>
        </motion.div>

        {/* Preview Container */}
        <div className="relative flex flex-col lg:flex-row items-center justify-center gap-8 lg:gap-16">
          {/* Phone Mockup - Scan View */}
          <motion.div
            initial={{ opacity: 0, x: -40 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            className="relative"
          >
            <div className="relative w-[280px] h-[560px] rounded-[3rem] bg-bg-mid border-4 border-surface p-3 shadow-2xl">
              {/* Phone Screen */}
              <div className="relative w-full h-full rounded-[2.5rem] bg-bg-deep overflow-hidden">
                {/* Camera View Mockup */}
                <div className="absolute inset-0 bg-gradient-to-br from-amber-900/30 via-orange-800/20 to-yellow-900/30">
                  {/* Scan UI Elements */}
                  <div className="absolute top-4 left-4 right-4 flex justify-between items-center">
                    <div className="px-3 py-1.5 rounded-full bg-success/90 text-white text-xs font-medium flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                      Wall detected
                    </div>
                    <div className="px-3 py-1.5 rounded-full glass text-white text-xs">
                      2/4 walls
                    </div>
                  </div>

                  {/* Detection Overlays */}
                  <motion.div 
                    className="absolute top-20 left-8 px-2 py-1 rounded bg-accent-indigo/80 text-white text-xs"
                    animate={{ opacity: [0.7, 1, 0.7] }}
                    transition={{ duration: 2, repeat: Infinity }}
                  >
                    Window
                  </motion.div>
                  
                  <motion.div 
                    className="absolute top-32 right-12 px-2 py-1 rounded bg-accent-violet/80 text-white text-xs"
                    animate={{ opacity: [1, 0.7, 1] }}
                    transition={{ duration: 2, repeat: Infinity }}
                  >
                    Door
                  </motion.div>
                  
                  <motion.div 
                    className="absolute bottom-32 left-12 px-2 py-1 rounded bg-orange-500/80 text-white text-xs"
                    animate={{ opacity: [0.8, 1, 0.8] }}
                    transition={{ duration: 2.5, repeat: Infinity }}
                  >
                    Outlet
                  </motion.div>
                  
                  <motion.div 
                    className="absolute bottom-40 right-8 px-2 py-1 rounded bg-cyan-500/80 text-white text-xs"
                    animate={{ opacity: [1, 0.8, 1] }}
                    transition={{ duration: 2.5, repeat: Infinity }}
                  >
                    Switch
                  </motion.div>

                  {/* Capture Button */}
                  <div className="absolute bottom-6 left-1/2 -translate-x-1/2">
                    <div className="w-16 h-16 rounded-full border-4 border-white/80 flex items-center justify-center">
                      <div className="w-12 h-12 rounded-full bg-white/90" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Phone Notch */}
              <div className="absolute top-5 left-1/2 -translate-x-1/2 w-24 h-6 bg-bg-mid rounded-full" />
            </div>
          </motion.div>

          {/* Arrow / Connection */}
          <motion.div
            initial={{ opacity: 0, scale: 0.5 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="hidden lg:flex items-center"
          >
            <div className="flex items-center gap-2 text-text-tertiary">
              <motion.div
                animate={{ x: [0, 10, 0] }}
                transition={{ duration: 1.5, repeat: Infinity }}
              >
                <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                </svg>
              </motion.div>
            </div>
          </motion.div>

          {/* Mobile Arrow */}
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="lg:hidden"
          >
            <motion.div
              animate={{ y: [0, 5, 0] }}
              transition={{ duration: 1.5, repeat: Infinity }}
            >
              <svg className="w-8 h-8 text-text-tertiary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
              </svg>
            </motion.div>
          </motion.div>

          {/* 3D Model Preview */}
          <motion.div
            initial={{ opacity: 0, x: 40 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative"
          >
            <div className="relative w-[320px] h-[280px] sm:w-[400px] sm:h-[320px] rounded-3xl glass p-6 overflow-hidden">
              {/* 3D Room Visualization */}
              <div className="relative w-full h-full">
                {/* Isometric Room */}
                <svg viewBox="0 0 200 160" className="w-full h-full">
                  {/* Floor */}
                  <path 
                    d="M100 140 L180 100 L100 60 L20 100 Z" 
                    fill="#3f3f46"
                    stroke="#52525b"
                    strokeWidth="0.5"
                  />
                  
                  {/* Back Left Wall */}
                  <path 
                    d="M20 100 L20 40 L100 0 L100 60 Z" 
                    fill="#22c55e"
                    stroke="#16a34a"
                    strokeWidth="0.5"
                  />
                  
                  {/* Back Right Wall */}
                  <path 
                    d="M100 60 L100 0 L180 40 L180 100 Z" 
                    fill="#f472b6"
                    stroke="#ec4899"
                    strokeWidth="0.5"
                  />
                  
                  {/* Window on green wall */}
                  <rect 
                    x="40" y="30" 
                    width="30" height="25" 
                    fill="#0ea5e9"
                    fillOpacity="0.3"
                    stroke="#38bdf8"
                    strokeWidth="1"
                    transform="skewY(-26.57)"
                  />
                  
                  {/* Door on pink wall */}
                  <rect 
                    x="130" y="50" 
                    width="20" height="40" 
                    fill="#92400e"
                    stroke="#a16207"
                    strokeWidth="0.5"
                    transform="skewY(26.57)"
                  />
                </svg>

                {/* Labels */}
                <div className="absolute bottom-2 left-2 text-xs text-text-tertiary">
                  Interactive 3D Preview
                </div>
              </div>

              {/* Rotation indicator */}
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
                className="absolute top-4 right-4 w-8 h-8 rounded-full border border-border-subtle flex items-center justify-center"
              >
                <svg className="w-4 h-4 text-text-tertiary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              </motion.div>
            </div>
          </motion.div>
        </div>

        {/* Caption */}
        <motion.p
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="text-center text-text-tertiary mt-8"
        >
          Colors are automatically sampled from your camera feed
        </motion.p>
      </div>
    </section>
  )
}
