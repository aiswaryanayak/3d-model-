// Core type definitions for the 3D room model

// Element types supported by the scanner
// YOLO-detected: door, window, table, tv, wardrobe, photoFrame
// Heuristic-detected: switch, outlet, hanging
export type ElementType = 
  | 'door' 
  | 'window' 
  | 'table' 
  | 'tv' 
  | 'wardrobe' 
  | 'photoFrame'
  | 'switch' 
  | 'outlet'
  | 'hanging'

export interface Vector3 {
  x: number
  y: number
  z: number
}

export interface Wall {
  id: string
  // Dimensions in meters
  width: number
  height: number
  thickness: number
  // Position and rotation in 3D space
  position: Vector3
  rotation: number // radians around Y axis
  // Visual properties
  color: string
  // Metadata
  captureIndex: number // order in which wall was captured
  confidence: number // detection confidence 0-1
}

export interface RoomElement {
  id: string
  type: ElementType
  wallId: string
  
  // Position relative to wall (0-1 range)
  // (0,0) = bottom-left of wall, (1,1) = top-right
  relativeX: number
  relativeY: number
  
  // Size in meters
  width: number
  height: number
  
  // Detection metadata
  confidence: number // 0-1
  detectionMethod: 'auto' | 'manual'
  needsReview: boolean // true if low confidence detection
  
  // Visual properties
  color: string
  frameColor?: string // for doors/windows
  
  // State
  isSelected?: boolean
}

export interface DetectionResult {
  type: ElementType
  boundingBox: {
    x: number // pixel x in frame
    y: number // pixel y in frame
    width: number // pixel width
    height: number // pixel height
  }
  confidence: number
  color: string
  needsReview?: boolean // Set by validator for low-confidence detections
}

export interface RoomState {
  walls: Wall[]
  elements: RoomElement[]
  
  // Selection state
  selectedWallId: string | null
  selectedElementId: string | null
  
  // Edit mode
  editMode: 'view' | 'select' | 'add' | 'transform'
  addElementType: ElementType | null
  
  // Room metadata
  roomScale: number // pixels per meter (calculated from reference)
  ceilingHeight: number // meters
  isComplete: boolean
}

export interface HistoryState {
  walls: Wall[]
  elements: RoomElement[]
}

// Default element dimensions (in meters)
export const DEFAULT_ELEMENT_SIZES: Record<ElementType, { width: number; height: number }> = {
  door: { width: 0.9, height: 2.1 },
  window: { width: 1.2, height: 1.0 },
  table: { width: 1.2, height: 0.75 },
  tv: { width: 1.1, height: 0.65 },
  wardrobe: { width: 1.5, height: 2.2 },
  photoFrame: { width: 0.4, height: 0.5 },
  switch: { width: 0.08, height: 0.12 },
  outlet: { width: 0.08, height: 0.08 },
  hanging: { width: 0.3, height: 0.4 },
}

// Detection heuristics
export const DETECTION_RULES: Record<ElementType, {
  aspectRatioMin: number
  aspectRatioMax: number
  relativeHeightMin: number // position from floor (0-1)
  relativeHeightMax: number
  minAreaPercent: number // minimum % of wall area
  maxAreaPercent: number // maximum % of wall area
  touchesFloor?: boolean
  touchesCeiling?: boolean
  isFloorObject?: boolean // sits on floor (table, wardrobe)
}> = {
  door: {
    aspectRatioMin: 2.0,
    aspectRatioMax: 3.5,
    relativeHeightMin: 0,
    relativeHeightMax: 0.1,
    minAreaPercent: 8,
    maxAreaPercent: 25,
    touchesFloor: true,
  },
  window: {
    aspectRatioMin: 0.5,
    aspectRatioMax: 2.5,
    relativeHeightMin: 0.25,
    relativeHeightMax: 0.6,
    minAreaPercent: 4,
    maxAreaPercent: 30,
  },
  table: {
    aspectRatioMin: 0.3,
    aspectRatioMax: 2.0,
    relativeHeightMin: 0,
    relativeHeightMax: 0.35,
    minAreaPercent: 3,
    maxAreaPercent: 20,
    isFloorObject: true,
  },
  tv: {
    aspectRatioMin: 1.2,
    aspectRatioMax: 2.5,
    relativeHeightMin: 0.3,
    relativeHeightMax: 0.7,
    minAreaPercent: 2,
    maxAreaPercent: 15,
  },
  wardrobe: {
    aspectRatioMin: 0.8,
    aspectRatioMax: 2.0,
    relativeHeightMin: 0,
    relativeHeightMax: 0.15,
    minAreaPercent: 10,
    maxAreaPercent: 40,
    touchesFloor: true,
  },
  photoFrame: {
    aspectRatioMin: 0.6,
    aspectRatioMax: 1.6,
    relativeHeightMin: 0.4,
    relativeHeightMax: 0.8,
    minAreaPercent: 0.3,
    maxAreaPercent: 5,
  },
  switch: {
    aspectRatioMin: 0.6,
    aspectRatioMax: 1.6,
    relativeHeightMin: 0.35,
    relativeHeightMax: 0.55,
    minAreaPercent: 0.1,
    maxAreaPercent: 2,
  },
  outlet: {
    aspectRatioMin: 0.6,
    aspectRatioMax: 1.6,
    relativeHeightMin: 0.05,
    relativeHeightMax: 0.2,
    minAreaPercent: 0.1,
    maxAreaPercent: 2,
  },
  hanging: {
    aspectRatioMin: 0.5,
    aspectRatioMax: 2.0,
    relativeHeightMin: 0.5,
    relativeHeightMax: 0.9,
    minAreaPercent: 0.2,
    maxAreaPercent: 8,
  },
}

// Helper to generate unique IDs
export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}

// Helper to create a new wall
export function createWall(
  index: number,
  width: number,
  height: number,
  position: Vector3,
  rotation: number,
  color: string
): Wall {
  return {
    id: generateId(),
    width,
    height,
    thickness: 0.1,
    position,
    rotation,
    color,
    captureIndex: index,
    confidence: 1.0,
  }
}

// Helper to create a new element
export function createElement(
  type: ElementType,
  wallId: string,
  relativeX: number,
  relativeY: number,
  color: string,
  detectionMethod: 'auto' | 'manual' = 'manual',
  confidence: number = 1.0,
  needsReview: boolean = false
): RoomElement {
  const defaultSize = DEFAULT_ELEMENT_SIZES[type]
  return {
    id: generateId(),
    type,
    wallId,
    relativeX,
    relativeY,
    width: defaultSize.width,
    height: defaultSize.height,
    confidence,
    detectionMethod,
    color,
    needsReview,
  }
}
