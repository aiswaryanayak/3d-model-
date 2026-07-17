'use client'

import { motion } from 'framer-motion'
import Link from 'next/link'

export default function FinalCTA() {
  return (
    <section className="py-24 px-4 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-4xl mx-auto text-center"
      >
        {/* Glass Container */}
        <div className="relative p-8 sm:p-12 lg:p-16 rounded-[2rem] glass-strong overflow-hidden">
          {/* Background Accent */}
          <div className="absolute inset-0 bg-gradient-to-br from-accent-indigo/5 to-accent-violet/5" />
          
          {/* Content */}
          <div className="relative">
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary mb-4">
              Ready to scan your room?
            </h2>
            
            <p className="text-text-secondary text-lg mb-8 max-w-xl mx-auto">
              Create accurate 3D models in minutes. No special equipment required — just your smartphone.
            </p>

            {/* CTA Button */}
            <Link href="/scanner">
              <button className="group relative px-10 py-5 rounded-2xl font-semibold text-lg text-white bg-gradient-accent overflow-hidden transition-all duration-300 hover:scale-[1.02] active:scale-[0.98]">
                {/* Glow effect */}
                <div className="absolute inset-0 rounded-2xl animate-glow-pulse opacity-60" />
                
                {/* Button content */}
                <span className="relative flex items-center gap-3">
                  <svg 
                    className="w-6 h-6" 
                    fill="none" 
                    viewBox="0 0 24 24" 
                    stroke="currentColor"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  Launch Room Scanner
                  <svg 
                    className="w-5 h-5 transition-transform group-hover:translate-x-1" 
                    fill="none" 
                    viewBox="0 0 24 24" 
                    stroke="currentColor"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                  </svg>
                </span>
              </button>
            </Link>

            {/* Subtext */}
            <p className="text-text-tertiary text-sm mt-6">
              Works on any modern mobile browser • No app download required
            </p>
          </div>

          {/* Decorative Elements */}
          <div className="absolute top-0 left-0 w-32 h-32 bg-accent-indigo/10 rounded-full blur-3xl" />
          <div className="absolute bottom-0 right-0 w-40 h-40 bg-accent-violet/10 rounded-full blur-3xl" />
        </div>
      </motion.div>

      {/* Footer */}
      <motion.footer
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6, delay: 0.3 }}
        className="mt-16 text-center text-text-tertiary text-sm"
      >
        <p>Built with Next.js, Three.js, and AI</p>
      </motion.footer>
    </section>
  )
}
