/**
 * ML-based element detection
 * 
 * HYBRID DETECTION STRATEGY:
 * 
 * A) YOLO (auto-detect these BEFORE user edits):
 *    - door, window, table, tv, wardrobe, photoFrame
 * 
 * B) Heuristics (auto-place if confident):
 *    - switches, sockets (power outlets), hangings
 * 
 * CRITICAL RULES:
 * 1. YOLO detections → validate → include (needsReview if uncertain)
 * 2. Heuristic detections → ALWAYS include with needsReview: true
 * 3. NEVER silently discard detected elements
 * 4. If confidence < threshold → still place but mark needsReview
 */

import * as tf from '@tensorflow/tfjs'
import * as cocoSsd from '@tensorflow-models/coco-ssd'
import { DetectionResult, ElementType } from '@/types/room'
import { sampleDominantColor } from './colorSampler'
import { loadYoloModel, detectWithYolo, isYoloModelLoaded, didYoloModelFail } from './yoloDetector'
import { validateDetections, ValidationStats, ValidationResult } from './detectionValidator'

// Store last validation stats for debug display
let lastValidationStats: ValidationStats | null = null

// Store heuristic detection counts for debug
let lastHeuristicStats = { switches: 0, outlets: 0, hangings: 0 }

/**
 * Get the last validation stats (for debug UI)
 */
export function getLastValidationStats(): ValidationStats | null {
  return lastValidationStats
}

/**
 * Get heuristic detection stats
 */
export function getHeuristicStats(): { switches: number; outlets: number; hangings: number } {
  return lastHeuristicStats
}

// Singleton model instance for COCO-SSD fallback
let cocoModel: cocoSsd.ObjectDetection | null = null
let cocoModelLoading: Promise<cocoSsd.ObjectDetection> | null = null

// COCO class mappings (fallback for YOLO classes)
const COCO_TO_ELEMENT: Record<string, ElementType> = {
  'door': 'door',
  'tv': 'tv',
  'tvmonitor': 'tv',
  'diningtable': 'table',
  'refrigerator': 'wardrobe',
}

/**
 * Load detection models
 * YOLO for doors/windows/table/tv/wardrobe/photoFrame
 * Heuristics for switches/outlets/hangings
 */
export async function loadModel(): Promise<void> {
  // Try to load YOLO model first
  try {
    await loadYoloModel()
    console.log('Primary detector: YOLO ONNX model loaded')
  } catch (error) {
    console.warn('YOLO model not available, will use fallback:', error)
  }
  
  // Load COCO-SSD as fallback
  if (!cocoModel && !cocoModelLoading) {
    console.log('Loading COCO-SSD fallback model...')
    cocoModelLoading = cocoSsd.load({
      base: 'lite_mobilenet_v2'
    })
    
    cocoModel = await cocoModelLoading
    console.log('COCO-SSD fallback model loaded')
    cocoModelLoading = null
  }
}

/**
 * Check if models are loaded
 */
export function isModelLoaded(): boolean {
  return isYoloModelLoaded() || cocoModel !== null
}

/**
 * Main detection function
 * 
 * Flow:
 * 1. YOLO → door, window, table, tv, wardrobe, photoFrame (validated)
 * 2. Heuristics → switches, outlets, hangings (always needsReview)
 * 3. Merge results
 */
export async function detectElementsML(
  imageData: ImageData,
  canvas?: HTMLCanvasElement
): Promise<DetectionResult[]> {
  const results: DetectionResult[] = []
  
  // Reset heuristic stats
  lastHeuristicStats = { switches: 0, outlets: 0, hangings: 0 }
  
  try {
    // Ensure models are loaded
    await loadModel()
    
    // =====================================================
    // STEP 1: YOLO for door/window/table/tv/wardrobe/photoFrame
    // =====================================================
    if (isYoloModelLoaded()) {
      console.log('\n🎯 YOLO Detection (door/window/table/tv/wardrobe/photoFrame)...')
      const yoloResults = await detectWithYolo(imageData)
      console.log(`   Raw detections: ${yoloResults.length}`)
      
      // Validate YOLO detections (but include most with needsReview)
      const { validDetections, stats } = validateDetections(
        yoloResults,
        imageData.width,
        imageData.height
      )
      
      // Store stats for debug UI
      lastValidationStats = stats
      
      // Add all validated detections
      for (const validated of validDetections) {
        const result: DetectionResult = {
          ...validated.detection,
          needsReview: validated.needsReview,
        }
        results.push(result)
        console.log(`   ✓ ${result.type} added (conf: ${(result.confidence * 100).toFixed(0)}%, review: ${result.needsReview})`)
      }
      
      console.log(`   → ${validDetections.length}/${yoloResults.length} included in 3D`)
    } else if (!didYoloModelFail()) {
      console.log('YOLO model still loading...')
    }
    
    // =====================================================
    // STEP 2: Heuristics for sockets/switches/hangings ALWAYS
    // These are ALWAYS marked needsReview: true
    // =====================================================
    console.log('\n🔌 Heuristic Detection (sockets/switches/hangings)...')
    const heuristicResults = detectSocketsSwitchesAndHangings(imageData)
    
    // Add ALL heuristic detections with needsReview: true
    for (const detection of heuristicResults) {
      // Check for duplicates
      const isDuplicate = results.some(r => 
        r.type === detection.type && 
        boxOverlapPercent(r.boundingBox, detection.boundingBox) > 0.5
      )
      
      if (!isDuplicate) {
        // ALWAYS mark heuristic detections for review
        detection.needsReview = true
        results.push(detection)
        
        if (detection.type === 'switch') lastHeuristicStats.switches++
        if (detection.type === 'outlet') lastHeuristicStats.outlets++
        if (detection.type === 'hanging') lastHeuristicStats.hangings++
        
        console.log(`   ✓ ${detection.type} added (heuristic, needs review)`)
      }
    }
    
    console.log(`   → ${heuristicResults.length} sockets/switches/hangings found`)
    
    // =====================================================
    // STEP 3: COCO-SSD fallback (only if YOLO didn't find doors/windows)
    // =====================================================
    const hasDoors = results.some(r => r.type === 'door')
    const hasWindows = results.some(r => r.type === 'window')
    
    if (cocoModel && (!hasDoors || !hasWindows)) {
      console.log('\n🔄 COCO-SSD Fallback...')
      let tempCanvas = canvas
      let ctx: CanvasRenderingContext2D | null = null
      
      if (!tempCanvas) {
        tempCanvas = document.createElement('canvas')
        tempCanvas.width = imageData.width
        tempCanvas.height = imageData.height
        ctx = tempCanvas.getContext('2d')
        if (ctx) {
          ctx.putImageData(imageData, 0, 0)
        }
      }
      
      const predictions = await cocoModel.detect(tempCanvas)
      
      for (const pred of predictions) {
        const [x, y, width, height] = pred.bbox
        const elementType = COCO_TO_ELEMENT[pred.class]
        
        // Only use for doors/windows not already found
        if (elementType === 'door' && !hasDoors) {
          const bbox = { x, y, width, height }
          const color = sampleDominantColor(imageData, bbox)
          results.push({
            type: 'door',
            boundingBox: bbox,
            confidence: pred.score,
            color,
            needsReview: true, // Mark COCO fallback for review
          })
          console.log(`   ✓ door added (COCO fallback)`)
        }
        if (elementType === 'window' && !hasWindows) {
          const bbox = { x, y, width, height }
          const color = sampleDominantColor(imageData, bbox)
          results.push({
            type: 'window',
            boundingBox: bbox,
            confidence: pred.score,
            color,
            needsReview: true,
          })
          console.log(`   ✓ window added (COCO fallback)`)
        }
      }
    }
    
  } catch (error) {
    console.error('ML detection error:', error)
    // Still try heuristics on error
    const fallbackResults = detectSocketsSwitchesAndHangings(imageData)
    fallbackResults.forEach(r => { r.needsReview = true })
    results.push(...fallbackResults)
  }
  
  // Sort by confidence
  results.sort((a, b) => b.confidence - a.confidence)
  
  // Summary
  console.log(`\n📊 Detection Summary:`)
  console.log(`   Total: ${results.length}`)
  console.log(`   Doors: ${results.filter(r => r.type === 'door').length}`)
  console.log(`   Windows: ${results.filter(r => r.type === 'window').length}`)
  console.log(`   Tables: ${results.filter(r => r.type === 'table').length}`)
  console.log(`   TVs: ${results.filter(r => r.type === 'tv').length}`)
  console.log(`   Wardrobes: ${results.filter(r => r.type === 'wardrobe').length}`)
  console.log(`   Photo Frames: ${results.filter(r => r.type === 'photoFrame').length}`)
  console.log(`   Switches: ${results.filter(r => r.type === 'switch').length}`)
  console.log(`   Outlets: ${results.filter(r => r.type === 'outlet').length}`)
  console.log(`   Hangings: ${results.filter(r => r.type === 'hanging').length}`)
  console.log(`   Needs Review: ${results.filter(r => r.needsReview).length}`)
  
  return results
}

/**
 * Calculate overlap percentage between two boxes
 */
function boxOverlapPercent(a: { x: number; y: number; width: number; height: number }, 
                           b: { x: number; y: number; width: number; height: number }): number {
  const xOverlap = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x))
  const yOverlap = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
  const overlapArea = xOverlap * yOverlap
  const aArea = a.width * a.height
  const bArea = b.width * b.height
  const minArea = Math.min(aArea, bArea)
  return minArea > 0 ? overlapArea / minArea : 0
}

/**
 * HEURISTIC DETECTION: Sockets, Switches, & Hangings
 * 
 * Detection criteria:
 * 1. SIZE: Small rectangular regions
 *    - Sockets/Switches: 0.5% - 3% of image area
 *    - Hangings: 1% - 8% of image area
 * 2. HEIGHT: 
 *    - Switches: 30-60% from top (waist to shoulder height)
 *    - Outlets: 60-90% from top (low on wall)
 *    - Hangings: 10-50% from top (wall art, clocks, etc.)
 * 3. CONTRAST: High contrast edges against wall background
 * 4. SHAPE: 
 *    - Sockets/Switches: Nearly square or slightly rectangular
 *    - Hangings: Various aspect ratios (frames, clocks)
 * 
 * ALL detections get needsReview: true
 */
function detectSocketsSwitchesAndHangings(imageData: ImageData): DetectionResult[] {
  const { data, width, height } = imageData
  const results: DetectionResult[] = []
  
  // Convert to grayscale for edge detection
  const gray = new Float32Array(width * height)
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4
    gray[i] = (data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114) / 255
  }
  
  // Calculate average wall brightness (for contrast detection)
  let totalBrightness = 0
  for (let i = 0; i < gray.length; i++) {
    totalBrightness += gray[i]
  }
  const avgBrightness = totalBrightness / gray.length
  
  // Size constraints (relative to image)
  // Much stricter to avoid false positives
  // Switches/outlets are typically 0.5-1.5% of wall area
  const minSize = Math.floor(Math.min(width, height) * 0.025) // 2.5% minimum
  const maxSize = Math.floor(Math.min(width, height) * 0.08)  // 8% maximum
  const step = Math.floor(minSize / 2)
  
  // Scan for high-contrast small regions
  const candidates: Array<{ x: number; y: number; w: number; h: number; contrast: number }> = []
  
  for (let y = 0; y < height - minSize; y += step) {
    for (let x = 0; x < width - minSize; x += step) {
      // Test a few sizes at this position
      for (let size = minSize; size <= maxSize; size += step) {
        const w = size
        const h = size + Math.floor(size * 0.3) // Slightly taller than wide (typical outlet shape)
        
        if (x + w >= width || y + h >= height) continue
        
        // Calculate region brightness
        let regionBrightness = 0
        let count = 0
        for (let py = y; py < y + h && py < height; py++) {
          for (let px = x; px < x + w && px < width; px++) {
            regionBrightness += gray[py * width + px]
            count++
          }
        }
        regionBrightness /= count
        
        // Calculate edge contrast (difference from surrounding area)
        const edgeContrast = calculateEdgeContrast(gray, width, height, x, y, w, h)
        
        // MUCH higher contrast threshold to reduce false positives
        // Real switches/outlets have very distinct edges against walls
        if (edgeContrast > 0.20) {
          candidates.push({ x, y, w, h, contrast: edgeContrast })
        }
      }
    }
  }
  
  // Sort by contrast (best candidates first)
  candidates.sort((a, b) => b.contrast - a.contrast)
  
  // Filter and classify candidates
  const usedRegions: Array<{ x: number; y: number; w: number; h: number }> = []
  
  for (const cand of candidates) {
    // Skip if overlaps with already selected region
    const overlaps = usedRegions.some(r => {
      const overlapX = Math.max(0, Math.min(r.x + r.w, cand.x + cand.w) - Math.max(r.x, cand.x))
      const overlapY = Math.max(0, Math.min(r.y + r.h, cand.y + cand.h) - Math.max(r.y, cand.y))
      return overlapX > 0 && overlapY > 0
    })
    if (overlaps) continue
    
    // Calculate relative position (Y from top, so invert for floor distance)
    const centerY = (cand.y + cand.h / 2) / height
    const areaRatio = (cand.w * cand.h) / (width * height)
    
    // Classify based on size and position
    let elementType: ElementType | null = null
    let confidence = 0.3 + cand.contrast * 1.5 // Lower base confidence for heuristics
    
    // Image Y increases downward: centerY close to 0 = top of image, close to 1 = bottom
    
    // HANGINGS: Larger objects in upper portion of wall (clocks, frames, art)
    // Area: 2% - 6%, Position: 15% - 45% from top - very strict
    if (areaRatio >= 0.02 && areaRatio <= 0.06 && centerY > 0.15 && centerY < 0.45 && cand.contrast > 0.25) {
      elementType = 'hanging'
      confidence += 0.1
    }
    // SWITCHES: Small objects at middle height (40-60% from top)
    // Area: 0.5% - 1.5% - must be small and distinct
    else if (areaRatio >= 0.005 && areaRatio <= 0.015 && centerY > 0.4 && centerY < 0.6 && cand.contrast > 0.22) {
      elementType = 'switch'
      confidence += 0.1
    }
    // OUTLETS: Small objects near floor (70-88% from top)
    // Area: 0.5% - 1.5%
    else if (areaRatio >= 0.005 && areaRatio <= 0.015 && centerY > 0.7 && centerY < 0.88 && cand.contrast > 0.22) {
      elementType = 'outlet'
      confidence += 0.1
    }
    
    if (elementType && results.length < 3) { // Limit to only 3 heuristic detections per wall
      const bbox = { x: cand.x, y: cand.y, width: cand.w, height: cand.h }
      const color = sampleDominantColor(imageData, bbox)
      
      results.push({
        type: elementType,
        boundingBox: bbox,
        confidence: Math.min(0.7, confidence), // Cap at 0.7 for heuristics
        color,
        needsReview: true, // ALWAYS needs review
      })
      
      usedRegions.push({ x: cand.x, y: cand.y, w: cand.w, h: cand.h })
    }
  }
  
  return results
}

/**
 * Calculate edge contrast for a region
 */
function calculateEdgeContrast(
  gray: Float32Array,
  imgWidth: number,
  imgHeight: number,
  x: number,
  y: number,
  w: number,
  h: number
): number {
  // Sample inside region
  let insideSum = 0
  let insideCount = 0
  for (let py = y + 2; py < y + h - 2 && py < imgHeight; py++) {
    for (let px = x + 2; px < x + w - 2 && px < imgWidth; px++) {
      insideSum += gray[py * imgWidth + px]
      insideCount++
    }
  }
  const insideAvg = insideCount > 0 ? insideSum / insideCount : 0
  
  // Sample outside region (border)
  let outsideSum = 0
  let outsideCount = 0
  const border = 5
  
  // Top edge
  for (let px = x; px < x + w && px < imgWidth; px++) {
    for (let py = Math.max(0, y - border); py < y && py < imgHeight; py++) {
      outsideSum += gray[py * imgWidth + px]
      outsideCount++
    }
  }
  // Bottom edge
  for (let px = x; px < x + w && px < imgWidth; px++) {
    for (let py = y + h; py < Math.min(imgHeight, y + h + border); py++) {
      outsideSum += gray[py * imgWidth + px]
      outsideCount++
    }
  }
  // Left edge
  for (let py = y; py < y + h && py < imgHeight; py++) {
    for (let px = Math.max(0, x - border); px < x && px < imgWidth; px++) {
      outsideSum += gray[py * imgWidth + px]
      outsideCount++
    }
  }
  // Right edge
  for (let py = y; py < y + h && py < imgHeight; py++) {
    for (let px = x + w; px < Math.min(imgWidth, x + w + border); px++) {
      outsideSum += gray[py * imgWidth + px]
      outsideCount++
    }
  }
  
  const outsideAvg = outsideCount > 0 ? outsideSum / outsideCount : 0
  
  return Math.abs(insideAvg - outsideAvg)
}

/**
 * Legacy heuristic-based detection (kept for fallback)
 * Uses color analysis and position rules
 */
function detectWithHeuristics(imageData: ImageData): DetectionResult[] {
  const { data, width, height } = imageData
  const results: DetectionResult[] = []
  
  // Convert to grayscale for analysis
  const gray = new Float32Array(width * height)
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4
    gray[i] = (data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114) / 255
  }
  
  // Detect windows (bright rectangular regions, usually in upper portion of wall)
  const windowCandidates = detectBrightRectangles(gray, width, height, 0.6)
  for (const bbox of windowCandidates) {
    // Windows are usually in upper half, large, and bright
    const relativeY = bbox.y / height
    const aspectRatio = bbox.width / bbox.height
    const areaRatio = (bbox.width * bbox.height) / (width * height)
    
    if (relativeY < 0.6 && // Upper portion
        aspectRatio > 0.5 && aspectRatio < 3 && // Reasonable aspect ratio
        areaRatio > 0.02 && areaRatio < 0.4) { // Not too small, not too big
      
      const color = sampleDominantColor(imageData, bbox)
      results.push({
        type: 'window',
        boundingBox: bbox,
        confidence: 0.6 + (relativeY < 0.4 ? 0.2 : 0),
        color,
      })
    }
  }
  
  // Detect doors (tall rectangles, bottom touching floor area)
  const doorCandidates = detectTallRectangles(gray, width, height)
  for (const bbox of doorCandidates) {
    const relativeBottom = (bbox.y + bbox.height) / height
    const aspectRatio = bbox.height / bbox.width
    const areaRatio = (bbox.width * bbox.height) / (width * height)
    
    if (relativeBottom > 0.85 && // Reaches near bottom
        aspectRatio > 1.5 && aspectRatio < 4 && // Taller than wide
        areaRatio > 0.05 && areaRatio < 0.5) { // Reasonable size
      
      const color = sampleDominantColor(imageData, bbox)
      results.push({
        type: 'door',
        boundingBox: bbox,
        confidence: 0.65,
        color,
      })
    }
  }
  
  // Detect small wall elements (switches, outlets)
  const smallElements = detectSmallRectangles(gray, width, height)
  for (const bbox of smallElements) {
    const relativeY = (bbox.y + bbox.height / 2) / height
    const aspectRatio = bbox.height / bbox.width
    const areaRatio = (bbox.width * bbox.height) / (width * height)
    
    // Must be small
    if (areaRatio > 0.001 && areaRatio < 0.01) {
      let elementType: ElementType
      let confidence: number
      
      if (relativeY > 0.6 && relativeY < 0.85) {
        // Lower portion - likely outlet
        elementType = 'outlet'
        confidence = 0.55
      } else if (relativeY > 0.3 && relativeY < 0.6) {
        // Middle portion - likely switch
        elementType = 'switch'
        confidence = 0.55
      } else {
        continue
      }
      
      const color = sampleDominantColor(imageData, bbox)
      results.push({
        type: elementType,
        boundingBox: bbox,
        confidence,
        color,
      })
    }
  }
  
  // NOTE: Curtain detection removed - curtain is no longer a supported element type
  // Hangings are now detected via heuristics (detectSocketsSwitchesAndHangings)
  
  return results
}

/**
 * Detect bright rectangular regions (potential windows)
 */
function detectBrightRectangles(
  gray: Float32Array, 
  width: number, 
  height: number,
  brightnessThreshold: number
): Array<{ x: number; y: number; width: number; height: number }> {
  const results: Array<{ x: number; y: number; width: number; height: number }> = []
  
  // Scan with sliding window approach
  const minW = Math.floor(width * 0.1)
  const maxW = Math.floor(width * 0.6)
  const minH = Math.floor(height * 0.1)
  const maxH = Math.floor(height * 0.5)
  const step = Math.floor(Math.min(width, height) * 0.05)
  
  for (let y = 0; y < height - minH; y += step) {
    for (let x = 0; x < width - minW; x += step) {
      // Check multiple window sizes at this position
      for (let w = minW; w <= Math.min(maxW, width - x); w += step) {
        for (let h = minH; h <= Math.min(maxH, height - y); h += step) {
          const avgBrightness = getRegionBrightness(gray, width, x, y, w, h)
          
          if (avgBrightness > brightnessThreshold) {
            // Check if edges are distinct
            const edgeContrast = getEdgeContrast(gray, width, height, x, y, w, h)
            
            if (edgeContrast > 0.1) {
              results.push({ x, y, width: w, height: h })
            }
          }
        }
      }
    }
  }
  
  // Merge overlapping and keep best
  return mergeAndFilterBoxes(results, 0.5)
}

/**
 * Detect tall rectangular regions (potential doors)
 */
function detectTallRectangles(
  gray: Float32Array,
  width: number,
  height: number
): Array<{ x: number; y: number; width: number; height: number }> {
  const results: Array<{ x: number; y: number; width: number; height: number }> = []
  
  const minW = Math.floor(width * 0.08)
  const maxW = Math.floor(width * 0.35)
  const minH = Math.floor(height * 0.4)
  const step = Math.floor(Math.min(width, height) * 0.03)
  
  for (let x = 0; x < width - minW; x += step) {
    for (let w = minW; w <= Math.min(maxW, width - x); w += step) {
      // Look for vertical edges that span from near-bottom upward
      const bottomY = height - step
      
      // Check different heights
      for (let h = minH; h < height * 0.95; h += step) {
        const y = bottomY - h
        if (y < 0) continue
        
        const edgeContrast = getEdgeContrast(gray, width, height, x, y, w, h)
        
        if (edgeContrast > 0.08) {
          results.push({ x, y, width: w, height: h })
        }
      }
    }
  }
  
  return mergeAndFilterBoxes(results, 0.5)
}

/**
 * Detect small rectangular regions (switches, outlets)
 */
function detectSmallRectangles(
  gray: Float32Array,
  width: number,
  height: number
): Array<{ x: number; y: number; width: number; height: number }> {
  const results: Array<{ x: number; y: number; width: number; height: number }> = []
  
  const targetSize = Math.floor(Math.min(width, height) * 0.04)
  const step = Math.floor(targetSize / 2)
  
  for (let y = Math.floor(height * 0.2); y < height * 0.9 - targetSize; y += step) {
    for (let x = step; x < width - targetSize - step; x += step) {
      // Look for small high-contrast regions
      const contrast = getLocalContrast(gray, width, x, y, targetSize, targetSize)
      
      if (contrast > 0.15) {
        results.push({ 
          x, 
          y, 
          width: targetSize, 
          height: targetSize 
        })
      }
    }
  }
  
  return mergeAndFilterBoxes(results, 0.3)
}

/**
 * Detect vertical elements (curtains)
 */
function detectVerticalElements(
  gray: Float32Array,
  width: number,
  height: number
): Array<{ x: number; y: number; width: number; height: number }> {
  const results: Array<{ x: number; y: number; width: number; height: number }> = []
  
  const minW = Math.floor(width * 0.05)
  const maxW = Math.floor(width * 0.25)
  const minH = Math.floor(height * 0.4)
  const step = Math.floor(Math.min(width, height) * 0.04)
  
  for (let x = 0; x < width - minW; x += step) {
    for (let w = minW; w <= Math.min(maxW, width - x); w += step) {
      // Start from top
      const y = 0
      
      for (let h = minH; h < height * 0.9; h += step) {
        // Curtains often have texture/pattern variance
        const variance = getRegionVariance(gray, width, x, y, w, h)
        
        if (variance > 0.01 && variance < 0.15) {
          results.push({ x, y, width: w, height: h })
        }
      }
    }
  }
  
  return mergeAndFilterBoxes(results, 0.5)
}

// Helper functions
function getRegionBrightness(gray: Float32Array, imgWidth: number, x: number, y: number, w: number, h: number): number {
  let sum = 0
  let count = 0
  const step = Math.max(1, Math.floor(Math.min(w, h) / 10))
  
  for (let dy = 0; dy < h; dy += step) {
    for (let dx = 0; dx < w; dx += step) {
      const idx = (y + dy) * imgWidth + (x + dx)
      if (idx >= 0 && idx < gray.length) {
        sum += gray[idx]
        count++
      }
    }
  }
  
  return count > 0 ? sum / count : 0
}

function getEdgeContrast(gray: Float32Array, imgWidth: number, imgHeight: number, x: number, y: number, w: number, h: number): number {
  const innerBrightness = getRegionBrightness(gray, imgWidth, x + 2, y + 2, w - 4, h - 4)
  
  // Sample outside edges
  let outerSum = 0
  let outerCount = 0
  const step = Math.max(1, Math.floor(Math.min(w, h) / 8))
  
  // Top edge
  for (let dx = 0; dx < w; dx += step) {
    if (y > 2) {
      outerSum += gray[(y - 2) * imgWidth + x + dx]
      outerCount++
    }
  }
  // Bottom edge
  for (let dx = 0; dx < w; dx += step) {
    if (y + h + 2 < imgHeight) {
      outerSum += gray[(y + h + 2) * imgWidth + x + dx]
      outerCount++
    }
  }
  // Left edge
  for (let dy = 0; dy < h; dy += step) {
    if (x > 2) {
      outerSum += gray[(y + dy) * imgWidth + x - 2]
      outerCount++
    }
  }
  // Right edge
  for (let dy = 0; dy < h; dy += step) {
    if (x + w + 2 < imgWidth) {
      outerSum += gray[(y + dy) * imgWidth + x + w + 2]
      outerCount++
    }
  }
  
  const outerBrightness = outerCount > 0 ? outerSum / outerCount : 0
  return Math.abs(innerBrightness - outerBrightness)
}

function getLocalContrast(gray: Float32Array, imgWidth: number, x: number, y: number, w: number, h: number): number {
  let min = 1, max = 0
  const step = Math.max(1, Math.floor(Math.min(w, h) / 4))
  
  for (let dy = 0; dy < h; dy += step) {
    for (let dx = 0; dx < w; dx += step) {
      const val = gray[(y + dy) * imgWidth + (x + dx)]
      min = Math.min(min, val)
      max = Math.max(max, val)
    }
  }
  
  return max - min
}

function getRegionVariance(gray: Float32Array, imgWidth: number, x: number, y: number, w: number, h: number): number {
  const mean = getRegionBrightness(gray, imgWidth, x, y, w, h)
  let sumSq = 0
  let count = 0
  const step = Math.max(1, Math.floor(Math.min(w, h) / 10))
  
  for (let dy = 0; dy < h; dy += step) {
    for (let dx = 0; dx < w; dx += step) {
      const val = gray[(y + dy) * imgWidth + (x + dx)]
      sumSq += (val - mean) * (val - mean)
      count++
    }
  }
  
  return count > 0 ? sumSq / count : 0
}

function mergeAndFilterBoxes(
  boxes: Array<{ x: number; y: number; width: number; height: number }>,
  overlapThreshold: number
): Array<{ x: number; y: number; width: number; height: number }> {
  if (boxes.length === 0) return []
  
  // Sort by area (largest first)
  boxes.sort((a, b) => (b.width * b.height) - (a.width * a.height))
  
  const kept: Array<{ x: number; y: number; width: number; height: number }> = []
  
  for (const box of boxes) {
    const isDuplicate = kept.some(k => boxOverlapPercent(k, box) > overlapThreshold)
    if (!isDuplicate) {
      kept.push(box)
    }
  }
  
  return kept.slice(0, 5) // Keep top 5 for each category
}
