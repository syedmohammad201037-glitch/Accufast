import React, { useState } from 'react';
import BgImage from '../BgImage';
import { Star, MessageSquare, CheckCircle2, MapPin, Sparkles, Filter } from 'lucide-react';
import { REVIEWS } from './landingData';

import ScrollArrows from '../ScrollArrows';
export default function LandingReviews() {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const categories = ['All', ...Array.from(new Set(REVIEWS.map((r) => r.category)))];

  const filteredReviews =
    selectedCategory === 'All'
      ? REVIEWS
      : REVIEWS.filter((r) => r.category === selectedCategory);

  return (
    <section id="reviews" className="w-full py-20 sm:py-24 border-t border-slate-200/80 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        {/* Header and Aggregate Score */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-6">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/15 text-blue-600 text-xs font-bold uppercase tracking-wider mb-3 border border-blue-500/30 font-mono">
              <MessageSquare className="w-3.5 h-3.5" />
              Verified Customer Reviews
            </span>
            <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 font-display leading-tight">
              Loved by store owners &amp; finance chiefs
            </h2>
            <p className="mt-3 text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              Real feedback from growing supermarkets, boutique fashion stores, pharmaceutical chains, and B2B traders.
            </p>
          </div>

          {/* Aggregate Rating Pill */}
          <div className="flex items-center gap-4 p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs self-start md:self-auto">
            <div className="text-center pr-4 border-r border-slate-200">
              <div className="text-3xl font-bold text-blue-600 font-display">
                4.9
              </div>
              <div className="flex items-center gap-0.5 text-amber-400 mt-0.5">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="w-3.5 h-3.5 fill-current" />
                ))}
              </div>
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                280+ Verified Audits
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Zero balance discrepancy rate
              </div>
            </div>
          </div>
        </div>

        {/* Category Filter Chips */}
        <ScrollArrows wrapperClassName="mb-8" className="flex items-center gap-2 pb-3">
          <span className="text-xs font-semibold text-slate-500 flex items-center gap-1 mr-1 font-mono">
            <Filter className="w-3 h-3" /> Filter:
          </span>
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600 text-white shadow-xs font-semibold'
                    : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200/80'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </ScrollArrows>

        {/* Reviews Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredReviews.map((rev) => (
            <div
              key={rev.name}
              className="p-6 rounded-2xl border border-slate-200/80 bg-white shadow-xs hover:shadow-md transition-all flex flex-col justify-between group hover:border-blue-500/50"
            >
              <div>
                {/* Stars & Metric Pill */}
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-1 text-amber-400">
                    {[...Array(rev.rating)].map((_, i) => (
                      <Star key={i} className="w-4 h-4 fill-current" />
                    ))}
                  </div>

                  {rev.metric && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-700 text-[11px] font-semibold border border-blue-500/20 font-mono">
                      <Sparkles className="w-3 h-3 text-blue-600" />
                      {rev.metric}
                    </span>
                  )}
                </div>

                {/* Quote Text */}
                <p className="text-sm sm:text-[15px] text-slate-700 leading-relaxed font-normal mb-6">
                  &ldquo;{rev.quote}&rdquo;
                </p>
              </div>

              {/* Author Profile */}
              <div className="flex items-center gap-3 pt-4 border-t border-slate-100">
                <BgImage src={rev.avatar} alt={rev.name} className="w-10 h-10 rounded-full border border-slate-200 shadow-xs flex-shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                      {rev.name}
                    </h4>
                    <span title="Verified User" className="inline-flex">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">
                    {rev.role} • <span className="font-medium text-slate-700">{rev.company}</span>
                  </p>
                  <p className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-2.5 h-2.5 text-slate-400" />
                    {rev.location} • {rev.category}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
