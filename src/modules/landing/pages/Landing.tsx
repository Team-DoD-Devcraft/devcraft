import React from "react";
import { Navbar } from "../components/Navbar";
import { Hero } from "../components/Hero";
import { ScrollMarquee } from "../components/ScrollMarquee";
import { HowItWorks } from "../components/HowItWorks";
import { LearningSpaces } from "../components/LearningSpaces";
import { CallToAction } from "../components/CallToAction";
import { Footer } from "../components/Footer";
import { ScrollProgress } from "../components/ScrollProgress";
import { BackToTop } from "../components/BackToTop";
import { TechBackground } from "../components/TechBackground";

export function Landing() {
  return (
    <div className="relative isolate min-h-screen w-full font-sans">
      <TechBackground />
      <ScrollProgress />
      <Navbar />
      <main>
        <Hero />
        <ScrollMarquee />
        <HowItWorks />
        <LearningSpaces />
        <CallToAction />
      </main>
      <Footer />
      <BackToTop />
    </div>);

}