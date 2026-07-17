/**
 * Color sampling utility
 * Extracts dominant colors from image regions
 */

export interface RGB {
  r: number
  g: number
  b: number
}

/**
 * Convert RGB to hex color string
 */
export function rgbToHex(rgb: RGB): string {
  const toHex = (n: number) => Math.round(n).toString(16).padStart(2, '0')
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`
}

/**
 * Calculate color distance (Euclidean in RGB space)
 */
function colorDistance(c1: RGB, c2: RGB): number {
  return Math.sqrt(
    Math.pow(c1.r - c2.r, 2) +
    Math.pow(c1.g - c2.g, 2) +
    Math.pow(c1.b - c2.b, 2)
  )
}

/**
 * Simple k-means clustering for color quantization
 */
function kMeansClustering(pixels: RGB[], k: number = 3, maxIterations: number = 10): RGB[] {
  if (pixels.length === 0) return []
  if (pixels.length <= k) return pixels

  // Initialize centroids randomly from existing pixels
  const centroids: RGB[] = []
  const usedIndices = new Set<number>()
  
  while (centroids.length < k) {
    const idx = Math.floor(Math.random() * pixels.length)
    if (!usedIndices.has(idx)) {
      usedIndices.add(idx)
      centroids.push({ ...pixels[idx] })
    }
  }

  for (let iter = 0; iter < maxIterations; iter++) {
    // Assign pixels to nearest centroid
    const clusters: RGB[][] = Array.from({ length: k }, () => [])
    
    for (const pixel of pixels) {
      let minDist = Infinity
      let nearestIdx = 0
      
      for (let i = 0; i < centroids.length; i++) {
        const dist = colorDistance(pixel, centroids[i])
        if (dist < minDist) {
          minDist = dist
          nearestIdx = i
        }
      }
      
      clusters[nearestIdx].push(pixel)
    }

    // Update centroids
    let converged = true
    for (let i = 0; i < k; i++) {
      if (clusters[i].length === 0) continue
      
      const newCentroid: RGB = {
        r: clusters[i].reduce((sum, p) => sum + p.r, 0) / clusters[i].length,
        g: clusters[i].reduce((sum, p) => sum + p.g, 0) / clusters[i].length,
        b: clusters[i].reduce((sum, p) => sum + p.b, 0) / clusters[i].length,
      }
      
      if (colorDistance(centroids[i], newCentroid) > 1) {
        converged = false
      }
      
      centroids[i] = newCentroid
    }

    if (converged) break
  }

  return centroids
}

/**
 * Get brightness of a color (0-255)
 */
function getBrightness(color: RGB): number {
  return (color.r * 299 + color.g * 587 + color.b * 114) / 1000
}

/**
 * Sample dominant color from an image region
 * Uses k-means clustering and selects mid-brightness cluster
 * to avoid shadows (too dark) and highlights (too bright)
 */
export function sampleDominantColor(
  imageData: ImageData,
  region?: { x: number; y: number; width: number; height: number }
): string {
  const { data, width, height } = imageData
  
  // Default to center 60% of image if no region specified
  const sampleRegion = region || {
    x: Math.floor(width * 0.2),
    y: Math.floor(height * 0.2),
    width: Math.floor(width * 0.6),
    height: Math.floor(height * 0.6),
  }

  // Collect pixels from region (sample every 4th pixel for performance)
  const pixels: RGB[] = []
  const step = 4
  
  for (let y = sampleRegion.y; y < sampleRegion.y + sampleRegion.height; y += step) {
    for (let x = sampleRegion.x; x < sampleRegion.x + sampleRegion.width; x += step) {
      if (x >= 0 && x < width && y >= 0 && y < height) {
        const idx = (y * width + x) * 4
        pixels.push({
          r: data[idx],
          g: data[idx + 1],
          b: data[idx + 2],
        })
      }
    }
  }

  if (pixels.length === 0) {
    return '#808080' // fallback gray
  }

  // Cluster into 3 groups
  const clusters = kMeansClustering(pixels, 3)
  
  if (clusters.length === 0) {
    return '#808080'
  }

  // Sort by brightness and pick middle one (avoid shadows/highlights)
  clusters.sort((a, b) => getBrightness(a) - getBrightness(b))
  const selectedCluster = clusters[Math.floor(clusters.length / 2)]
  
  return rgbToHex(selectedCluster)
}

/**
 * Sample color from the border region of a bounding box
 * Useful for getting frame colors of doors/windows
 */
export function sampleBorderColor(
  imageData: ImageData,
  bbox: { x: number; y: number; width: number; height: number },
  borderPercent: number = 0.15
): string {
  const borderWidth = Math.max(5, Math.floor(bbox.width * borderPercent))
  const borderHeight = Math.max(5, Math.floor(bbox.height * borderPercent))
  
  const { data, width, height } = imageData
  const pixels: RGB[] = []
  const step = 2

  // Sample from all four border edges
  // Top edge
  for (let y = bbox.y; y < bbox.y + borderHeight; y += step) {
    for (let x = bbox.x; x < bbox.x + bbox.width; x += step) {
      if (x >= 0 && x < width && y >= 0 && y < height) {
        const idx = (y * width + x) * 4
        pixels.push({ r: data[idx], g: data[idx + 1], b: data[idx + 2] })
      }
    }
  }
  
  // Bottom edge
  for (let y = bbox.y + bbox.height - borderHeight; y < bbox.y + bbox.height; y += step) {
    for (let x = bbox.x; x < bbox.x + bbox.width; x += step) {
      if (x >= 0 && x < width && y >= 0 && y < height) {
        const idx = (y * width + x) * 4
        pixels.push({ r: data[idx], g: data[idx + 1], b: data[idx + 2] })
      }
    }
  }
  
  // Left edge
  for (let y = bbox.y + borderHeight; y < bbox.y + bbox.height - borderHeight; y += step) {
    for (let x = bbox.x; x < bbox.x + borderWidth; x += step) {
      if (x >= 0 && x < width && y >= 0 && y < height) {
        const idx = (y * width + x) * 4
        pixels.push({ r: data[idx], g: data[idx + 1], b: data[idx + 2] })
      }
    }
  }
  
  // Right edge
  for (let y = bbox.y + borderHeight; y < bbox.y + bbox.height - borderHeight; y += step) {
    for (let x = bbox.x + bbox.width - borderWidth; x < bbox.x + bbox.width; x += step) {
      if (x >= 0 && x < width && y >= 0 && y < height) {
        const idx = (y * width + x) * 4
        pixels.push({ r: data[idx], g: data[idx + 1], b: data[idx + 2] })
      }
    }
  }

  if (pixels.length === 0) {
    return '#8B4513' // fallback brown
  }

  const clusters = kMeansClustering(pixels, 2)
  if (clusters.length === 0) {
    return '#8B4513'
  }

  // Pick the cluster with most contrast to white (likely the frame, not wall)
  clusters.sort((a, b) => {
    const distA = colorDistance(a, { r: 255, g: 255, b: 255 })
    const distB = colorDistance(b, { r: 255, g: 255, b: 255 })
    return distB - distA
  })

  return rgbToHex(clusters[0])
}
