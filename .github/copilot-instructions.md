# 3D Room Scanner - Project Instructions

## Project Overview
A mobile-first web application that uses phone camera to scan room walls and generate accurate 3D room models.

## Tech Stack
- Next.js 14 with App Router
- TypeScript
- Tailwind CSS
- Three.js for 3D rendering
- Framer Motion for animations

## Project Structure
```
src/
├── app/                    # Next.js app router pages
│   ├── page.tsx           # Landing page
│   ├── scanner/page.tsx   # Scanner app
│   └── layout.tsx         # Root layout
├── components/
│   ├── landing/           # Landing page components
│   └── scanner/           # Scanner app components
├── hooks/                 # Custom React hooks
└── styles/               # Global styles
```

## Design Guidelines
- Dark theme with charcoal/deep gray colors
- Glassmorphism effects for cards
- Smooth animations on load and scroll
- Mobile-first responsive design

## Key Features
- Premium landing page with animated hero
- Tab-based mobile scanner interface
- Real-time camera wall detection
- 3D room model generation with Three.js
