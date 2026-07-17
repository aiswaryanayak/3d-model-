'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { RoomStateHook } from '@/hooks/useRoomState'
import { ElementType, DEFAULT_ELEMENT_SIZES } from '@/types/room'

interface EditToolbarProps {
  roomState: RoomStateHook
  onClose: () => void
}

const ELEMENT_ICONS: Record<ElementType, string> = {
  door: '🚪',
  window: '🪟',
  table: '🪑',
  tv: '📺',
  wardrobe: '🗄️',
  photoFrame: '🖼️',
  switch: '🔘',
  outlet: '🔌',
  hanging: '🖼️',
}

const ELEMENT_LABELS: Record<ElementType, string> = {
  door: 'Door',
  window: 'Window',
  table: 'Table',
  tv: 'TV',
  wardrobe: 'Wardrobe',
  photoFrame: 'Photo Frame',
  switch: 'Switch',
  outlet: 'Outlet',
  hanging: 'Hanging',
}

export default function EditToolbar({ roomState, onClose }: EditToolbarProps) {
  const {
    selectedWall,
    selectedElement,
    elementsOnSelectedWall,
    editMode,
    addElementType,
    selectElement,
    updateElement,
    removeElement,
    setAddElementType,
    setEditMode,
    undo,
    redo,
    canUndo,
    canRedo,
  } = roomState

  const isOpen = selectedWall !== null || selectedElement !== null

  const handleAddElement = (type: ElementType) => {
    setAddElementType(type)
  }

  const handleDeleteElement = () => {
    if (selectedElement) {
      removeElement(selectedElement.id)
    }
  }

  const handlePositionChange = (axis: 'x' | 'y', value: number) => {
    if (selectedElement) {
      updateElement(selectedElement.id, {
        [axis === 'x' ? 'relativeX' : 'relativeY']: value,
      })
    }
  }

  const handleSizeChange = (dimension: 'width' | 'height', value: number) => {
    if (selectedElement) {
      updateElement(selectedElement.id, { [dimension]: value })
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="absolute bottom-0 left-0 right-0 z-30 bg-bg-mid/95 backdrop-blur-xl border-t border-border-subtle rounded-t-3xl"
        >
          {/* Handle */}
          <div className="flex justify-center pt-3 pb-2">
            <div className="w-12 h-1 rounded-full bg-text-tertiary/30" />
          </div>

          <div className="px-4 pb-6 max-h-[50vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                {selectedWall && (
                  <>
                    <div 
                      className="w-4 h-4 rounded-full" 
                      style={{ backgroundColor: selectedWall.color }}
                    />
                    <span className="text-text-primary font-medium">
                      Wall {selectedWall.captureIndex + 1}
                    </span>
                  </>
                )}
                {selectedElement && (
                  <span className="text-text-primary font-medium">
                    {ELEMENT_ICONS[selectedElement.type]} {ELEMENT_LABELS[selectedElement.type]}
                    <span className="ml-2 text-xs text-text-secondary">
                      ({Math.round(selectedElement.confidence * 100)}%)
                    </span>
                  </span>
                )}
              </div>
              
              {/* Undo/Redo */}
              <div className="flex items-center gap-2">
                <button
                  onClick={undo}
                  disabled={!canUndo}
                  className="p-2 rounded-lg hover:bg-white/5 disabled:opacity-30 transition-colors"
                >
                  <svg className="w-5 h-5 text-text-secondary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                  </svg>
                </button>
                <button
                  onClick={redo}
                  disabled={!canRedo}
                  className="p-2 rounded-lg hover:bg-white/5 disabled:opacity-30 transition-colors"
                >
                  <svg className="w-5 h-5 text-text-secondary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 10h-10a8 8 0 00-8 8v2M21 10l-6 6m6-6l-6-6" />
                  </svg>
                </button>
                <button
                  onClick={onClose}
                  className="p-2 rounded-lg hover:bg-white/5 transition-colors"
                >
                  <svg className="w-5 h-5 text-text-secondary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Selected Element Controls */}
            {selectedElement && (
              <div className="space-y-4 mb-6">
                {/* Position Controls */}
                <div className="space-y-2">
                  <label className="text-xs text-text-secondary uppercase tracking-wider">Position</label>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between text-xs text-text-tertiary mb-1">
                        <span>Horizontal</span>
                        <span>{Math.round(selectedElement.relativeX * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0.05"
                        max="0.95"
                        step="0.01"
                        value={selectedElement.relativeX}
                        onChange={(e) => handlePositionChange('x', parseFloat(e.target.value))}
                        className="w-full accent-accent-indigo"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-xs text-text-tertiary mb-1">
                        <span>Vertical</span>
                        <span>{Math.round(selectedElement.relativeY * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0.05"
                        max="0.95"
                        step="0.01"
                        value={selectedElement.relativeY}
                        onChange={(e) => handlePositionChange('y', parseFloat(e.target.value))}
                        className="w-full accent-accent-indigo"
                      />
                    </div>
                  </div>
                </div>

                {/* Size Controls */}
                <div className="space-y-2">
                  <label className="text-xs text-text-secondary uppercase tracking-wider">Size (meters)</label>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between text-xs text-text-tertiary mb-1">
                        <span>Width</span>
                        <span>{selectedElement.width.toFixed(2)}m</span>
                      </div>
                      <input
                        type="range"
                        min="0.05"
                        max="3"
                        step="0.05"
                        value={selectedElement.width}
                        onChange={(e) => handleSizeChange('width', parseFloat(e.target.value))}
                        className="w-full accent-accent-indigo"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-xs text-text-tertiary mb-1">
                        <span>Height</span>
                        <span>{selectedElement.height.toFixed(2)}m</span>
                      </div>
                      <input
                        type="range"
                        min="0.05"
                        max="3"
                        step="0.05"
                        value={selectedElement.height}
                        onChange={(e) => handleSizeChange('height', parseFloat(e.target.value))}
                        className="w-full accent-accent-indigo"
                      />
                    </div>
                  </div>
                </div>

                {/* Delete Button */}
                <button
                  onClick={handleDeleteElement}
                  className="w-full py-2.5 rounded-xl bg-red-500/20 text-red-400 text-sm font-medium hover:bg-red-500/30 transition-colors"
                >
                  Delete Element
                </button>
              </div>
            )}

            {/* Elements on Wall (when wall selected but no element) */}
            {selectedWall && !selectedElement && (
              <>
                {elementsOnSelectedWall.length > 0 && (
                  <div className="mb-4">
                    <label className="text-xs text-text-secondary uppercase tracking-wider mb-2 block">
                      Elements on this wall
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {elementsOnSelectedWall.map((element) => (
                        <button
                          key={element.id}
                          onClick={() => selectElement(element.id)}
                          className="flex items-center gap-2 px-3 py-2 rounded-xl glass hover:bg-white/10 transition-colors"
                        >
                          <span>{ELEMENT_ICONS[element.type]}</span>
                          <span className="text-sm text-text-primary">{ELEMENT_LABELS[element.type]}</span>
                          <span className={`text-xs px-1.5 py-0.5 rounded-full ${
                            element.confidence >= 0.7 
                              ? 'bg-green-500/20 text-green-400' 
                              : element.confidence >= 0.4 
                                ? 'bg-yellow-500/20 text-yellow-400'
                                : 'bg-red-500/20 text-red-400'
                          }`}>
                            {Math.round(element.confidence * 100)}%
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Add Element */}
                <div>
                  <label className="text-xs text-text-secondary uppercase tracking-wider mb-2 block">
                    Add element to wall
                  </label>
                  <div className="grid grid-cols-5 gap-2">
                    {(Object.keys(ELEMENT_ICONS) as ElementType[]).map((type) => (
                      <button
                        key={type}
                        onClick={() => handleAddElement(type)}
                        className={`flex flex-col items-center gap-1 p-3 rounded-xl transition-colors ${
                          addElementType === type
                            ? 'bg-accent-indigo text-white'
                            : 'glass hover:bg-white/10 text-text-primary'
                        }`}
                      >
                        <span className="text-xl">{ELEMENT_ICONS[type]}</span>
                        <span className="text-xs">{ELEMENT_LABELS[type]}</span>
                      </button>
                    ))}
                  </div>
                  {addElementType && (
                    <p className="mt-3 text-xs text-text-secondary text-center">
                      Tap on the wall in the 3D view to place the {ELEMENT_LABELS[addElementType]}
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
