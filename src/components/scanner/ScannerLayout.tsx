'use client'

import { useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import Link from 'next/link'
import CameraPanel from './CameraPanel'
import ModelPanel from './ModelPanel'
import ScanProgress from './ScanProgress'
import EditToolbar from './EditToolbar'
import DebugOverlay from './DebugOverlay'
import { useRoomState } from '@/hooks/useRoomState'
import { DetectionResult } from '@/types/room'
import { sampleDominantColor } from '@/lib/detection/colorSampler'
import { getLastValidationStats } from '@/lib/detection/mlDetector'

// EXACT 4 walls required - no early access to 3D view
const TOTAL_WALLS = 4
const MIN_WALLS_REQUIRED = TOTAL_WALLS // Must scan ALL 4 walls
// Default room dimensions
const WALL_WIDTH = 4 // meters
const WALL_HEIGHT = 2.8 // meters
const WALL_THICKNESS = 0.1 // meters

export default function ScannerLayout() {
  const [activeTab, setActiveTab] = useState<'scan' | 'model'>('scan')
  const [scanComplete, setScanComplete] = useState(false)
  const [showDebug, setShowDebug] = useState(true) // Debug overlay visible by default
  // Store captured wall data (color from scan)
  const [capturedWallData, setCapturedWallData] = useState<Array<{
    color: string
    detections: DetectionResult[]
    imageWidth: number
    imageHeight: number
  }>>([])

  const roomState = useRoomState()
  const capturedWalls = capturedWallData.length
  
  // Calculate total detected elements across all walls (only valid ones)
  const totalDetectedElements = capturedWallData.reduce(
    (sum, wall) => sum + wall.detections.length, 
    0
  )

  // Generate 3D room from scanned data - called when user clicks "View Scanned Output" or auto after 4 walls
  const handleGenerateRoom = useCallback((wallDataOverride?: typeof capturedWallData) => {
    const wallData = wallDataOverride || capturedWallData
    if (wallData.length < MIN_WALLS_REQUIRED) return
    
    // Clear any existing walls
    roomState.reset()
    
    // Generate walls from captured data
    // Position walls to form a room (4 walls around a center point)
    const wallPositions = [
      { x: 0, z: -WALL_WIDTH / 2, rotation: 0 },                    // Front wall (Wall 1)
      { x: WALL_WIDTH / 2, z: 0, rotation: Math.PI / 2 },           // Right wall (Wall 2)
      { x: 0, z: WALL_WIDTH / 2, rotation: Math.PI },               // Back wall (Wall 3)
      { x: -WALL_WIDTH / 2, z: 0, rotation: -Math.PI / 2 },         // Left wall (Wall 4)
    ]
    
    // Create walls using scanned colors
    wallData.forEach((wallDataItem, index) => {
      if (index >= TOTAL_WALLS) return
      
      const pos = wallPositions[index]
      roomState.addWall({
        width: WALL_WIDTH,
        height: WALL_HEIGHT,
        thickness: WALL_THICKNESS,
        position: { x: pos.x, y: WALL_HEIGHT / 2, z: pos.z },
        rotation: pos.rotation,
        color: wallDataItem.color, // Use sampled color from scan!
        captureIndex: index,
        confidence: 1,
      })
    })
    
    // Wait for walls to be added, then add detected elements
    // IMPORTANT: Only validated detections reach this point (filtered by mlDetector)
    setTimeout(() => {
      let totalAdded = 0
      let totalSkipped = 0
      
      wallData.forEach((wallDataItem, wallIndex) => {
        if (wallIndex >= roomState.walls.length) return
        const wall = roomState.walls[wallIndex]
        
        console.log(`\n📦 Processing Wall ${wallIndex + 1} detections:`)
        console.log(`   Raw detections: ${wallDataItem.detections.length}`)
        
        wallDataItem.detections.forEach(detection => {
          // Convert detection bbox center to relative wall coordinates (0-1)
          // bbox is in pixel coordinates from the capture image
          // relativeX: 0 = left edge, 1 = right edge
          // relativeY: 0 = bottom, 1 = top (flip Y since image Y is top-down)
          const bbox = detection.boundingBox
          const imageWidth = wallDataItem.imageWidth
          const imageHeight = wallDataItem.imageHeight
          
          const centerX = bbox.x + bbox.width / 2
          const centerY = bbox.y + bbox.height / 2
          
          // Calculate relative coordinates with clamping
          const relX = Math.max(0.1, Math.min(0.9, centerX / imageWidth))
          const relY = Math.max(0.1, Math.min(0.9, 1 - (centerY / imageHeight))) // Flip Y
          
          // Calculate relative size for debug
          const relWidth = bbox.width / imageWidth
          const relHeight = bbox.height / imageHeight
          
          // Use needsReview from validator if available, else calculate
          const needsReview = detection.needsReview ?? (detection.confidence < 0.65)
          
          console.log(`   ✅ Adding ${detection.type} at (${(relX * 100).toFixed(0)}%, ${(relY * 100).toFixed(0)}%)`)
          console.log(`      Size: ${(relWidth * 100).toFixed(0)}% x ${(relHeight * 100).toFixed(0)}%`)
          console.log(`      Confidence: ${(detection.confidence * 100).toFixed(0)}%${needsReview ? ' [REVIEW]' : ''}`)
          
          // Add element to room state
          roomState.addElement(
            detection.type,
            wall.id,
            relX,
            relY,
            detection.color,
            'auto',
            detection.confidence,
            needsReview
          )
          totalAdded++
        })
      })
      
      console.log(`\n🏠 3D Model Generation Complete:`)
      console.log(`   Walls: ${roomState.walls.length}`)
      console.log(`   Elements added: ${totalAdded}`)
      
    }, 100)
    
    setScanComplete(true)
    setActiveTab('model')
  }, [capturedWallData, roomState])

  const handleCapture = useCallback((imageData: ImageData, detections: DetectionResult[]) => {
    console.log('\n📸 Wall Captured!')
    console.log(`   Image: ${imageData.width} x ${imageData.height}`)
    console.log(`   Validated detections: ${detections.length}`)
    detections.forEach(d => {
      const reviewFlag = d.needsReview ? ' [REVIEW]' : ''
      console.log(`   • ${d.type}: ${Math.round(d.confidence * 100)}% confidence${reviewFlag}`)
    })
    
    // Sample dominant wall color from the captured image
    const wallColor = sampleDominantColor(imageData)
    console.log('Sampled wall color:', wallColor)
    
    // Store captured wall data with image dimensions for coordinate conversion
    const newWallData = {
      color: wallColor,
      detections,
      imageWidth: imageData.width,
      imageHeight: imageData.height,
    }
    
    setCapturedWallData(prev => {
      const updated = [...prev, newWallData]
      // Auto-generate room when all 4 walls are captured
      if (updated.length === TOTAL_WALLS) {
        setTimeout(() => {
          handleGenerateRoom(updated)
        }, 500) // Small delay for visual feedback
      }
      return updated
    })
  }, [handleGenerateRoom])

  const handleReset = () => {
    setCapturedWallData([])
    setScanComplete(false)
    roomState.reset()
    setActiveTab('scan')
  }

  const handleCloseToolbar = () => {
    roomState.selectWall(null)
    roomState.selectElement(null)
  }

  return (
    <div className="relative h-screen w-screen bg-bg-deep flex flex-col overflow-hidden">
      {/* Header */}
      <header className="relative z-20 flex items-center justify-between px-4 py-3 bg-bg-mid/80 backdrop-blur-lg border-b border-border-subtle">
        {/* Back Button */}
        <Link href="/" className="p-2 -ml-2 rounded-lg hover:bg-white/5 transition-colors">
          <svg className="w-6 h-6 text-text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </Link>

        {/* Status indicator */}
        <div className="flex flex-col items-center">
          {!scanComplete ? (
            <>
              <span className="text-sm font-medium text-text-primary">
                {capturedWalls}/{TOTAL_WALLS} walls scanned
              </span>
              {totalDetectedElements > 0 && (
                <span className="text-xs text-text-secondary">
                  {totalDetectedElements} elements detected
                </span>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center">
              <span className="text-sm font-semibold text-success flex items-center gap-1.5">
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
                Scanned Room Output
              </span>
              <span className="text-xs text-text-secondary mt-0.5">
                {roomState.walls.length} walls • {roomState.elements.length} elements
                {roomState.elements.filter(e => e.needsReview).length > 0 && (
                  <span className="text-amber-400 ml-1">
                    ({roomState.elements.filter(e => e.needsReview).length} need review)
                  </span>
                )}
              </span>
            </div>
          )}
        </div>

        {/* Menu Button */}
        <button className="p-2 -mr-2 rounded-lg hover:bg-white/5 transition-colors">
          <svg className="w-6 h-6 text-text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
          </svg>
        </button>
      </header>

      {/* Main Content Area */}
      <main className="relative flex-1 overflow-hidden">
        <AnimatePresence mode="wait">
          {!scanComplete ? (
            <motion.div
              key="scan"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.2 }}
              className="absolute inset-0"
            >
              <CameraPanel 
                onCapture={handleCapture} 
                isActive={!scanComplete}
                currentWallNumber={capturedWalls + 1}
                totalWalls={TOTAL_WALLS}
              />
            </motion.div>
          ) : (
            <motion.div
              key="model"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              transition={{ duration: 0.2 }}
              className="absolute inset-0"
            >
              <ModelPanel isActive={scanComplete} roomState={roomState} />
              
              {/* Hint for manual element adding - only show if walls exist */}
              {roomState.walls.length > 0 && roomState.elements.length === 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="absolute top-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl bg-yellow-900/80 backdrop-blur-sm border border-yellow-600/50 text-sm text-yellow-200 text-center"
                >
                  💡 Tap a wall to add doors, windows, or outlets manually
                </motion.div>
              )}
              
              {/* Show element count with review info */}
              {roomState.elements.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="absolute top-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl glass text-sm text-text-secondary text-center"
                >
                  {roomState.elements.length} element{roomState.elements.length !== 1 ? 's' : ''} detected
                  {roomState.elements.filter(e => e.needsReview).length > 0 && (
                    <span className="text-yellow-400 ml-2">
                      ({roomState.elements.filter(e => e.needsReview).length} need review)
                    </span>
                  )}
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        
        {/* Auto-redirect to 3D view happens after 4 walls - no manual button needed */}
      </main>

      {/* Bottom Bar */}
      <footer className="relative z-20 px-4 py-4 bg-bg-mid/80 backdrop-blur-lg border-t border-border-subtle">
        <div className="flex items-center justify-between gap-4">
          {/* Progress */}
          <div className="flex-1">
            <ScanProgress current={capturedWalls} total={TOTAL_WALLS} />
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3">
            {/* Reset button (always available after first capture) */}
            {(capturedWalls > 0 || scanComplete) && (
              <button
                onClick={handleReset}
                className="px-4 py-2 rounded-xl text-sm font-medium text-text-secondary hover:text-text-primary hover:bg-white/5 transition-colors"
              >
                Reset
              </button>
            )}
            
            {/* Edit mode hint in result view */}
            {scanComplete && (
              <span className="text-xs text-text-muted">
                Tap walls or elements to edit
              </span>
            )}
          </div>
        </div>
      </footer>

      {/* Edit Toolbar - shows when element/wall selected in model view */}
      {scanComplete && (roomState.selectedWall || roomState.selectedElement) && (
        <EditToolbar roomState={roomState} onClose={handleCloseToolbar} />
      )}

      {/* Debug Overlay - shows validation stats */}
      <DebugOverlay 
        isVisible={showDebug}
        onToggle={() => setShowDebug(!showDebug)}
        wallNumber={capturedWalls + 1}
        totalDetections={totalDetectedElements}
      />
    </div>
  )
}
