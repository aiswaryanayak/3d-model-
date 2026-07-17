'use client'

import { useRef, useEffect, useState, useCallback } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Wall, RoomElement } from '@/types/room'
import { RoomStateHook } from '@/hooks/useRoomState'

interface ModelPanelProps {
  isActive: boolean
  roomState: RoomStateHook
}

export default function ModelPanel({ isActive, roomState }: ModelPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const animationRef = useRef<number>(0)
  const raycasterRef = useRef<THREE.Raycaster>(new THREE.Raycaster())
  const mouseRef = useRef<THREE.Vector2>(new THREE.Vector2())
  
  const wallMeshesRef = useRef<Map<string, THREE.Mesh>>(new Map())
  const elementMeshesRef = useRef<Map<string, THREE.Mesh>>(new Map())
  
  const [isLoaded, setIsLoaded] = useState(false)

  const {
    walls,
    elements,
    selectedWallId,
    selectedElementId,
    editMode,
    addElementType,
    selectWall,
    selectElement,
    addElement,
  } = roomState

  // No demo walls - 3D model only from scan data
  const hasScannedData = walls.length > 0

  // Initialize Three.js scene
  useEffect(() => {
    if (!containerRef.current || !isActive) return

    const container = containerRef.current
    const width = container.clientWidth
    const height = container.clientHeight

    // Scene
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#12121a')
    sceneRef.current = scene

    // Camera
    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 100)
    camera.position.set(5, 4, 5)
    cameraRef.current = camera

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    container.appendChild(renderer.domElement)
    rendererRef.current = renderer

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.05
    controls.minDistance = 3
    controls.maxDistance = 15
    controls.maxPolarAngle = Math.PI / 2 + 0.3
    controlsRef.current = controls

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5)
    scene.add(ambientLight)

    const directionalLight = new THREE.DirectionalLight(0xffffff, 1)
    directionalLight.position.set(5, 10, 5)
    directionalLight.castShadow = true
    directionalLight.shadow.mapSize.width = 2048
    directionalLight.shadow.mapSize.height = 2048
    scene.add(directionalLight)

    // Floor - size will be updated when walls are added
    const floorGeometry = new THREE.PlaneGeometry(1, 1)
    const floorMaterial = new THREE.MeshStandardMaterial({ color: '#3f3f46', roughness: 0.8 })
    const floor = new THREE.Mesh(floorGeometry, floorMaterial)
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    floor.name = 'floor'
    floor.userData.isFloor = true
    scene.add(floor)

    // Grid helper - will be updated when walls are added
    const gridHelper = new THREE.GridHelper(10, 20, 0x333333, 0x222222)
    gridHelper.position.y = -0.01
    gridHelper.name = 'grid'
    scene.add(gridHelper)

    setIsLoaded(true)

    // Animation loop
    const animate = () => {
      animationRef.current = requestAnimationFrame(animate)
      controls.update()
      renderer.render(scene, camera)
    }
    animate()

    // Handle resize
    const handleResize = () => {
      if (!containerRef.current) return
      const newWidth = containerRef.current.clientWidth
      const newHeight = containerRef.current.clientHeight
      camera.aspect = newWidth / newHeight
      camera.updateProjectionMatrix()
      renderer.setSize(newWidth, newHeight)
    }
    window.addEventListener('resize', handleResize)

    // Cleanup
    return () => {
      window.removeEventListener('resize', handleResize)
      cancelAnimationFrame(animationRef.current)
      controls.dispose()
      renderer.dispose()
      wallMeshesRef.current.clear()
      elementMeshesRef.current.clear()
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [isActive])

  // Update wall meshes when walls change
  useEffect(() => {
    if (!sceneRef.current || !isLoaded) return
    const scene = sceneRef.current

    // Remove old wall meshes not in current walls
    wallMeshesRef.current.forEach((mesh, id) => {
      if (!walls.find(w => w.id === id)) {
        scene.remove(mesh)
        mesh.geometry.dispose()
        ;(mesh.material as THREE.Material).dispose()
        wallMeshesRef.current.delete(id)
      }
    })

    // Calculate room bounds from walls to size floor correctly
    if (walls.length > 0) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
      walls.forEach(wall => {
        const halfWidth = wall.width / 2
        // Account for wall rotation
        const cos = Math.cos(wall.rotation)
        const sin = Math.sin(wall.rotation)
        const corners = [
          { x: wall.position.x + halfWidth * cos, z: wall.position.z + halfWidth * sin },
          { x: wall.position.x - halfWidth * cos, z: wall.position.z - halfWidth * sin },
        ]
        corners.forEach(c => {
          minX = Math.min(minX, c.x)
          maxX = Math.max(maxX, c.x)
          minZ = Math.min(minZ, c.z)
          maxZ = Math.max(maxZ, c.z)
        })
      })
      
      // Update floor size
      const floor = scene.getObjectByName('floor') as THREE.Mesh
      if (floor) {
        const floorWidth = maxX - minX + 0.5
        const floorDepth = maxZ - minZ + 0.5
        floor.geometry.dispose()
        floor.geometry = new THREE.PlaneGeometry(floorWidth, floorDepth)
        floor.position.set((minX + maxX) / 2, 0, (minZ + maxZ) / 2)
      }
    }

    // Add/update wall meshes
    walls.forEach((wall, index) => {
      let mesh = wallMeshesRef.current.get(wall.id)

      if (!mesh) {
        const geometry = new THREE.BoxGeometry(wall.width, wall.height, wall.thickness)
        const material = new THREE.MeshStandardMaterial({ color: wall.color, roughness: 0.7 })
        mesh = new THREE.Mesh(geometry, material)
        mesh.castShadow = true
        mesh.receiveShadow = true
        mesh.userData.wallId = wall.id
        mesh.userData.type = 'wall'
        mesh.userData.wallNumber = (wall.captureIndex ?? index) + 1 // Store wall number for label
        scene.add(mesh)
        wallMeshesRef.current.set(wall.id, mesh)
        
        // Add wall label as a sprite
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')!
        canvas.width = 128
        canvas.height = 64
        ctx.fillStyle = 'rgba(99, 102, 241, 0.85)'
        ctx.roundRect(0, 0, 128, 64, 8)
        ctx.fill()
        ctx.fillStyle = 'white'
        ctx.font = 'bold 28px system-ui'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(`Wall ${mesh.userData.wallNumber}`, 64, 32)
        
        const texture = new THREE.CanvasTexture(canvas)
        const spriteMaterial = new THREE.SpriteMaterial({ map: texture, transparent: true })
        const sprite = new THREE.Sprite(spriteMaterial)
        sprite.scale.set(0.8, 0.4, 1)
        sprite.position.y = wall.height + 0.3 // Above the wall
        sprite.userData.isLabel = true
        mesh.add(sprite)
      }

      mesh.position.set(wall.position.x, wall.position.y, wall.position.z)
      mesh.rotation.y = wall.rotation

      // Selection highlight
      const material = mesh.material as THREE.MeshStandardMaterial
      if (wall.id === selectedWallId) {
        material.emissive = new THREE.Color('#6366f1')
        material.emissiveIntensity = 0.3
      } else {
        material.emissive = new THREE.Color('#000000')
        material.emissiveIntensity = 0
      }
    })
  }, [walls, selectedWallId, isLoaded])

  // Update element meshes when elements change
  useEffect(() => {
    if (!sceneRef.current || !isLoaded) return
    const scene = sceneRef.current

    // Remove old element meshes
    elementMeshesRef.current.forEach((mesh, id) => {
      if (!elements.find(e => e.id === id)) {
        scene.remove(mesh)
        mesh.geometry.dispose()
        ;(mesh.material as THREE.Material).dispose()
        elementMeshesRef.current.delete(id)
      }
    })

    // Add/update element meshes
    elements.forEach(element => {
      const wall = walls.find(w => w.id === element.wallId)
      if (!wall) return

      let mesh = elementMeshesRef.current.get(element.id)

      // Element depth - doors and windows protrude through wall, others sit on surface
      const isDoorOrWindow = element.type === 'door' || element.type === 'window'
      const elementDepth = isDoorOrWindow 
        ? wall.thickness + 0.04 // Protrude through wall so visible from both sides
        : 0.03 // Small items sit on surface with slight depth

      if (!mesh) {
        // Create geometry - doors/windows get frame effect
        const geometry = new THREE.BoxGeometry(element.width, element.height, elementDepth)
        
        // Create material based on element type
        let material: THREE.MeshStandardMaterial
        
        if (element.type === 'window') {
          // Glass material with frame color hint
          material = new THREE.MeshStandardMaterial({
            color: '#B0E0E6', // Light blue glass
            roughness: 0.05,
            metalness: 0.1,
            transparent: true,
            opacity: 0.6,
            side: THREE.DoubleSide,
          })
        } else if (element.type === 'door') {
          // Solid door with wood-like appearance
          material = new THREE.MeshStandardMaterial({
            color: element.color || '#6B4423', // Dark wood brown
            roughness: 0.7,
            metalness: 0.05,
            side: THREE.DoubleSide,
          })
        } else if (element.type === 'switch' || element.type === 'outlet') {
          // Small electrical elements - white/cream
          material = new THREE.MeshStandardMaterial({
            color: '#F5F5F0',
            roughness: 0.3,
          })
        } else if (element.type === 'tv') {
          // TV - dark screen with slight reflection
          material = new THREE.MeshStandardMaterial({
            color: '#1a1a1a', // Almost black screen
            roughness: 0.1,
            metalness: 0.3,
          })
        } else if (element.type === 'table') {
          // Table - wood-like
          material = new THREE.MeshStandardMaterial({
            color: element.color || '#8B4513', // Saddle brown
            roughness: 0.6,
            metalness: 0.05,
          })
        } else if (element.type === 'wardrobe') {
          // Wardrobe - wood/furniture material
          material = new THREE.MeshStandardMaterial({
            color: element.color || '#5D4037', // Brown wood
            roughness: 0.65,
            metalness: 0.05,
          })
        } else if (element.type === 'photoFrame') {
          // Photo frame - dark frame with lighter center
          material = new THREE.MeshStandardMaterial({
            color: element.color || '#2C2C2C', // Dark frame
            roughness: 0.4,
            metalness: 0.1,
          })
        } else if (element.type === 'hanging') {
          // Hanging element (clock, art, etc.)
          material = new THREE.MeshStandardMaterial({
            color: element.color || '#4A4A4A',
            roughness: 0.5,
            metalness: 0.15,
          })
        } else {
          // Fallback for any other elements
          material = new THREE.MeshStandardMaterial({
            color: element.color || '#808080',
            roughness: 0.8,
          })
        }
        
        mesh = new THREE.Mesh(geometry, material)
        mesh.castShadow = true
        mesh.receiveShadow = true
        mesh.userData.elementId = element.id
        mesh.userData.type = 'element'
        mesh.userData.needsReview = element.needsReview
        scene.add(mesh)
        elementMeshesRef.current.set(element.id, mesh)
        
        // Add frame for doors and windows
        if (isDoorOrWindow) {
          const frameThickness = 0.05
          const frameDepth = elementDepth + 0.01
          const frameMaterial = new THREE.MeshStandardMaterial({
            color: element.type === 'door' ? '#4A3728' : '#FFFFFF',
            roughness: 0.6,
          })
          
          // Create frame pieces
          const frameGroup = new THREE.Group()
          
          // Top frame
          const topFrame = new THREE.Mesh(
            new THREE.BoxGeometry(element.width + frameThickness * 2, frameThickness, frameDepth),
            frameMaterial
          )
          topFrame.position.y = element.height / 2 + frameThickness / 2
          frameGroup.add(topFrame)
          
          // Bottom frame (not for doors that touch floor)
          if (element.type === 'window') {
            const bottomFrame = new THREE.Mesh(
              new THREE.BoxGeometry(element.width + frameThickness * 2, frameThickness, frameDepth),
              frameMaterial
            )
            bottomFrame.position.y = -element.height / 2 - frameThickness / 2
            frameGroup.add(bottomFrame)
          }
          
          // Left frame
          const leftFrame = new THREE.Mesh(
            new THREE.BoxGeometry(frameThickness, element.height, frameDepth),
            frameMaterial
          )
          leftFrame.position.x = -element.width / 2 - frameThickness / 2
          frameGroup.add(leftFrame)
          
          // Right frame
          const rightFrame = new THREE.Mesh(
            new THREE.BoxGeometry(frameThickness, element.height, frameDepth),
            frameMaterial
          )
          rightFrame.position.x = element.width / 2 + frameThickness / 2
          frameGroup.add(rightFrame)
          
          frameGroup.userData.isFrame = true
          mesh.add(frameGroup)
        }
      }

      // Calculate world position
      // relativeX/Y: 0-1 coordinates on wall face
      const localX = (element.relativeX - 0.5) * wall.width
      const localY = (element.relativeY - 0.5) * wall.height + wall.height / 2
      
      // For doors/windows: center in wall thickness (visible both sides)
      // For small elements: sit on front surface
      const localZ = isDoorOrWindow ? 0 : (wall.thickness / 2) + 0.015
      
      // Transform local position by wall rotation
      const localPos = new THREE.Vector3(localX, 0, localZ)
      localPos.applyAxisAngle(new THREE.Vector3(0, 1, 0), wall.rotation)
      
      mesh.position.set(
        wall.position.x + localPos.x,
        localY,
        wall.position.z + localPos.z
      )
      mesh.rotation.y = wall.rotation

      // Selection and review highlight
      const material = mesh.material as THREE.MeshStandardMaterial
      if (element.id === selectedElementId) {
        material.emissive = new THREE.Color('#6366f1')
        material.emissiveIntensity = 0.4
      } else if (element.needsReview) {
        // Orange glow for elements that need review
        material.emissive = new THREE.Color('#f59e0b')
        material.emissiveIntensity = 0.2
      } else {
        material.emissive = new THREE.Color('#000000')
        material.emissiveIntensity = 0
      }
    })
  }, [elements, walls, selectedElementId, isLoaded])

  // Handle click for selection and element placement
  const handleClick = useCallback((event: React.MouseEvent) => {
    if (!containerRef.current || !cameraRef.current || !sceneRef.current) return

    const rect = containerRef.current.getBoundingClientRect()
    mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

    raycasterRef.current.setFromCamera(mouseRef.current, cameraRef.current)
    const intersects = raycasterRef.current.intersectObjects(sceneRef.current.children, false)

    if (intersects.length > 0) {
      const hit = intersects[0]
      const object = hit.object

      if (editMode === 'add' && addElementType && selectedWallId) {
        const wall = walls.find(w => w.id === selectedWallId)
        if (wall && object.userData.wallId === selectedWallId) {
          const localPoint = hit.point.clone()
          const wallPos = new THREE.Vector3(wall.position.x, wall.position.y, wall.position.z)
          localPoint.sub(wallPos)
          const wallMatrix = new THREE.Matrix4().makeRotationY(-wall.rotation)
          localPoint.applyMatrix4(wallMatrix)

          const relX = Math.max(0.1, Math.min(0.9, (localPoint.x / wall.width) + 0.5))
          const relY = Math.max(0.1, Math.min(0.9, localPoint.y / wall.height + 0.5))

          addElement(addElementType, selectedWallId, relX, relY, '#808080', 'manual', 1.0)
          roomState.setAddElementType(null)
        }
      } else if (object.userData.type === 'element') {
        selectElement(object.userData.elementId)
      } else if (object.userData.type === 'wall') {
        selectWall(object.userData.wallId)
        selectElement(null)
      } else {
        selectWall(null)
        selectElement(null)
      }
    } else if (editMode !== 'add') {
      selectWall(null)
      selectElement(null)
    }
  }, [editMode, addElementType, selectedWallId, walls, addElement, selectElement, selectWall, roomState])

  // Disable orbit when in add mode
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.enabled = editMode !== 'add'
    }
  }, [editMode])

  if (!isActive) return null

  // Show empty state if no scanned walls
  if (!hasScannedData) {
    return (
      <div className="relative w-full h-full bg-bg-mid flex items-center justify-center">
        <div className="text-center p-8 max-w-sm">
          <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-bg-surface/50 flex items-center justify-center">
            <svg className="w-10 h-10 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
          </div>
          <h3 className="text-text-primary text-lg font-semibold mb-2">No Scan Data Yet</h3>
          <p className="text-text-secondary text-sm">
            Scan at least 3 walls to generate your 3D room model.
            Switch to the Scan tab to begin capturing walls.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="relative w-full h-full bg-bg-mid">
      <div ref={containerRef} className="w-full h-full cursor-pointer" onClick={handleClick} />
      
      {!isLoaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-bg-mid">
          <div className="flex flex-col items-center gap-3">
            <div className="w-10 h-10 border-2 border-accent-indigo border-t-transparent rounded-full animate-spin" />
            <span className="text-text-secondary text-sm">Loading 3D view...</span>
          </div>
        </div>
      )}

      {editMode === 'add' && addElementType && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl bg-accent-indigo text-white text-sm font-medium">
          Tap on wall to place {addElementType}
        </div>
      )}

      <div className="absolute bottom-4 left-4 px-3 py-2 rounded-lg glass text-xs text-text-secondary">
        {editMode === 'add' ? 'Tap on selected wall to place element' : (
          <>
            <span className="hidden sm:inline">Drag to rotate • Scroll to zoom • Tap to select</span>
            <span className="sm:hidden">Drag to rotate • Pinch to zoom • Tap to select</span>
          </>
        )}
      </div>
    </div>
  )
}
