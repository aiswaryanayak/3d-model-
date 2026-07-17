'use client'

import { useRef, useEffect, useState, useCallback } from 'react'
import { DetectionResult } from '@/types/room'
import { detectElementsML, loadModel, isModelLoaded } from '@/lib/detection/mlDetector'

interface CameraPanelProps {
  onCapture?: (imageData: ImageData, detections: DetectionResult[]) => void
  isActive: boolean
  currentWallNumber?: number
  totalWalls?: number
}

type CameraState = 'idle' | 'requesting' | 'streaming' | 'error' | 'processing'

export default function CameraPanel({ onCapture, isActive, currentWallNumber = 1, totalWalls = 4 }: CameraPanelProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [cameraState, setCameraState] = useState<CameraState>('idle')
  const [error, setError] = useState<string | null>(null)
  const [liveDetections, setLiveDetections] = useState<DetectionResult[]>([])
  const [needsUserGesture, setNeedsUserGesture] = useState(false)
  const [cameraLabel, setCameraLabel] = useState<string>('')
  const [modelStatus, setModelStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const detectionIntervalRef = useRef<NodeJS.Timeout | null>(null)

  // Check if we're in a secure context (HTTPS or localhost)
  const isSecureContext = typeof window !== 'undefined' && (
    window.isSecureContext || 
    window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1'
  )

  // Load ML model on mount
  useEffect(() => {
    if (!isActive) return
    
    setModelStatus('loading')
    loadModel()
      .then(() => {
        setModelStatus('ready')
        console.log('ML detection model ready')
      })
      .catch((err) => {
        console.error('Failed to load ML model:', err)
        setModelStatus('error')
        // Continue without ML - will fall back to heuristics
      })
  }, [isActive])

  // Stop any existing stream
  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
  }, [])

  // Camera initialization with fallback chain
  const startCamera = useCallback(async () => {
    if (!isSecureContext) {
      setError('Camera requires HTTPS. Please access this site via HTTPS.')
      setCameraState('error')
      return
    }

    // Check if getUserMedia is available
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera API not available in this browser.')
      setCameraState('error')
      return
    }

    setCameraState('requesting')
    setError(null)

    // Define camera constraints with fallback chain
    const constraintOptions = [
      // 1. Back camera (environment) with ideal resolution
      {
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920, min: 640 },
          height: { ideal: 1080, min: 480 },
        },
        audio: false,
      },
      // 2. Back camera with exact facing mode (some devices need this)
      {
        video: {
          facingMode: { exact: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      },
      // 3. Front camera fallback
      {
        video: {
          facingMode: { ideal: 'user' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      },
      // 4. Any available camera (minimal constraints)
      {
        video: true,
        audio: false,
      },
    ]

    let stream: MediaStream | null = null
    let lastError: Error | null = null

    // Try each constraint option until one works
    for (const constraints of constraintOptions) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints)
        break // Success, exit loop
      } catch (err) {
        lastError = err as Error
        console.warn('Camera constraint failed:', constraints, err)
        continue // Try next option
      }
    }

    if (!stream) {
      // All options failed
      const errorName = lastError?.name || 'Unknown'
      
      if (errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError') {
        setError('Camera permission denied. Please allow camera access and reload.')
      } else if (errorName === 'NotFoundError' || errorName === 'DevicesNotFoundError') {
        setError('No camera found on this device.')
      } else if (errorName === 'NotReadableError' || errorName === 'TrackStartError') {
        setError('Camera is in use by another app. Please close other camera apps.')
      } else if (errorName === 'OverconstrainedError') {
        setError('Camera does not meet requirements. Try a different device.')
      } else if (errorName === 'AbortError') {
        // iOS Safari sometimes requires user gesture
        setNeedsUserGesture(true)
        setError(null)
        setCameraState('idle')
        return
      } else {
        setError(`Camera error: ${lastError?.message || 'Unknown error'}`)
      }
      
      setCameraState('error')
      return
    }

    // Success - attach stream to video element
    if (videoRef.current) {
      videoRef.current.srcObject = stream
      streamRef.current = stream

      // Get camera label for debugging/display
      const videoTrack = stream.getVideoTracks()[0]
      if (videoTrack) {
        setCameraLabel(videoTrack.label || 'Camera')
        console.log('Camera started:', videoTrack.label, videoTrack.getSettings())
      }

      // Wait for video to be ready
      try {
        await videoRef.current.play()
        setCameraState('streaming')
        setNeedsUserGesture(false)
      } catch (playError) {
        console.warn('Video play failed:', playError)
        // iOS Safari may need user gesture to play
        setNeedsUserGesture(true)
        setCameraState('idle')
      }
    }
  }, [isSecureContext])

  // Handle user gesture to start camera (iOS requirement)
  const handleStartCamera = useCallback(() => {
    setNeedsUserGesture(false)
    startCamera()
  }, [startCamera])

  // Initialize camera when panel becomes active
  useEffect(() => {
    if (!isActive) {
      stopStream()
      setCameraState('idle')
      return
    }

    // On iOS, we may need to wait for user gesture
    // Check if this is likely a mobile device
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent)

    if (isIOS) {
      // iOS often requires user gesture - show button first
      setNeedsUserGesture(true)
    } else {
      // Try auto-starting on other platforms
      startCamera()
    }

    return () => {
      stopStream()
      if (detectionIntervalRef.current) {
        clearInterval(detectionIntervalRef.current)
      }
    }
  }, [isActive, startCamera, stopStream])

  // Real-time detection loop (runs every 1000ms)
  useEffect(() => {
    // Run detection when streaming AND (model ready OR model errored - heuristics still work)
    const canRunDetection = cameraState === 'streaming' && isActive && (modelStatus === 'ready' || modelStatus === 'error')
    
    if (!canRunDetection) {
      if (detectionIntervalRef.current) {
        clearInterval(detectionIntervalRef.current)
        detectionIntervalRef.current = null
      }
      return
    }

    let isRunning = false
    
    const runDetection = async () => {
      if (isRunning) return // Skip if previous detection still running
      if (!videoRef.current || !canvasRef.current) return

      const video = videoRef.current
      const canvas = canvasRef.current
      const ctx = canvas.getContext('2d')
      
      if (!ctx || video.videoWidth === 0 || video.readyState < 2) return

      isRunning = true
      console.log('🔍 Running real-time detection...')
      
      try {
        // Use 0.5 scale for good detection accuracy while keeping performance reasonable
        const scale = 0.5
        canvas.width = video.videoWidth * scale
        canvas.height = video.videoHeight * scale
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
        console.log(`   Image size: ${imageData.width}x${imageData.height}`)
        
        // Run ML detection
        const detections = await detectElementsML(imageData, canvas)
        console.log(`   Found ${detections.length} detections`)
        
        // Scale bounding boxes back to full resolution for display
        const scaledDetections = detections.map(d => ({
          ...d,
          boundingBox: {
            x: d.boundingBox.x / scale,
            y: d.boundingBox.y / scale,
            width: d.boundingBox.width / scale,
            height: d.boundingBox.height / scale,
          }
        }))
        
        setLiveDetections(scaledDetections)
      } catch (err) {
        console.error('Detection error:', err)
      } finally {
        isRunning = false
      }
    }

    // Run detection every 1000ms - balance between responsiveness and CPU load
    detectionIntervalRef.current = setInterval(runDetection, 1000)
    // Run first detection after a short delay
    setTimeout(runDetection, 300)
    
    return () => {
      if (detectionIntervalRef.current) {
        clearInterval(detectionIntervalRef.current)
      }
    }
  }, [cameraState, isActive, modelStatus])

  // Capture current frame with ML detection
  const handleCapture = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current || cameraState !== 'streaming') return

    // IMMEDIATELY show processing state for responsive feedback
    setCameraState('processing')
    
    // Stop real-time detection to free up CPU
    if (detectionIntervalRef.current) {
      clearInterval(detectionIntervalRef.current)
      detectionIntervalRef.current = null
    }

    // Use requestAnimationFrame to ensure UI updates before heavy work
    requestAnimationFrame(async () => {
      const video = videoRef.current
      const canvas = canvasRef.current
      if (!video || !canvas) {
        setCameraState('streaming')
        return
      }
      
      const ctx = canvas.getContext('2d')
      if (!ctx || video.readyState < 2) {
        setCameraState('streaming')
        return
      }

      try {
        // Visual feedback FIRST
        const flashOverlay = document.createElement('div')
        flashOverlay.className = 'absolute inset-0 bg-white pointer-events-none z-50'
        flashOverlay.style.animation = 'flash 0.3s ease-out forwards'
        video.parentElement?.appendChild(flashOverlay)
        setTimeout(() => flashOverlay.remove(), 300)

        // Small delay to let flash show
        await new Promise(resolve => setTimeout(resolve, 50))

        // Capture at moderate resolution (not full) to speed up processing
        const captureScale = 0.5
        canvas.width = video.videoWidth * captureScale
        canvas.height = video.videoHeight * captureScale
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
        
        // Run ML detection
        console.log('Running ML detection on captured frame...')
        const detections = await detectElementsML(imageData, canvas)
        console.log('Capture detections:', detections)
        
        // Scale bounding boxes to match capture resolution
        const scaledDetections = detections.map(d => ({
          ...d,
          boundingBox: {
            x: d.boundingBox.x / captureScale,
            y: d.boundingBox.y / captureScale,
            width: d.boundingBox.width / captureScale,
            height: d.boundingBox.height / captureScale,
          }
        }))
        
        onCapture?.(imageData, scaledDetections)
        
      } catch (err) {
        console.error('Capture detection error:', err)
        // Still capture even if detection fails
        try {
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
          onCapture?.(imageData, [])
        } catch (e) {
          console.error('Failed to get image data:', e)
        }
      } finally {
        setCameraState('streaming')
      }
    })
  }, [onCapture, cameraState])

  // Get color class for element type
  const getElementColor = (type: string): string => {
    const colors: Record<string, string> = {
      door: 'bg-accent-violet',
      window: 'bg-accent-indigo',
      table: 'bg-amber-500',
      tv: 'bg-blue-500',
      wardrobe: 'bg-rose-500',
      photoFrame: 'bg-pink-500',
      switch: 'bg-cyan-500',
      outlet: 'bg-orange-500',
      hanging: 'bg-teal-500',
    }
    return colors[type] || 'bg-gray-500'
  }

  if (!isActive) return null

  return (
    <div className="relative w-full h-full bg-bg-deep overflow-hidden">
      {/* Flash animation styles */}
      <style jsx global>{`
        @keyframes flash {
          0% { opacity: 0.8; }
          100% { opacity: 0; }
        }
      `}</style>
      
      {/* Video Feed */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        webkit-playsinline="true"
        className="absolute inset-0 w-full h-full object-cover"
      />

      {/* Canvas for capture (hidden) */}
      <canvas ref={canvasRef} className="hidden" />

      {/* User Gesture Required (iOS) */}
      {needsUserGesture && !error && (
        <div className="absolute inset-0 flex items-center justify-center bg-bg-deep/95 z-20">
          <div className="text-center p-6 max-w-sm">
            <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-accent-indigo/20 flex items-center justify-center">
              <svg className="w-10 h-10 text-accent-indigo" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </div>
            <h3 className="text-text-primary text-lg font-semibold mb-2">
              Camera Access Required
            </h3>
            <p className="text-text-secondary text-sm mb-6">
              Tap the button below to enable your camera and start scanning walls.
            </p>
            <button
              onClick={handleStartCamera}
              className="w-full px-6 py-3 rounded-xl text-white font-semibold bg-gradient-accent hover:opacity-90 transition-opacity active:scale-[0.98]"
            >
              Enable Camera
            </button>
          </div>
        </div>
      )}

      {/* Loading State */}
      {cameraState === 'requesting' && (
        <div className="absolute inset-0 flex items-center justify-center bg-bg-deep/90 z-20">
          <div className="text-center">
            <div className="w-12 h-12 mx-auto mb-4 border-4 border-accent-indigo/30 border-t-accent-indigo rounded-full animate-spin" />
            <p className="text-text-secondary text-sm">Starting camera...</p>
          </div>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-bg-deep/90 z-20">
          <div className="text-center p-6 max-w-sm">
            <svg className="w-16 h-16 mx-auto text-red-500 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <p className="text-text-primary mb-4">{error}</p>
            <div className="flex flex-col gap-2">
              <button 
                onClick={handleStartCamera}
                className="px-4 py-2 rounded-lg bg-accent-indigo text-white text-sm font-medium"
              >
                Try Again
              </button>
              <button 
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-lg bg-white/10 text-text-secondary text-sm"
              >
                Reload Page
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detection Overlays */}
      {cameraState === 'streaming' && liveDetections.map((detection, index) => {
        const video = videoRef.current
        if (!video) return null
        
        // Convert bounding box to percentage positions
        const xPercent = ((detection.boundingBox.x + detection.boundingBox.width / 2) / video.videoWidth) * 100
        const yPercent = ((detection.boundingBox.y + detection.boundingBox.height / 2) / video.videoHeight) * 100
        const widthPercent = (detection.boundingBox.width / video.videoWidth) * 100
        const heightPercent = (detection.boundingBox.height / video.videoHeight) * 100
        
        return (
          <div key={index} className="absolute" style={{
            left: `${xPercent}%`,
            top: `${yPercent}%`,
            transform: 'translate(-50%, -50%)',
          }}>
            {/* Bounding box */}
            <div 
              className={`border-2 rounded ${getElementColor(detection.type).replace('bg-', 'border-')}`}
              style={{
                width: `${widthPercent}vw`,
                height: `${heightPercent}vh`,
                minWidth: '40px',
                minHeight: '40px',
              }}
            />
            {/* Label */}
            <div 
              className={`absolute -top-6 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded text-white text-xs font-medium whitespace-nowrap ${getElementColor(detection.type)}`}
            >
              {detection.type} ({Math.round(detection.confidence * 100)}%)
            </div>
          </div>
        )
      })}

      {/* Status Bar */}
      {(cameraState === 'streaming' || cameraState === 'processing') && (
        <div className="absolute top-4 left-4 right-4 flex justify-between items-center z-10">
          <div className={`px-3 py-1.5 rounded-full text-white text-xs font-medium flex items-center gap-1.5 backdrop-blur-sm ${
            modelStatus === 'loading' ? 'bg-yellow-600/90' : 
            modelStatus === 'error' ? 'bg-orange-600/90' : 
            'bg-success/90'
          }`}>
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            {modelStatus === 'loading' ? 'Loading AI model...' : 
             modelStatus === 'error' ? (liveDetections.length > 0 ? `${liveDetections.length} (heuristics)` : 'Using heuristics') :
             liveDetections.length > 0 ? `${liveDetections.length} elements detected` : 'Scanning...'}
          </div>
          <div className="px-3 py-1.5 rounded-full bg-accent-indigo/90 text-white text-xs font-medium backdrop-blur-sm">
            Wall {currentWallNumber} of {totalWalls}
          </div>
        </div>
      )}

      {/* Processing Overlay */}
      {cameraState === 'processing' && (
        <div className="absolute inset-0 bg-bg-deep/70 flex items-center justify-center z-20">
          <div className="text-center">
            <div className="w-12 h-12 mx-auto mb-3 border-4 border-accent-indigo/30 border-t-accent-indigo rounded-full animate-spin" />
            <p className="text-white text-sm font-medium">Analyzing wall...</p>
            <p className="text-text-secondary text-xs mt-1">Detecting doors, windows, switches...</p>
          </div>
        </div>
      )}

      {/* Capture Button - Always visible when streaming, responds immediately */}
      {cameraState === 'streaming' && (
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10">
          <button
            onClick={handleCapture}
            className="group relative w-20 h-20 rounded-full border-4 border-white/80 flex items-center justify-center transition-transform active:scale-90 hover:scale-105 touch-manipulation"
            style={{ WebkitTapHighlightColor: 'transparent' }}
          >
            <div className="w-16 h-16 rounded-full bg-white/90 group-hover:bg-white group-active:bg-accent-indigo transition-colors" />
            <div className="absolute inset-0 rounded-full border-4 border-transparent group-hover:border-accent-indigo/50 transition-colors" />
          </button>
          {modelStatus === 'loading' && (
            <p className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-xs text-yellow-400 whitespace-nowrap">
              AI loading (capture still works)
            </p>
          )}
        </div>
      )}
    </div>
  )
}
