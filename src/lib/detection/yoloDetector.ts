/**
 * YOLO ONNX Detector for Doors and Windows
 * Uses onnxruntime-web for browser-based inference
 * 
 * ARCHITECTURE:
 * - Model file: /public/models/best.onnx (served as static asset)
 * - Inference runs client-side in browser using WebGL/WASM
 * - No server-side processing required (Vercel-safe)
 * - Loads ONNX Runtime from CDN to avoid bundling issues
 * 
 * DETECTION FLOW:
 * 1. Image captured from camera → ImageData
 * 2. Preprocessed to 640x640 RGB tensor (letterboxing)
 * 3. YOLO inference produces bounding boxes + class scores
 * 4. Boxes converted back to original image coordinates
 * 5. NMS removes duplicate detections
 * 6. Results returned as DetectionResult[] with wall-relative coords
 */

import { DetectionResult, ElementType } from '@/types/room'
import { sampleDominantColor } from './colorSampler'

// Type definitions for onnxruntime-web (loaded from CDN)
interface OrtEnv {
  wasm: {
    wasmPaths: string
    numThreads: number
  }
  webgl: {
    contextId: string
  }
}

interface OrtTensor {
  data: Float32Array | Int32Array | Uint8Array
  dims: readonly number[]
}

interface OrtInferenceSession {
  inputNames: readonly string[]
  outputNames: readonly string[]
  run(feeds: Record<string, OrtTensor>): Promise<Record<string, OrtTensor>>
}

interface OrtModule {
  env: OrtEnv
  Tensor: new (type: string, data: Float32Array, dims: number[]) => OrtTensor
  InferenceSession: {
    create(path: string, options?: unknown): Promise<OrtInferenceSession>
  }
}

// CDN URL for ONNX Runtime WebGL bundle (no Node.js code)
const ORT_CDN_URL = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.17.0/dist/ort.webgl.min.js'

// Model configuration
const MODEL_PATH = '/models/homeobjects/best.onnx'
const INPUT_SIZE = 640 // YOLO default input size
const CONFIDENCE_THRESHOLD = 0.25 // Lower threshold to catch more detections
const IOU_THRESHOLD = 0.45 // Non-max suppression threshold

// Class index to element type mapping
// YOLO is used for: door, window, table, tv, wardrobe, photoFrame
// Adjust indices based on your training data order
const CLASS_MAP: Record<number, ElementType> = {
  0: 'door',
  1: 'window',
  2: 'table',
  3: 'tv',
  4: 'wardrobe',
  5: 'photoFrame',
}

// Singleton session instance
let ort: OrtModule | null = null
let session: OrtInferenceSession | null = null
let sessionLoading: Promise<OrtInferenceSession | null> | null = null
let modelLoadFailed = false
let ortLoading: Promise<OrtModule | null> | null = null

/**
 * Load onnxruntime-web from CDN (only in browser)
 * Uses script tag loading to get the browser-specific bundle
 */
async function loadOnnxRuntime(): Promise<OrtModule | null> {
  if (ort) return ort
  if (ortLoading) return ortLoading
  
  // Only load in browser
  if (typeof window === 'undefined') {
    console.warn('YOLO detector: not in browser environment')
    return null
  }
  
  ortLoading = new Promise((resolve) => {
    // Check if already loaded (e.g., from a previous attempt)
    if ((window as unknown as { ort?: OrtModule }).ort) {
      ort = (window as unknown as { ort: OrtModule }).ort
      console.log('ONNX Runtime already loaded')
      resolve(ort)
      return
    }
    
    // Load from CDN via script tag
    const script = document.createElement('script')
    script.src = ORT_CDN_URL
    script.async = true
    
    script.onload = () => {
      ort = (window as unknown as { ort: OrtModule }).ort
      if (ort) {
        // Configure WASM paths using CDN
        ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.17.0/dist/'
        
        // Enable multi-threading if available
        ort.env.wasm.numThreads = navigator.hardwareConcurrency || 4
        
        // Prefer WebGL for GPU acceleration
        ort.env.webgl.contextId = 'webgl2'
        
        console.log('ONNX Runtime loaded successfully from CDN')
        resolve(ort)
      } else {
        console.error('ONNX Runtime not found on window after script load')
        resolve(null)
      }
    }
    
    script.onerror = (error) => {
      console.error('Failed to load ONNX Runtime from CDN:', error)
      resolve(null)
    }
    
    document.head.appendChild(script)
  })
  
  return ortLoading
}

/**
 * Load the YOLO ONNX model
 */
export async function loadYoloModel(): Promise<OrtInferenceSession | null> {
  if (session) return session
  if (modelLoadFailed) return null
  if (sessionLoading) return sessionLoading
  
  console.log(`[YOLO] Loading trained HomeObjects model from: ${MODEL_PATH}`)
  
  sessionLoading = (async () => {
    try {
      // Load ONNX Runtime first
      const ortModule = await loadOnnxRuntime()
      if (!ortModule) {
        console.error('[YOLO] ONNX Runtime not available — cannot load model')
        modelLoadFailed = true
        return null
      }
      
      // Configure ONNX Runtime for browser
      // Use WebGL for GPU acceleration, fallback to WASM
      const options = {
        executionProviders: ['webgl', 'wasm'],
        graphOptimizationLevel: 'all',
      }
      
      session = await ortModule.InferenceSession.create(MODEL_PATH, options)
      console.log(`[YOLO] ✅ Model loaded successfully from: ${MODEL_PATH}`)
      console.log('[YOLO] Input names:', session.inputNames)
      console.log('[YOLO] Output names:', session.outputNames)
      
      return session
    } catch (error) {
      console.error(`[YOLO] ❌ Failed to load model from ${MODEL_PATH}:`, error)
      console.error('[YOLO] Make sure /public/models/homeobjects/best.onnx exists')
      modelLoadFailed = true
      return null
    } finally {
      sessionLoading = null
    }
  })()
  
  return sessionLoading
}

/**
 * Check if YOLO model is loaded
 */
export function isYoloModelLoaded(): boolean {
  return session !== null
}

/**
 * Check if YOLO model failed to load
 */
export function didYoloModelFail(): boolean {
  return modelLoadFailed
}

/**
 * Preprocess image for YOLO input
 * Converts ImageData to a Float32 tensor normalized to [0, 1]
 */
function preprocessImage(imageData: ImageData): { tensor: Float32Array; scale: number; padX: number; padY: number } {
  const { data, width, height } = imageData
  
  // Calculate scaling to fit in INPUT_SIZE while maintaining aspect ratio
  const scale = Math.min(INPUT_SIZE / width, INPUT_SIZE / height)
  const newWidth = Math.round(width * scale)
  const newHeight = Math.round(height * scale)
  
  // Calculate padding to center the image
  const padX = Math.floor((INPUT_SIZE - newWidth) / 2)
  const padY = Math.floor((INPUT_SIZE - newHeight) / 2)
  
  // Create canvas for resizing
  const canvas = document.createElement('canvas')
  canvas.width = INPUT_SIZE
  canvas.height = INPUT_SIZE
  const ctx = canvas.getContext('2d')!
  
  // Fill with gray (letterboxing)
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, INPUT_SIZE, INPUT_SIZE)
  
  // Create temp canvas with original image
  const tempCanvas = document.createElement('canvas')
  tempCanvas.width = width
  tempCanvas.height = height
  const tempCtx = tempCanvas.getContext('2d')!
  tempCtx.putImageData(imageData, 0, 0)
  
  // Draw resized image centered
  ctx.drawImage(tempCanvas, padX, padY, newWidth, newHeight)
  
  // Get resized image data
  const resizedData = ctx.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE)
  
  // Convert to CHW format (Channels, Height, Width) normalized to [0, 1]
  // YOLO expects RGB in CHW format
  const tensor = new Float32Array(3 * INPUT_SIZE * INPUT_SIZE)
  const pixels = resizedData.data
  
  for (let y = 0; y < INPUT_SIZE; y++) {
    for (let x = 0; x < INPUT_SIZE; x++) {
      const pixelIdx = (y * INPUT_SIZE + x) * 4
      const tensorIdx = y * INPUT_SIZE + x
      
      // Normalize to [0, 1] and arrange in CHW format
      tensor[0 * INPUT_SIZE * INPUT_SIZE + tensorIdx] = pixels[pixelIdx] / 255     // R
      tensor[1 * INPUT_SIZE * INPUT_SIZE + tensorIdx] = pixels[pixelIdx + 1] / 255 // G
      tensor[2 * INPUT_SIZE * INPUT_SIZE + tensorIdx] = pixels[pixelIdx + 2] / 255 // B
    }
  }
  
  return { tensor, scale, padX, padY }
}

/**
 * Parse YOLO output tensor to detections
 * YOLO outputs: [1, num_classes + 4, num_anchors] or [1, num_anchors, num_classes + 4]
 */
function parseYoloOutput(
  output: OrtTensor,
  imageWidth: number,
  imageHeight: number,
  scale: number,
  padX: number,
  padY: number,
  imageData: ImageData
): DetectionResult[] {
  const data = output.data as Float32Array
  const dims = output.dims
  
  console.log('YOLO output dims:', dims)
  
  const results: DetectionResult[] = []
  const numClasses = Object.keys(CLASS_MAP).length
  
  // Handle different YOLO output formats
  // YOLOv8 exports as [1, 4 + num_classes, num_predictions]
  // We need to transpose to [num_predictions, 4 + num_classes]
  
  let numPredictions: number
  let stride: number
  let isTransposed: boolean
  
  if (dims.length === 3) {
    if (dims[1] === 4 + numClasses || dims[1] === 5 + numClasses) {
      // Format: [1, 4+classes, predictions] - needs transpose
      numPredictions = dims[2] as number
      stride = dims[1] as number
      isTransposed = true
    } else {
      // Format: [1, predictions, 4+classes]
      numPredictions = dims[1] as number
      stride = dims[2] as number
      isTransposed = false
    }
  } else if (dims.length === 2) {
    numPredictions = dims[0] as number
    stride = dims[1] as number
    isTransposed = false
  } else {
    console.error('Unexpected YOLO output format:', dims)
    return []
  }
  
  console.log(`Parsing ${numPredictions} predictions, stride ${stride}, transposed: ${isTransposed}`)
  
  // Parse each prediction
  for (let i = 0; i < numPredictions; i++) {
    let x: number, y: number, w: number, h: number
    let classScores: number[] = []
    
    if (isTransposed) {
      // Data is arranged by feature, not by prediction
      // [x_all, y_all, w_all, h_all, class0_all, class1_all, ...]
      x = data[0 * numPredictions + i]
      y = data[1 * numPredictions + i]
      w = data[2 * numPredictions + i]
      h = data[3 * numPredictions + i]
      
      for (let c = 0; c < numClasses; c++) {
        classScores.push(data[(4 + c) * numPredictions + i])
      }
    } else {
      // Data is arranged by prediction
      const offset = i * stride
      x = data[offset]
      y = data[offset + 1]
      w = data[offset + 2]
      h = data[offset + 3]
      
      // Check if there's an objectness score (YOLOv5 style)
      if (stride > 4 + numClasses) {
        const objectness = data[offset + 4]
        for (let c = 0; c < numClasses; c++) {
          classScores.push(data[offset + 5 + c] * objectness)
        }
      } else {
        for (let c = 0; c < numClasses; c++) {
          classScores.push(data[offset + 4 + c])
        }
      }
    }
    
    // Find best class
    let maxScore = 0
    let maxClass = 0
    for (let c = 0; c < classScores.length; c++) {
      if (classScores[c] > maxScore) {
        maxScore = classScores[c]
        maxClass = c
      }
    }
    
    // Filter by confidence
    if (maxScore < CONFIDENCE_THRESHOLD) continue
    
    // Convert from YOLO format (center x, center y, width, height) to pixel coordinates
    // Remove letterbox padding and scale back to original image size
    const bboxX = (x - w / 2 - padX) / scale
    const bboxY = (y - h / 2 - padY) / scale
    const bboxW = w / scale
    const bboxH = h / scale
    
    // Validate bounds
    if (bboxX < -bboxW / 2 || bboxY < -bboxH / 2 || 
        bboxX > imageWidth + bboxW / 2 || bboxY > imageHeight + bboxH / 2) {
      continue
    }
    
    // Clamp to image bounds
    const clampedX = Math.max(0, bboxX)
    const clampedY = Math.max(0, bboxY)
    const clampedW = Math.min(bboxW, imageWidth - clampedX)
    const clampedH = Math.min(bboxH, imageHeight - clampedY)
    
    // Skip if too small
    if (clampedW < 10 || clampedH < 10) continue
    
    const elementType = CLASS_MAP[maxClass]
    if (!elementType) continue
    
    // Sample color from detection region
    const bbox = { x: clampedX, y: clampedY, width: clampedW, height: clampedH }
    const color = sampleDominantColor(imageData, bbox)
    
    results.push({
      type: elementType,
      boundingBox: bbox,
      confidence: maxScore,
      color,
    })
  }
  
  // Apply Non-Maximum Suppression
  return nonMaxSuppression(results, IOU_THRESHOLD)
}

/**
 * Non-Maximum Suppression to remove overlapping detections
 */
function nonMaxSuppression(detections: DetectionResult[], iouThreshold: number): DetectionResult[] {
  if (detections.length === 0) return []
  
  // Sort by confidence descending
  detections.sort((a, b) => b.confidence - a.confidence)
  
  const kept: DetectionResult[] = []
  const suppressed = new Set<number>()
  
  for (let i = 0; i < detections.length; i++) {
    if (suppressed.has(i)) continue
    
    kept.push(detections[i])
    
    for (let j = i + 1; j < detections.length; j++) {
      if (suppressed.has(j)) continue
      
      // Only suppress same-class detections
      if (detections[i].type !== detections[j].type) continue
      
      const iou = calculateIoU(detections[i].boundingBox, detections[j].boundingBox)
      if (iou > iouThreshold) {
        suppressed.add(j)
      }
    }
  }
  
  return kept
}

/**
 * Calculate Intersection over Union
 */
function calculateIoU(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }
): number {
  const xOverlap = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x))
  const yOverlap = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
  const intersection = xOverlap * yOverlap
  const union = a.width * a.height + b.width * b.height - intersection
  return union > 0 ? intersection / union : 0
}

/**
 * Run YOLO detection on an image
 */
export async function detectWithYolo(imageData: ImageData): Promise<DetectionResult[]> {
  const yoloSession = await loadYoloModel()
  
  if (!yoloSession || !ort) {
    console.log('YOLO model not available, returning empty results')
    return []
  }
  
  try {
    // Preprocess image
    const { tensor, scale, padX, padY } = preprocessImage(imageData)
    
    // Create input tensor using the dynamically loaded ort module
    const inputTensor = new ort.Tensor('float32', tensor, [1, 3, INPUT_SIZE, INPUT_SIZE])
    
    // Get input name (usually 'images' for YOLO)
    const inputName = yoloSession.inputNames[0]
    const feeds: Record<string, OrtTensor> = { [inputName]: inputTensor }
    
    // Run inference
    console.log('Running YOLO inference...')
    const startTime = performance.now()
    const results = await yoloSession.run(feeds)
    const inferenceTime = performance.now() - startTime
    console.log(`YOLO inference completed in ${inferenceTime.toFixed(2)}ms`)
    
    // Get output (usually 'output0' for YOLOv8)
    const outputName = yoloSession.outputNames[0]
    const output = results[outputName]
    
    // Parse detections
    const detections = parseYoloOutput(
      output as OrtTensor,
      imageData.width,
      imageData.height,
      scale,
      padX,
      padY,
      imageData
    )
    
    console.log(`YOLO detected ${detections.length} objects:`, 
      detections.map(d => `${d.type} (${(d.confidence * 100).toFixed(1)}%)`))
    
    return detections
  } catch (error) {
    console.error('YOLO inference error:', error)
    return []
  }
}
