/**
 * Element classifier using heuristic rules
 * Classifies detected rectangles into element types based on position and proportions
 */

import { 
  ElementType, 
  DetectionResult, 
  DETECTION_RULES,
} from '@/types/room'
import { sampleDominantColor, sampleBorderColor } from './colorSampler'

interface BoundingBox {
  x: number
  y: number
  width: number
  height: number
}

interface ClassificationResult {
  type: ElementType
  confidence: number
  matchedRules: string[]
}

/**
 * Classify a bounding box into an element type using heuristic rules
 */
export function classifyElement(
  bbox: BoundingBox,
  wallBounds: { width: number; height: number; floorY: number; ceilingY: number },
  edgeClarity: number = 0.8
): ClassificationResult | null {
  const aspectRatio = bbox.height / bbox.width
  const areaPercent = (bbox.width * bbox.height) / (wallBounds.width * wallBounds.height) * 100
  
  // Calculate relative position (0-1 from floor)
  const bottomY = bbox.y + bbox.height
  const relativeBottom = 1 - (bottomY - wallBounds.ceilingY) / (wallBounds.floorY - wallBounds.ceilingY)
  const relativeTop = 1 - (bbox.y - wallBounds.ceilingY) / (wallBounds.floorY - wallBounds.ceilingY)
  const relativeCenter = (relativeBottom + relativeTop) / 2

  const results: ClassificationResult[] = []

  for (const [elementType, rules] of Object.entries(DETECTION_RULES)) {
    const matchedRules: string[] = []
    let ruleCount = 0
    let matchCount = 0

    // Check aspect ratio
    ruleCount++
    if (aspectRatio >= rules.aspectRatioMin && aspectRatio <= rules.aspectRatioMax) {
      matchCount++
      matchedRules.push('aspectRatio')
    }

    // Check area percentage
    ruleCount++
    if (areaPercent >= rules.minAreaPercent && areaPercent <= rules.maxAreaPercent) {
      matchCount++
      matchedRules.push('areaPercent')
    }

    // Check vertical position
    ruleCount++
    if (elementType === 'door' || elementType === 'outlet') {
      // Check bottom position
      if (relativeBottom >= rules.relativeHeightMin && relativeBottom <= rules.relativeHeightMax) {
        matchCount++
        matchedRules.push('verticalPosition')
      }
    } else if (elementType === 'hanging' || elementType === 'photoFrame') {
      // Check top position (hangings are in upper part of wall)
      if (relativeTop >= rules.relativeHeightMin && relativeTop <= rules.relativeHeightMax) {
        matchCount++
        matchedRules.push('verticalPosition')
      }
    } else {
      // Check center position
      if (relativeCenter >= rules.relativeHeightMin && relativeCenter <= rules.relativeHeightMax) {
        matchCount++
        matchedRules.push('verticalPosition')
      }
    }

    // Check floor/ceiling touching
    if (rules.touchesFloor !== undefined) {
      ruleCount++
      const touchesFloor = relativeBottom < 0.05
      if (touchesFloor === rules.touchesFloor) {
        matchCount++
        matchedRules.push('touchesFloor')
      }
    }

    if (rules.touchesCeiling !== undefined) {
      ruleCount++
      const touchesCeiling = relativeTop > 0.95
      if (touchesCeiling === rules.touchesCeiling) {
        matchCount++
        matchedRules.push('touchesCeiling')
      }
    }

    // Calculate confidence
    const baseConfidence = matchCount / ruleCount
    const confidence = baseConfidence * edgeClarity

    if (confidence >= 0.4) {
      results.push({
        type: elementType as ElementType,
        confidence,
        matchedRules,
      })
    }
  }

  if (results.length === 0) return null

  // Return the highest confidence match
  results.sort((a, b) => b.confidence - a.confidence)
  return results[0]
}

/**
 * Simple contour detection using edge analysis
 * Returns rectangular regions that might be elements
 */
export function detectRectangles(
  imageData: ImageData,
  minSize: number = 20,
  maxSize: number = 500
): BoundingBox[] {
  const { data, width, height } = imageData
  const rectangles: BoundingBox[] = []

  // Convert to grayscale and detect edges using Sobel
  const gray = new Uint8Array(width * height)
  const edges = new Uint8Array(width * height)

  // Grayscale conversion
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4
    gray[i] = Math.round(data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114)
  }

  // Simple Sobel edge detection
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x

      // Sobel kernels
      const gx = 
        -gray[(y - 1) * width + (x - 1)] + gray[(y - 1) * width + (x + 1)] +
        -2 * gray[y * width + (x - 1)] + 2 * gray[y * width + (x + 1)] +
        -gray[(y + 1) * width + (x - 1)] + gray[(y + 1) * width + (x + 1)]

      const gy = 
        -gray[(y - 1) * width + (x - 1)] - 2 * gray[(y - 1) * width + x] - gray[(y - 1) * width + (x + 1)] +
        gray[(y + 1) * width + (x - 1)] + 2 * gray[(y + 1) * width + x] + gray[(y + 1) * width + (x + 1)]

      const magnitude = Math.sqrt(gx * gx + gy * gy)
      edges[idx] = magnitude > 50 ? 255 : 0
    }
  }

  // Find connected components and extract bounding boxes
  const visited = new Set<number>()
  const step = 8 // Sample every 8th pixel for performance

  for (let y = step; y < height - step; y += step) {
    for (let x = step; x < width - step; x += step) {
      const idx = y * width + x
      if (edges[idx] === 0 || visited.has(idx)) continue

      // Flood fill to find connected edge region
      const region: { x: number; y: number }[] = []
      const stack = [{ x, y }]

      while (stack.length > 0 && region.length < 10000) {
        const pos = stack.pop()!
        const pidx = pos.y * width + pos.x

        if (visited.has(pidx)) continue
        if (pos.x < 0 || pos.x >= width || pos.y < 0 || pos.y >= height) continue
        if (edges[pidx] === 0) continue

        visited.add(pidx)
        region.push(pos)

        // Check neighbors
        stack.push({ x: pos.x + step, y: pos.y })
        stack.push({ x: pos.x - step, y: pos.y })
        stack.push({ x: pos.x, y: pos.y + step })
        stack.push({ x: pos.x, y: pos.y - step })
      }

      if (region.length >= 4) {
        // Calculate bounding box
        let minX = Infinity, maxX = -Infinity
        let minY = Infinity, maxY = -Infinity

        for (const p of region) {
          minX = Math.min(minX, p.x)
          maxX = Math.max(maxX, p.x)
          minY = Math.min(minY, p.y)
          maxY = Math.max(maxY, p.y)
        }

        const bboxWidth = maxX - minX
        const bboxHeight = maxY - minY

        // Filter by size
        if (bboxWidth >= minSize && bboxWidth <= maxSize &&
            bboxHeight >= minSize && bboxHeight <= maxSize) {
          rectangles.push({
            x: minX,
            y: minY,
            width: bboxWidth,
            height: bboxHeight,
          })
        }
      }
    }
  }

  // Merge overlapping rectangles
  return mergeOverlappingRectangles(rectangles)
}

/**
 * Merge overlapping bounding boxes
 */
function mergeOverlappingRectangles(rectangles: BoundingBox[]): BoundingBox[] {
  if (rectangles.length <= 1) return rectangles

  const merged: BoundingBox[] = []
  const used = new Set<number>()

  for (let i = 0; i < rectangles.length; i++) {
    if (used.has(i)) continue

    let current = { ...rectangles[i] }
    used.add(i)

    // Find all overlapping rectangles and merge
    let foundOverlap = true
    while (foundOverlap) {
      foundOverlap = false
      for (let j = 0; j < rectangles.length; j++) {
        if (used.has(j)) continue

        const other = rectangles[j]
        if (rectanglesOverlap(current, other)) {
          current = mergeRectangles(current, other)
          used.add(j)
          foundOverlap = true
        }
      }
    }

    merged.push(current)
  }

  return merged
}

function rectanglesOverlap(a: BoundingBox, b: BoundingBox): boolean {
  return !(a.x + a.width < b.x || 
           b.x + b.width < a.x || 
           a.y + a.height < b.y || 
           b.y + b.height < a.y)
}

function mergeRectangles(a: BoundingBox, b: BoundingBox): BoundingBox {
  const minX = Math.min(a.x, b.x)
  const minY = Math.min(a.y, b.y)
  const maxX = Math.max(a.x + a.width, b.x + b.width)
  const maxY = Math.max(a.y + a.height, b.y + b.height)

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  }
}

/**
 * Calculate edge clarity score for a bounding box
 * Higher score means clearer, more defined edges
 */
export function calculateEdgeClarity(
  imageData: ImageData,
  bbox: BoundingBox
): number {
  const { data, width } = imageData
  let edgeStrength = 0
  let samples = 0

  // Sample along the edges of the bounding box
  const step = 4

  // Top and bottom edges
  for (let x = bbox.x; x < bbox.x + bbox.width; x += step) {
    // Top edge
    const topIdx = (bbox.y * width + x) * 4
    const topBelowIdx = ((bbox.y + 2) * width + x) * 4
    if (topIdx < data.length && topBelowIdx < data.length) {
      const diff = Math.abs(data[topIdx] - data[topBelowIdx]) +
                   Math.abs(data[topIdx + 1] - data[topBelowIdx + 1]) +
                   Math.abs(data[topIdx + 2] - data[topBelowIdx + 2])
      edgeStrength += diff / 3
      samples++
    }

    // Bottom edge
    const botY = bbox.y + bbox.height
    const botIdx = (botY * width + x) * 4
    const botAboveIdx = ((botY - 2) * width + x) * 4
    if (botIdx < data.length && botAboveIdx < data.length) {
      const diff = Math.abs(data[botIdx] - data[botAboveIdx]) +
                   Math.abs(data[botIdx + 1] - data[botAboveIdx + 1]) +
                   Math.abs(data[botIdx + 2] - data[botAboveIdx + 2])
      edgeStrength += diff / 3
      samples++
    }
  }

  // Left and right edges
  for (let y = bbox.y; y < bbox.y + bbox.height; y += step) {
    // Left edge
    const leftIdx = (y * width + bbox.x) * 4
    const leftRightIdx = (y * width + bbox.x + 2) * 4
    if (leftIdx < data.length && leftRightIdx < data.length) {
      const diff = Math.abs(data[leftIdx] - data[leftRightIdx]) +
                   Math.abs(data[leftIdx + 1] - data[leftRightIdx + 1]) +
                   Math.abs(data[leftIdx + 2] - data[leftRightIdx + 2])
      edgeStrength += diff / 3
      samples++
    }

    // Right edge
    const rightX = bbox.x + bbox.width
    const rightIdx = (y * width + rightX) * 4
    const rightLeftIdx = (y * width + rightX - 2) * 4
    if (rightIdx < data.length && rightLeftIdx < data.length) {
      const diff = Math.abs(data[rightIdx] - data[rightLeftIdx]) +
                   Math.abs(data[rightIdx + 1] - data[rightLeftIdx + 1]) +
                   Math.abs(data[rightIdx + 2] - data[rightLeftIdx + 2])
      edgeStrength += diff / 3
      samples++
    }
  }

  if (samples === 0) return 0.5

  // Normalize to 0-1 range (assuming max edge difference of 128)
  const avgEdgeStrength = edgeStrength / samples
  return Math.min(1, avgEdgeStrength / 128)
}

/**
 * Main detection function
 * Detects all elements in a camera frame
 */
export function detectElements(
  imageData: ImageData,
  wallBounds: { width: number; height: number; floorY: number; ceilingY: number }
): DetectionResult[] {
  const rectangles = detectRectangles(
    imageData, 
    Math.min(imageData.width, imageData.height) * 0.02, // min 2% of smallest dimension
    Math.min(imageData.width, imageData.height) * 0.8   // max 80%
  )

  const results: DetectionResult[] = []

  for (const bbox of rectangles) {
    const edgeClarity = calculateEdgeClarity(imageData, bbox)
    const classification = classifyElement(bbox, wallBounds, edgeClarity)

    if (classification && classification.confidence >= 0.4) {
      const color = sampleDominantColor(imageData, bbox)
      
      results.push({
        type: classification.type,
        boundingBox: bbox,
        confidence: classification.confidence,
        color,
      })
    }
  }

  // Sort by confidence (highest first)
  results.sort((a, b) => b.confidence - a.confidence)

  // Remove duplicates (same type, overlapping area)
  const filtered: DetectionResult[] = []
  for (const result of results) {
    const isDuplicate = filtered.some(
      existing => 
        existing.type === result.type &&
        rectanglesOverlap(existing.boundingBox, result.boundingBox)
    )
    if (!isDuplicate) {
      filtered.push(result)
    }
  }

  return filtered
}
