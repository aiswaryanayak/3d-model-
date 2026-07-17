# 3D Room Scanner

AI-powered room scanning that captures walls, doors, windows, and colors to generate accurate 3D room models.

## Features

- **Premium Landing Page**: Modern, dark-themed intro with glassmorphism effects and smooth animations
- **Mobile-First Scanner**: Tab-based interface optimized for phone usage
- **Real-Time Detection**: Identifies walls, doors, windows, switches, and outlets
- **3D Model Generation**: Creates solid, accurate room models with real colors
- **Interactive 3D View**: Orbit controls to explore your scanned room

## Tech Stack

- **Next.js 14** - React framework with App Router
- **TypeScript** - Type-safe development
- **Tailwind CSS** - Utility-first styling
- **Three.js** - 3D rendering
- **Framer Motion** - Smooth animations

## Getting Started

### Prerequisites

- Node.js 18+ 
- npm or yarn

### Installation

```bash
# Install dependencies
npm install

# Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Build for Production

```bash
npm run build
npm start
```

## Project Structure

```
src/
├── app/
│   ├── page.tsx           # Landing page
│   ├── scanner/page.tsx   # Scanner app
│   └── layout.tsx         # Root layout
├── components/
│   ├── landing/           # Landing page components
│   │   ├── AnimatedBackground.tsx
│   │   ├── Hero.tsx
│   │   ├── FeatureCards.tsx
│   │   ├── PreviewSection.tsx
│   │   └── FinalCTA.tsx
│   └── scanner/           # Scanner app components
│       ├── CameraPanel.tsx
│       ├── ModelPanel.tsx
│       ├── TabView.tsx
│       ├── ScanProgress.tsx
│       └── ScannerLayout.tsx
└── styles/
    └── globals.css
```

## Usage

1. **Landing Page**: Visit the home page to learn about the app
2. **Start Scanning**: Click "Start Scanning" to enter the scanner
3. **Scan Walls**: Point your phone camera at each wall and tap to capture
4. **View 3D Model**: Switch to the "3D Model" tab to see your room
5. **Export**: Download your 3D model when finished

## Mobile Support

The app is designed mobile-first with:
- Tab-based navigation (Scan / 3D Model)
- Full-screen camera view for scanning
- Touch-friendly 3D controls (drag to rotate, pinch to zoom)
- Responsive layout that adapts to all screen sizes

## License

MIT
