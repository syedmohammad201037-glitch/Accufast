import React, { useState } from 'react';
import BgImage from '../BgImage';
import { motion, AnimatePresence } from 'motion/react';
import {
  Building2,
  MapPin,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Quote,
  TrendingUp,
  Store,
  Pill,
  Truck,
  FileSpreadsheet
} from 'lucide-react';
import { CLIENT_STORIES, ClientStoryItem } from './landingData';
import ParallaxAbstractBg from './ParallaxAbstractBg';

import ScrollArrows from '../ScrollArrows';
const CATEGORY_ICONS: Record<string, React.ElementType> = {
  'Multi-Branch Retail': Store,
  'Healthcare & Pharma': Pill,
  'Wholesale & Distribution': Truck,
  'Chartered Accountancy': FileSpreadsheet,
};

export default function LandingClientStories() {
  const [activeIndex, setActiveIndex] = useState(0);
  const story: ClientStoryItem = CLIENT_STORIES[activeIndex];
  const IconComponent = CATEGORY_ICONS[story.category] || Building2;

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % CLIENT_STORIES.length);
  };

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + CLIENT_STORIES.length) % CLIENT_STORIES.length);
  };

  return (
    <section
      id="clients"
      className="relative w-full py-20 sm:py-24 border-t border-slate-200/80 overflow-hidden isolate transition-colors duration-200"
    >
      {/* Soft Parallax Ambient Background */}
      <ParallaxAbstractBg variant="section" />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-6">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/15 text-blue-600 text-xs font-bold uppercase tracking-wider mb-3 border border-blue-500/30 font-mono">
              <Building2 className="w-3.5 h-3.5" />
              Verified Client Case Studies
            </span>
            <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 font-display leading-tight">
              Real businesses, proven accounting results
            </h2>
            <p className="mt-3 text-base sm:text-lg text-slate-600 leading-relaxed">
              See how multi-branch retailers, pharmaceutical distributors, and chartered audit partners eliminate closing-day chaos with Accufast.
            </p>
          </div>

          {/* Carousel Navigation Controls */}
          <div className="flex items-center gap-3 self-start md:self-auto">
            <span className="text-xs font-semibold text-slate-500 mr-1 font-mono">
              {activeIndex + 1} / {CLIENT_STORIES.length}
            </span>
            <button
              id="prev-client-story-btn"
              onClick={handlePrev}
              className="p-3 rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-all shadow-xs cursor-pointer"
              title="Previous Client Story"
              aria-label="Previous Client Story"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              id="next-client-story-btn"
              onClick={handleNext}
              className="p-3 rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-all shadow-xs cursor-pointer"
              title="Next Client Story"
              aria-label="Next Client Story"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Client Vertical Selector Tabs */}
        <ScrollArrows wrapperClassName="mb-8" className="flex items-center gap-2 pb-4 border-b border-slate-200/80">
          {CLIENT_STORIES.map((item, idx) => {
            const ItemIcon = CATEGORY_ICONS[item.category] || Building2;
            const isSelected = activeIndex === idx;
            return (
              <button
                key={item.id}
                onClick={() => setActiveIndex(idx)}
                className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600 text-white shadow-md ring-1 ring-blue-500'
                    : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200/80 hover:border-blue-500/40'
                }`}
              >
                <ItemIcon className={`w-4 h-4 ${isSelected ? 'text-white' : 'text-slate-500'}`} />
                <span>{item.company}</span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                    isSelected
                      ? 'bg-blue-700 text-white font-mono'
                      : 'bg-slate-100 text-slate-600 font-mono'
                  }`}
                >
                  {item.category}
                </span>
              </button>
            );
          })}
        </ScrollArrows>

        {/* Featured Main Spotlight Card with Animated Transition */}
        <div>
          <AnimatePresence mode="wait">
            <motion.div
              key={story.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="rounded-3xl border border-slate-200/80 bg-white backdrop-blur-md shadow-xl overflow-hidden"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12">
                
                {/* Left Column: Authentic Executive Portrait & Verified Credentials */}
                <div className="lg:col-span-5 relative min-h-[360px] lg:min-h-[500px] overflow-hidden bg-slate-900">
                  <BgImage src={story.image} alt={`${story.name} - ${story.company}`} className="absolute inset-0 w-full h-full transition-transform duration-700 hover:scale-105" />

                  {/* Refined gradient overlay for high text contrast */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-transparent" />

                  {/* Top Floating Badges */}
                  <div className="absolute top-5 left-5 right-5 flex items-center justify-between z-10">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/70 backdrop-blur-md text-white text-xs font-semibold border border-white/20 shadow-sm">
                      <IconComponent className="w-3.5 h-3.5 text-zinc-300" />
                      {story.category}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-md text-white/90 text-[11px] font-medium border border-white/10">
                      <MapPin className="w-3 h-3 text-zinc-300" />
                      {story.location}
                    </span>
                  </div>

                  {/* Bottom Overlay: Executive Info & Scale */}
                  <div className="absolute bottom-6 left-6 right-6 text-white z-10">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-blue-500/20 backdrop-blur-md text-white border border-blue-400/30 text-[11px] font-bold mb-2 font-mono">
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                      Verified Enterprise Customer
                    </div>
                    <h3 className="text-2xl font-bold font-display tracking-tight text-white drop-shadow-xs">
                      {story.name}
                    </h3>
                    <p className="text-sm text-zinc-200 font-medium">
                      {story.role} • <span className="text-white font-semibold">{story.company}</span>
                    </p>
                    <p className="text-xs text-zinc-300 mt-1 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-zinc-300" />
                      {story.branches}
                    </p>
                  </div>
                </div>

                {/* Right Column: Case Narrative, Impact Numbers & Verification */}
                <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between">
                  <div>
                    {/* Quote Container */}
                    <div className="relative mb-6">
                      <Quote className="w-10 h-10 text-slate-200 absolute -top-3 -left-2 -z-10" />
                      <p className="text-lg sm:text-xl font-medium text-slate-900 leading-relaxed italic">
                        &ldquo;{story.quote}&rdquo;
                      </p>
                    </div>

                    {/* Full Story Narrative */}
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-8">
                      {story.fullStory}
                    </p>

                    {/* Key Quantitative Impact Metrics */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-8">
                      {story.stats.map((st, sIdx) => (
                        <div
                          key={sIdx}
                          className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80"
                        >
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1 font-mono">
                            {st.label}
                          </span>
                          <div className="text-2xl sm:text-3xl font-bold text-blue-600 font-display tracking-tight">
                            {st.value}
                          </div>
                          {st.subtext && (
                            <span className="text-[11px] text-slate-500 block mt-1">
                              {st.subtext}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Footer Tag Chips & Case Action */}
                  <div className="pt-6 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {story.tags.map((tag) => (
                        <span
                          key={tag}
                          className="px-2.5 py-1 rounded-lg bg-blue-500/15 text-blue-600 text-xs font-semibold border border-blue-500/30"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600">
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>Audit-Verified Result</span>
                    </div>
                  </div>

                </div>

              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Grid of All Client Thumbnails for Quick Inspection */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {CLIENT_STORIES.map((client, idx) => {
            const isSelected = activeIndex === idx;
            return (
              <div
                key={client.id}
                onClick={() => setActiveIndex(idx)}
                className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center gap-3.5 ${
                  isSelected
                    ? 'bg-white border-blue-500 shadow-md ring-1 ring-blue-500/30'
                    : 'bg-white/80 backdrop-blur-xs border-slate-200/80 hover:bg-white hover:border-blue-500/30'
                }`}
              >
                <BgImage src={client.image} alt={client.name} className="w-12 h-12 rounded-xl flex-shrink-0 border border-slate-200" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-900 truncate">
                      {client.name}
                    </h4>
                    {isSelected && (
                      <span className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">
                    {client.company}
                  </p>
                  <p className="text-[10px] font-semibold text-blue-600 mt-0.5 font-mono">
                    {client.stats[0]?.value} {client.stats[0]?.label}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
