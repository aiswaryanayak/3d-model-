import { 
  AnimatedBackground, 
  Hero, 
  FeatureCards, 
  PreviewSection, 
  FinalCTA 
} from '@/components/landing'

export default function LandingPage() {
  return (
    <main className="relative min-h-screen bg-bg-deep">
      <AnimatedBackground />
      <Hero />
      <FeatureCards />
      <PreviewSection />
      <FinalCTA />
    </main>
  )
}
