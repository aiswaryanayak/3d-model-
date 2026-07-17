/**
 * Detection Validator
 * 
 * CRITICAL RULE: NEVER discard detections completely!
 * 
 * Flow:
 * 1. YOLO detects → attach to wall FIRST
 * 2. Validate geometry → mark issues
 * 3. Only reject if confidence < 0.3
 * 4. Everything else → needsReview: true
 * 
 * If YOLO sees it, USER MUST see it in 3D.
 */

import { DetectionResult, ElementType } from '@/types/room'

// ONLY reject if confidence is below this (very low threshold)
const HARD_REJECT_THRESHOLD = 0.30

// Auto-accept without review if above this
const AUTO_ACCEPT_THRESHOLD = 0.70

// Geometric rules (soft - only affect needsReview, NOT rejection)
const WINDOW_MIN_WIDTH_RATIO = 0.15    // 15% of wall width
const WINDOW_MIN_HEIGHT_RATIO = 0.15   // 15% of wall height
const DOOR_MIN_HEIGHT_RATIO = 0.50     // 50% of wall height
const DOOR_MAX_FLOOR_GAP = 0.15        // 15% from floor

// New element size expectations (soft rules)
const TV_MIN_WIDTH_RATIO = 0.10        // TV should be at least 10% of wall
const TABLE_MIN_WIDTH_RATIO = 0.10     // Table should be visible
const WARDROBE_MIN_HEIGHT_RATIO = 0.40 // Wardrobe should be tall
const PHOTO_FRAME_MAX_SIZE_RATIO = 0.15 // Photo frame shouldn't be too large

export interface ValidationResult {
  detection: DetectionResult
  shouldInclude: boolean      // Almost always true (only false if conf < 0.3)
  needsReview: boolean        // True if any geometric rule failed
  warningReasons: string[]    // Why it needs review (not rejection reasons)
  // Wall-relative coordinates (0-1)
  relativeX: number
  relativeY: number
  relativeWidth: number
  relativeHeight: number
}

export interface ValidationStats {
  total: number
  included: number           // Elements that WILL appear in 3D
  autoAccepted: number       // High confidence, passed all rules
  needsReview: number        // Will appear but flagged for review
  hardRejected: number       // Only conf < 0.3 rejections
  byType: Record<ElementType, { included: number; review: number; rejected: number }>
  warningLog: Array<{ type: ElementType; reasons: string[] }>
}

/**
 * Validate a single detection
 * CRITICAL: Only reject if confidence < 0.3
 * Everything else MUST be included (with needsReview if needed)
 */
export function validateDetection(
  detection: DetectionResult,
  imageWidth: number,
  imageHeight: number
): ValidationResult {
  const warningReasons: string[] = []
  const { boundingBox, type, confidence } = detection
  
  // Calculate wall-relative coordinates (0-1 range)
  const relativeX = boundingBox.x / imageWidth
  const relativeY = boundingBox.y / imageHeight
  const relativeWidth = boundingBox.width / imageWidth
  const relativeHeight = boundingBox.height / imageHeight
  
  // Calculate positions
  const bottomOfDetection = relativeY + relativeHeight
  const distanceFromFloor = 1 - bottomOfDetection
  
  // HARD REJECT: Only if confidence is very low
  if (confidence < HARD_REJECT_THRESHOLD) {
    return {
      detection,
      shouldInclude: false,
      needsReview: false,
      warningReasons: [`Confidence too low (${(confidence * 100).toFixed(0)}% < 30%)`],
      relativeX,
      relativeY,
      relativeWidth,
      relativeHeight,
    }
  }
  
  // SOFT CHECKS: These only add warnings, NEVER reject
  if (type === 'window') {
    if (relativeWidth < WINDOW_MIN_WIDTH_RATIO) {
      warningReasons.push(`Small width (${(relativeWidth * 100).toFixed(0)}%)`)
    }
    if (relativeHeight < WINDOW_MIN_HEIGHT_RATIO) {
      warningReasons.push(`Small height (${(relativeHeight * 100).toFixed(0)}%)`)
    }
  } else if (type === 'door') {
    if (relativeHeight < DOOR_MIN_HEIGHT_RATIO) {
      warningReasons.push(`Short for door (${(relativeHeight * 100).toFixed(0)}%)`)
    }
    if (distanceFromFloor > DOOR_MAX_FLOOR_GAP) {
      warningReasons.push(`Not touching floor (${(distanceFromFloor * 100).toFixed(0)}% gap)`)
    }
  } else if (type === 'tv') {
    if (relativeWidth < TV_MIN_WIDTH_RATIO) {
      warningReasons.push(`Small TV (${(relativeWidth * 100).toFixed(0)}% width)`)
    }
  } else if (type === 'table') {
    if (relativeWidth < TABLE_MIN_WIDTH_RATIO) {
      warningReasons.push(`Small table (${(relativeWidth * 100).toFixed(0)}% width)`)
    }
  } else if (type === 'wardrobe') {
    if (relativeHeight < WARDROBE_MIN_HEIGHT_RATIO) {
      warningReasons.push(`Short wardrobe (${(relativeHeight * 100).toFixed(0)}% height)`)
    }
  } else if (type === 'photoFrame') {
    if (relativeWidth > PHOTO_FRAME_MAX_SIZE_RATIO || relativeHeight > PHOTO_FRAME_MAX_SIZE_RATIO) {
      warningReasons.push(`Large for frame (${(Math.max(relativeWidth, relativeHeight) * 100).toFixed(0)}%)`)
    }
  }
  
  // Low confidence = needs review
  if (confidence < AUTO_ACCEPT_THRESHOLD) {
    warningReasons.push(`Low confidence (${(confidence * 100).toFixed(0)}%)`)
  }
  
  // Determine if review needed
  const needsReview = warningReasons.length > 0
  
  return {
    detection,
    shouldInclude: true,  // ALWAYS include if conf >= 0.3
    needsReview,
    warningReasons,
    relativeX,
    relativeY,
    relativeWidth,
    relativeHeight,
  }
}

/**
 * Validate all detections
 * CRITICAL: Most detections should be INCLUDED, not rejected
 */
export function validateDetections(
  detections: DetectionResult[],
  imageWidth: number,
  imageHeight: number
): { validDetections: ValidationResult[]; stats: ValidationStats } {
  const validDetections: ValidationResult[] = []
  const stats: ValidationStats = {
    total: detections.length,
    included: 0,
    autoAccepted: 0,
    needsReview: 0,
    hardRejected: 0,
    byType: {
      door: { included: 0, review: 0, rejected: 0 },
      window: { included: 0, review: 0, rejected: 0 },
      table: { included: 0, review: 0, rejected: 0 },
      tv: { included: 0, review: 0, rejected: 0 },
      wardrobe: { included: 0, review: 0, rejected: 0 },
      photoFrame: { included: 0, review: 0, rejected: 0 },
      switch: { included: 0, review: 0, rejected: 0 },
      outlet: { included: 0, review: 0, rejected: 0 },
      hanging: { included: 0, review: 0, rejected: 0 },
    },
    warningLog: [],
  }
  
  for (const detection of detections) {
    const result = validateDetection(detection, imageWidth, imageHeight)
    
    if (result.shouldInclude) {
      // INCLUDE this detection in 3D model
      validDetections.push(result)
      stats.included++
      stats.byType[detection.type].included++
      
      if (result.needsReview) {
        stats.needsReview++
        stats.byType[detection.type].review++
        stats.warningLog.push({
          type: detection.type,
          reasons: result.warningReasons,
        })
        console.log(`⚠️ ${detection.type} INCLUDED with review flag: ${result.warningReasons.join(', ')}`)
      } else {
        stats.autoAccepted++
        console.log(`✅ ${detection.type} auto-accepted (${(detection.confidence * 100).toFixed(0)}% confidence)`)
      }
    } else {
      // HARD REJECT (only confidence < 0.3)
      stats.hardRejected++
      stats.byType[detection.type].rejected++
      console.log(`❌ ${detection.type} HARD REJECTED: ${result.warningReasons.join(', ')}`)
    }
  }
  
  // CRITICAL CHECK: If we have detections but none included, something is wrong
  if (detections.length > 0 && validDetections.length === 0) {
    console.error('🚨 BUG: All detections rejected! This should not happen.')
    console.error('   Detections:', detections.map(d => `${d.type} @ ${(d.confidence * 100).toFixed(0)}%`))
  }
  
  // Summary log
  console.log(`\n📊 Validation Summary:`)
  console.log(`   Total: ${stats.total}`)
  console.log(`   Included in 3D: ${stats.included} (${stats.autoAccepted} auto + ${stats.needsReview} review)`)
  console.log(`   Hard rejected: ${stats.hardRejected}`)
  
  return { validDetections, stats }
}

/**
 * Convert validated detection to wall-relative coordinates for 3D model
 * Returns center-based relative coordinates (0-1)
 */
export function toWallRelativeCoords(validation: ValidationResult): {
  relativeX: number  // Center X (0=left, 1=right)
  relativeY: number  // Center Y (0=bottom, 1=top) - INVERTED from image coords
  width: number      // Relative width (0-1)
  height: number     // Relative height (0-1)
} {
  // Calculate center position
  const centerX = validation.relativeX + validation.relativeWidth / 2
  // Invert Y: image Y=0 is top, wall Y=0 is bottom
  const centerY = 1 - (validation.relativeY + validation.relativeHeight / 2)
  
  // Clamp to valid range (leave margin at edges)
  const clampedX = Math.max(0.05, Math.min(0.95, centerX))
  const clampedY = Math.max(0.05, Math.min(0.95, centerY))
  
  return {
    relativeX: clampedX,
    relativeY: clampedY,
    width: validation.relativeWidth,
    height: validation.relativeHeight,
  }
}
