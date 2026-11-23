import { domAnimation, LazyMotion, useReducedMotion } from 'motion/react';
import { DemoNumbers, FinalCta, Footer, UnderTheHood } from '@/features/landing/Closing';
import { FeatureGrid } from '@/features/landing/FeatureGrid';
import { Hero, LandingHeader } from '@/features/landing/Hero';
import { Showcase } from '@/features/landing/Showcase';
import { useSmoothScroll } from '@/features/landing/smoothScroll';
import { StoryStage } from '@/features/landing/StoryStage';

/**
 * The public front page: hero and a scroll-driven 3D story of a sale, real screenshots,
 * the features, the demo shop in numbers, and how it's built.
 */
export default function LandingPage() {
  const reduced = useReducedMotion() ?? false;
  useSmoothScroll(!reduced);

  return (
    // The small animation feature set: fades, slides and in-view reveals (no layout animation).
    <LazyMotion features={domAnimation} strict>
      <div className="min-h-dvh bg-bg text-md text-fg">
        <title>Tillbook: inventory and checkout for small shops</title>
        <LandingHeader />
        <main className="pt-14">
          <StoryStage hero={<Hero />} />
          <Showcase />
          <FeatureGrid />
          <DemoNumbers />
          <UnderTheHood />
          <FinalCta />
        </main>
        <Footer />
      </div>
    </LazyMotion>
  );
}
