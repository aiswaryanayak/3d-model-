'use client'

import { useReducer, useCallback, useMemo } from 'react'
import {
  Wall,
  RoomElement,
  RoomState,
  ElementType,
  HistoryState,
  createElement,
  createWall,
  generateId,
  DEFAULT_ELEMENT_SIZES,
  Vector3,
} from '@/types/room'

// Action types
type RoomAction =
  | { type: 'ADD_WALL'; payload: Omit<Wall, 'id'> }
  | { type: 'UPDATE_WALL'; payload: { id: string; updates: Partial<Wall> } }
  | { type: 'REMOVE_WALL'; payload: string }
  | { type: 'ADD_ELEMENT'; payload: Omit<RoomElement, 'id'> }
  | { type: 'UPDATE_ELEMENT'; payload: { id: string; updates: Partial<RoomElement> } }
  | { type: 'REMOVE_ELEMENT'; payload: string }
  | { type: 'SELECT_WALL'; payload: string | null }
  | { type: 'SELECT_ELEMENT'; payload: string | null }
  | { type: 'SET_EDIT_MODE'; payload: RoomState['editMode'] }
  | { type: 'SET_ADD_ELEMENT_TYPE'; payload: ElementType | null }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'RESET' }
  | { type: 'LOAD_STATE'; payload: { walls: Wall[]; elements: RoomElement[] } }

interface RoomReducerState extends RoomState {
  history: HistoryState[]
  historyIndex: number
}

const MAX_HISTORY = 20

const initialState: RoomReducerState = {
  walls: [],
  elements: [],
  selectedWallId: null,
  selectedElementId: null,
  editMode: 'view',
  addElementType: null,
  roomScale: 100, // pixels per meter (default)
  ceilingHeight: 2.8,
  isComplete: false,
  history: [],
  historyIndex: -1,
}

function saveToHistory(state: RoomReducerState): RoomReducerState {
  const newHistory = state.history.slice(0, state.historyIndex + 1)
  newHistory.push({
    walls: JSON.parse(JSON.stringify(state.walls)),
    elements: JSON.parse(JSON.stringify(state.elements)),
  })

  // Limit history size
  if (newHistory.length > MAX_HISTORY) {
    newHistory.shift()
  }

  return {
    ...state,
    history: newHistory,
    historyIndex: newHistory.length - 1,
  }
}

function roomReducer(state: RoomReducerState, action: RoomAction): RoomReducerState {
  switch (action.type) {
    case 'ADD_WALL': {
      const newWall: Wall = {
        ...action.payload,
        id: generateId(),
      }
      const newState = {
        ...state,
        walls: [...state.walls, newWall],
      }
      return saveToHistory(newState)
    }

    case 'UPDATE_WALL': {
      const newState = {
        ...state,
        walls: state.walls.map(wall =>
          wall.id === action.payload.id
            ? { ...wall, ...action.payload.updates }
            : wall
        ),
      }
      return saveToHistory(newState)
    }

    case 'REMOVE_WALL': {
      const newState = {
        ...state,
        walls: state.walls.filter(wall => wall.id !== action.payload),
        elements: state.elements.filter(el => el.wallId !== action.payload),
        selectedWallId: state.selectedWallId === action.payload ? null : state.selectedWallId,
      }
      return saveToHistory(newState)
    }

    case 'ADD_ELEMENT': {
      const newElement: RoomElement = {
        ...action.payload,
        id: generateId(),
      }
      const newState = {
        ...state,
        elements: [...state.elements, newElement],
        selectedElementId: newElement.id,
        editMode: 'select' as const,
      }
      return saveToHistory(newState)
    }

    case 'UPDATE_ELEMENT': {
      const newState = {
        ...state,
        elements: state.elements.map(el =>
          el.id === action.payload.id
            ? { ...el, ...action.payload.updates }
            : el
        ),
      }
      return saveToHistory(newState)
    }

    case 'REMOVE_ELEMENT': {
      const newState = {
        ...state,
        elements: state.elements.filter(el => el.id !== action.payload),
        selectedElementId: state.selectedElementId === action.payload ? null : state.selectedElementId,
      }
      return saveToHistory(newState)
    }

    case 'SELECT_WALL':
      return {
        ...state,
        selectedWallId: action.payload,
        selectedElementId: null,
        editMode: action.payload ? 'select' : 'view',
      }

    case 'SELECT_ELEMENT':
      return {
        ...state,
        selectedElementId: action.payload,
        editMode: action.payload ? 'select' : state.editMode,
      }

    case 'SET_EDIT_MODE':
      return {
        ...state,
        editMode: action.payload,
        addElementType: action.payload !== 'add' ? null : state.addElementType,
      }

    case 'SET_ADD_ELEMENT_TYPE':
      return {
        ...state,
        addElementType: action.payload,
        editMode: action.payload ? 'add' : 'select',
      }

    case 'UNDO': {
      if (state.historyIndex <= 0) return state
      const prevHistory = state.history[state.historyIndex - 1]
      return {
        ...state,
        walls: JSON.parse(JSON.stringify(prevHistory.walls)),
        elements: JSON.parse(JSON.stringify(prevHistory.elements)),
        historyIndex: state.historyIndex - 1,
      }
    }

    case 'REDO': {
      if (state.historyIndex >= state.history.length - 1) return state
      const nextHistory = state.history[state.historyIndex + 1]
      return {
        ...state,
        walls: JSON.parse(JSON.stringify(nextHistory.walls)),
        elements: JSON.parse(JSON.stringify(nextHistory.elements)),
        historyIndex: state.historyIndex + 1,
      }
    }

    case 'RESET':
      return { ...initialState }

    case 'LOAD_STATE':
      return saveToHistory({
        ...state,
        walls: action.payload.walls,
        elements: action.payload.elements,
        isComplete: action.payload.walls.length >= 4,
      })

    default:
      return state
  }
}

export function useRoomState() {
  const [state, dispatch] = useReducer(roomReducer, initialState)

  // Wall actions
  const addWall = useCallback((wall: Omit<Wall, 'id'>) => {
    dispatch({ type: 'ADD_WALL', payload: wall })
  }, [])

  const updateWall = useCallback((id: string, updates: Partial<Wall>) => {
    dispatch({ type: 'UPDATE_WALL', payload: { id, updates } })
  }, [])

  const removeWall = useCallback((id: string) => {
    dispatch({ type: 'REMOVE_WALL', payload: id })
  }, [])

  // Element actions
  const addElement = useCallback((
    type: ElementType,
    wallId: string,
    relativeX: number,
    relativeY: number,
    color: string = '#808080',
    detectionMethod: 'auto' | 'manual' = 'manual',
    confidence: number = 1.0,
    needsReview: boolean = false
  ) => {
    const defaultSize = DEFAULT_ELEMENT_SIZES[type]
    dispatch({
      type: 'ADD_ELEMENT',
      payload: {
        type,
        wallId,
        relativeX,
        relativeY,
        width: defaultSize.width,
        height: defaultSize.height,
        confidence,
        detectionMethod,
        needsReview,
        color,
      },
    })
  }, [])

  const updateElement = useCallback((id: string, updates: Partial<RoomElement>) => {
    dispatch({ type: 'UPDATE_ELEMENT', payload: { id, updates } })
  }, [])

  const removeElement = useCallback((id: string) => {
    dispatch({ type: 'REMOVE_ELEMENT', payload: id })
  }, [])

  // Selection actions
  const selectWall = useCallback((id: string | null) => {
    dispatch({ type: 'SELECT_WALL', payload: id })
  }, [])

  const selectElement = useCallback((id: string | null) => {
    dispatch({ type: 'SELECT_ELEMENT', payload: id })
  }, [])

  // Edit mode actions
  const setEditMode = useCallback((mode: RoomState['editMode']) => {
    dispatch({ type: 'SET_EDIT_MODE', payload: mode })
  }, [])

  const setAddElementType = useCallback((type: ElementType | null) => {
    dispatch({ type: 'SET_ADD_ELEMENT_TYPE', payload: type })
  }, [])

  // History actions
  const undo = useCallback(() => {
    dispatch({ type: 'UNDO' })
  }, [])

  const redo = useCallback(() => {
    dispatch({ type: 'REDO' })
  }, [])

  const reset = useCallback(() => {
    dispatch({ type: 'RESET' })
  }, [])

  const loadState = useCallback((walls: Wall[], elements: RoomElement[]) => {
    dispatch({ type: 'LOAD_STATE', payload: { walls, elements } })
  }, [])

  // Computed values
  const selectedWall = useMemo(() => 
    state.walls.find(w => w.id === state.selectedWallId) || null,
    [state.walls, state.selectedWallId]
  )

  const selectedElement = useMemo(() =>
    state.elements.find(e => e.id === state.selectedElementId) || null,
    [state.elements, state.selectedElementId]
  )

  const elementsOnSelectedWall = useMemo(() =>
    state.selectedWallId
      ? state.elements.filter(e => e.wallId === state.selectedWallId)
      : [],
    [state.elements, state.selectedWallId]
  )

  const canUndo = state.historyIndex > 0
  const canRedo = state.historyIndex < state.history.length - 1

  return {
    // State
    walls: state.walls,
    elements: state.elements,
    selectedWallId: state.selectedWallId,
    selectedElementId: state.selectedElementId,
    editMode: state.editMode,
    addElementType: state.addElementType,
    isComplete: state.isComplete,

    // Computed
    selectedWall,
    selectedElement,
    elementsOnSelectedWall,
    canUndo,
    canRedo,

    // Actions
    addWall,
    updateWall,
    removeWall,
    addElement,
    updateElement,
    removeElement,
    selectWall,
    selectElement,
    setEditMode,
    setAddElementType,
    undo,
    redo,
    reset,
    loadState,
  }
}

export type RoomStateHook = ReturnType<typeof useRoomState>
