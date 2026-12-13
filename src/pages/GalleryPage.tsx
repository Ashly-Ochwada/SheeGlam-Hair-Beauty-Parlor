import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { PageMeta } from '../components/PageMeta';
import { SafeImage } from '../components/SafeImage';
import { useSalon } from '../context/SalonContext';
import { GalleryItem } from '../types/salon';

const PORTFOLIO_FILTERS = [
  { id: 'All', label: 'All Work', matches: [] as string[] },
  { id: 'Hair', label: 'Hair', matches: ['Hairstyles', 'Braids', 'Hair installations'] },
  { id: 'Nails', label: 'Nails', matches: ['Nail designs', 'Pedicures'] },
  { id: 'Lashes', label: 'Lashes', matches: ['Cluster lashes', 'Individual lashes'] },
  { id: 'Waxing', label: 'Waxing', matches: ['Waxing'] },
  { id: 'Massage', label: 'Massage', matches: ['Massage'] },
  { id: 'Dreadlocks', label: 'Dreadlocks', matches: ['Dreadlocks'] },
  { id: 'Facials', label: 'Facials', matches: ['Facials'] },
  { id: 'Makeup', label: 'Makeup', matches: ['Makeup'] },
] as const;

export function GalleryPage() {
  const { gallery } = useSalon();
  const [selectedFilter, setSelectedFilter] = useState<string>('All');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [showBefore, setShowBefore] = useState(false);

  const filteredItems = useMemo(() => {
    const active = PORTFOLIO_FILTERS.find((f) => f.id === selectedFilter);
    if (!active || active.id === 'All') return gallery;
    return gallery.filter((item) => (active.matches as readonly string[]).includes(item.category));
  }, [gallery, selectedFilter]);

  const activeItem: GalleryItem | null =
    activeIndex !== null && filteredItems[activeIndex] ? filteredItems[activeIndex] : null;

  return (
    <div className="bg-white min-h-screen">
      <PageMeta
        title="Our Work & Portfolio | SheeGlam Hair & Beauty Parlour"
        description="Browse SheeGlam hairstyling, braids, nails, cluster lashes, waxing, massage, dreadlocks, facials, and makeup visual portfolio."
      />

      {/* Editorial Header */}
      <section className="bg-[#080808] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="max-w-2xl">
            <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold mb-3">
              SheeGlam Visual Lookbook
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-white tracking-tight mb-4">
              Our Work
            </h1>
            <p className="text-base text-neutral-300 leading-relaxed">
              Explore signature finishes across all eight beauty disciplines. Select any frame to
              view details or book a similar appointment online.
            </p>
          </div>
          <Link
            to="/book"
            className="inline-flex items-center justify-center gap-2 px-7 py-4 bg-[#FF2D7A] hover:bg-white hover:text-[#080808] text-white text-xs font-semibold uppercase tracking-[0.16em] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Book Your Look</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* Category Filters */}
      <div className="bg-[#FFF3F7] border-b border-black/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div
            role="tablist"
            aria-label="Filter portfolio by beauty discipline"
            className="flex flex-wrap items-center gap-2"
          >
            {PORTFOLIO_FILTERS.map((f) => {
              const count =
                f.id === 'All'
                  ? gallery.length
                  : gallery.filter((i) => (f.matches as readonly string[]).includes(i.category))
                      .length;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setSelectedFilter(f.id);
                    setActiveIndex(null);
                  }}
                  className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                    selectedFilter === f.id
                      ? 'bg-[#080808] text-white'
                      : 'bg-white text-[#080808] border border-black/10 hover:border-[#FF2D7A]'
                  }`}
                >
                  {f.label} ({count})
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Masonry-style Editorial Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
        {filteredItems.length === 0 ? (
          <div className="bg-[#FFF3F7] border border-black/10 p-12 text-center">
            <h2 className="font-display text-3xl text-[#080808] mb-2">
              No gallery looks listed under {selectedFilter} yet
            </h2>
            <p className="text-sm text-neutral-600 mb-6 max-w-md mx-auto">
              You can still book your {selectedFilter} session online and paste an inspiration link
              directly in Step 2 of our booking studio.
            </p>
            <Link
              to={`/book?service=${selectedFilter.toLowerCase()}`}
              className="inline-flex items-center justify-center px-6 py-3.5 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
            >
              Book {selectedFilter}
            </Link>
          </div>
        ) : (
          <div className="columns-1 sm:columns-2 lg:columns-3 gap-6 space-y-6">
            {filteredItems.map((item, idx) => {
              const aspectClass =
                idx % 3 === 0 ? 'aspect-[4/5]' : idx % 3 === 1 ? 'aspect-[4/3]' : 'aspect-square';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveIndex(idx);
                    setShowBefore(false);
                  }}
                  className="group break-inside-avoid w-full text-left bg-white border border-black/10 hover:border-[#FF2D7A] transition-colors overflow-hidden block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2D7A]"
                >
                  <div className={`${aspectClass} overflow-hidden bg-[#FFF3F7] relative`}>
                    <SafeImage
                      src={item.imageUrl}
                      alt={item.title}
                      fallbackTitle={item.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-[#FF2D7A] font-medium mb-1">
                      {item.category}
                      {item.isPlaceholder ? ' · Studio Preview' : ' · SheeGlam Finish'}
                    </p>
                    <h2 className="font-display text-2xl font-semibold text-[#080808]">
                      {item.title}
                    </h2>
                    {item.caption && (
                      <p className="text-xs text-neutral-600 mt-1.5 leading-relaxed">
                        {item.caption}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Editorial Lightbox Modal */}
      {activeItem && activeIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.title}
          className="fixed inset-0 z-50 bg-[#080808]/92 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="relative max-w-5xl w-full bg-white text-[#080808] grid grid-cols-1 md:grid-cols-12 overflow-hidden">
            <button
              type="button"
              aria-label="Close gallery viewer"
              onClick={() => setActiveIndex(null)}
              className="absolute top-3 right-3 z-10 w-10 h-10 bg-[#080808] text-white flex items-center justify-center hover:bg-[#FF2D7A] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="md:col-span-7 bg-[#080808] relative flex items-center justify-center min-h-[320px]">
              <SafeImage
                src={
                  showBefore && activeItem.beforeImageUrl
                    ? activeItem.beforeImageUrl
                    : activeItem.imageUrl
                }
                alt={activeItem.title}
                className="w-full h-full max-h-[78vh] object-contain"
              />

              {filteredItems.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous look"
                    onClick={() => {
                      setShowBefore(false);
                      setActiveIndex(
                        (activeIndex - 1 + filteredItems.length) % filteredItems.length
                      );
                    }}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-[#080808]/80 text-white flex items-center justify-center hover:bg-[#FF2D7A] transition-colors"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next look"
                    onClick={() => {
                      setShowBefore(false);
                      setActiveIndex((activeIndex + 1) % filteredItems.length);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-[#080808]/80 text-white flex items-center justify-center hover:bg-[#FF2D7A] transition-colors"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            <div className="md:col-span-5 p-6 sm:p-10 flex flex-col justify-between bg-white">
              <div>
                <p className="text-xs text-[#FF2D7A] uppercase tracking-[0.2em] font-semibold mb-2">
                  {activeItem.category}
                  {activeItem.isPlaceholder ? ' · Studio Preview' : ''}
                </p>
                <h3 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808] mb-4">
                  {activeItem.title}
                </h3>
                {activeItem.caption && (
                  <p className="text-sm text-neutral-600 leading-relaxed mb-6">
                    {activeItem.caption}
                  </p>
                )}

                {activeItem.beforeImageUrl && (
                  <div className="mb-6">
                    <p className="text-xs text-neutral-500 mb-2">Before / After Comparison</p>
                    <div className="inline-flex border border-black/15">
                      <button
                        type="button"
                        onClick={() => setShowBefore(false)}
                        className={`px-4 py-2 text-xs font-semibold transition-colors ${
                          !showBefore ? 'bg-[#080808] text-white' : 'bg-white text-neutral-600'
                        }`}
                      >
                        After Result
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowBefore(true)}
                        className={`px-4 py-2 text-xs font-semibold transition-colors ${
                          showBefore ? 'bg-[#FF2D7A] text-white' : 'bg-white text-neutral-600'
                        }`}
                      >
                        Before Photo
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <Link
                to="/book"
                className="w-full text-center px-6 py-4 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold uppercase tracking-[0.16em] transition-colors"
              >
                Book Similar Style
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
