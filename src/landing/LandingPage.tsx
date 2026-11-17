import React from "react";
import { SiteHeader } from "./components/SiteHeader";
import { Hero } from "./components/Hero";
import { CommunitySignal } from "./components/CommunitySignal";
import { ProductShowcase } from "./components/ProductShowcase";
import { BentoGrid } from "./components/BentoGrid";
import { FaqSection } from "./components/FaqSection";
import { SpecsStrip } from "./components/SpecsStrip";
import { ClosingCTA } from "./components/ClosingCTA";
import { SiteFooter } from "./components/SiteFooter";

export const LandingPage: React.FC = () => (
  <div className="min-h-screen bg-black text-[#f5f5f5]">
    <a
      href="#main"
      className="fixed left-4 top-4 z-[100] -translate-y-20 border border-white bg-white px-4 py-2 text-[12px] font-medium text-black transition-transform focus:translate-y-0"
    >
      Skip to content
    </a>

    <SiteHeader />

    <main id="main">
      <Hero />
      <CommunitySignal />
      <ProductShowcase />
      <BentoGrid />
      <FaqSection />
      <SpecsStrip />
      <ClosingCTA />
    </main>

    <SiteFooter />
    <div aria-hidden="true" className="noise-overlay" />
  </div>
);
