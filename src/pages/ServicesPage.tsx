import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PageMeta } from '../components/PageMeta';
import { SafeImage } from '../components/SafeImage';
import { useSalon } from '../context/SalonContext';

const SERVICE_GALLERY_MAP: Record<string, string[]> = {
  hair: ['Hairstyles', 'Braids', 'Hair installations'],
  nails: ['Nail designs', 'Pedicures'],
  lashes: ['Cluster lashes', 'Individual lashes'],
  waxing: ['Waxing'],
  massage: ['Massage'],
  dreadlocks: ['Dreadlocks'],
  facials: ['Facials'],
  makeup: ['Makeup'],
};

export function ServicesPage() {
  const { services, gallery } = useSalon();
  const [activeFilter, setActiveFilter] = useState<string>('all');

  const activeServices = services.filter((s) => s.isActive);
  const visibleServices =
    activeFilter === 'all'
      ? activeServices
      : activeServices.filter((s) => s.id === activeFilter);

  return (
    <div className="bg-white min-h-screen">
      <PageMeta
        title="Our Services | SheeGlam Hair & Beauty Parlour"
        description="Explore Hair, Nails, Cluster Lashes, Waxing, Massages, Dreadlocks, Facials, and Makeup at SheeGlam Hair & Beauty Parlour in Roysambu."
      />

      {/* Editorial Header */}
      <section className="bg-[#080808] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="max-w-2xl">
            <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold mb-3">
              Full Treatment Menu
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-white tracking-tight mb-4 [text-wrap:balance]">
              Our Beauty &amp; Wellness Services
            </h1>
            <p className="text-base text-neutral-300 leading-relaxed">
              Every appointment is tailored to your hair texture, nail style, eye shape, or skin
              needs. Choose a discipline below to book directly online.
            </p>
          </div>
          <Link
            to="/book"
            className="inline-flex items-center justify-center gap-2 px-7 py-4 bg-[#FF2D7A] hover:bg-white hover:text-[#080808] text-white text-xs font-semibold uppercase tracking-[0.16em] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Book Your Experience</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="bg-[#FFF3F7] border-b border-black/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div
            role="tablist"
            aria-label="Filter services by category"
            className="flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              onClick={() => setActiveFilter('all')}
              className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                activeFilter === 'all'
                  ? 'bg-[#080808] text-white'
                  : 'bg-white text-[#080808] border border-black/10 hover:border-[#FF2D7A]'
              }`}
            >
              All Services
            </button>
            {activeServices.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveFilter(s.id)}
                className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                  activeFilter === s.id
                    ? 'bg-[#FF2D7A] text-white'
                    : 'bg-white text-[#080808] border border-black/10 hover:border-[#FF2D7A]'
                }`}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Service Editorial Showcases */}
      <div className="divide-y divide-black/10">
        {visibleServices.map((service, index) => {
          const matchingGallery = gallery.filter((g) =>
            (SERVICE_GALLERY_MAP[service.id] || []).includes(g.category)
          );
          const treatmentGroups = Array.from(
            new Set(service.treatments.map((t) => t.group).filter(Boolean))
          ) as string[];
          const hasGroups = treatmentGroups.length > 0;
          const isBlushBand = index % 2 === 1;

          return (
            <section
              key={service.id}
              id={service.id}
              className={`py-16 sm:py-20 ${isBlushBand ? 'bg-[#FFF3F7]' : 'bg-white'}`}
            >
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
                  <div
                    className={`lg:col-span-5 relative min-h-[300px] bg-neutral-100 overflow-hidden ${
                      index % 2 === 1 ? 'lg:order-2' : ''
                    }`}
                  >
                    <SafeImage
                      src={service.coverImage}
                      alt={`${service.name} at SheeGlam Hair & Beauty Parlour`}
                      fallbackTitle={service.name}
                      className="w-full h-full object-cover lg:absolute lg:inset-0"
                    />
                  </div>

                  <div className="lg:col-span-7 flex flex-col justify-between">
                    <div>
                      <p className="text-xs uppercase tracking-[0.22em] text-[#FF2D7A] font-semibold mb-2">
                        Discipline {service.code} · {service.tagline}
                      </p>
                      <h2 className="font-display text-4xl sm:text-5xl font-semibold text-[#080808] mb-4">
                        {service.name}
                      </h2>
                      <p className="text-base text-neutral-700 leading-relaxed mb-8">
                        {service.description}
                      </p>

                      <div className="mb-8">
                        <h3 className="text-xs uppercase tracking-[0.16em] text-neutral-500 font-semibold mb-4">
                          Available Treatments
                        </h3>

                        {hasGroups ? (
                          <div
                            className={`grid grid-cols-1 ${
                              treatmentGroups.length >= 3 ? 'md:grid-cols-3' : 'sm:grid-cols-2'
                            } gap-8`}
                          >
                            {treatmentGroups.map((groupName) => (
                              <div key={groupName}>
                                <p className="text-xs font-semibold text-[#FF2D7A] uppercase tracking-wider mb-3">
                                  {groupName}
                                </p>
                                <ul className="divide-y divide-black/10 border-t border-b border-black/10">
                                  {service.treatments
                                    .filter((t) => t.group === groupName)
                                    .map((t) => (
                                      <li
                                        key={t.id}
                                        className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                                      >
                                        <span className="text-[#080808]">{t.name}</span>
                                        <span className="font-mono tabular-nums font-medium text-[#080808] shrink-0">
                                          {typeof t.priceKes === 'number'
                                            ? t.priceLabel || `KES ${t.priceKes.toLocaleString()}`
                                            : t.priceLabel || 'Consultation'}
                                        </span>
                                      </li>
                                    ))}
                                </ul>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <ul className="divide-y divide-black/10 border-t border-b border-black/10">
                            {service.treatments.map((t) => (
                              <li
                                key={t.id}
                                className="py-3 flex items-center justify-between gap-4 text-sm"
                              >
                                <span className="text-[#080808] font-medium">{t.name}</span>
                                <span className="font-mono tabular-nums text-xs sm:text-sm text-neutral-700 shrink-0">
                                  {typeof t.priceKes === 'number'
                                    ? t.priceLabel || `KES ${t.priceKes.toLocaleString()}`
                                    : t.priceLabel || 'Price upon consultation'}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}

                        {service.id === 'waxing' && (
                          <div className="mt-5 p-4 bg-white border border-[#D4AF37]/40 text-xs text-neutral-700 space-y-1">
                            <p className="font-semibold text-[#080808] uppercase tracking-[0.12em]">
                              Complimentary Studio Offers
                            </p>
                            <p>
                              Get both Brazilian and Full Vajacial and receive a{' '}
                              <span className="font-semibold text-[#FF2D7A]">free steaming</span> ·
                              Free body steaming after a body scrub.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-6">
                      {matchingGallery.length > 0 && (
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-xs uppercase tracking-[0.14em] text-neutral-500 font-semibold">
                              Lookbook Previews
                            </span>
                            <Link
                              to="/gallery"
                              className="text-xs font-semibold text-[#080808] hover:text-[#FF2D7A] transition-colors"
                            >
                              Open Portfolio &rarr;
                            </Link>
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                            {matchingGallery.slice(0, 4).map((g) => (
                              <Link
                                key={g.id}
                                to="/gallery"
                                className="aspect-[4/3] overflow-hidden border border-black/10 bg-white"
                              >
                                <SafeImage
                                  src={g.imageUrl}
                                  alt={g.title}
                                  className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
                                />
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-4 pt-2">
                        <Link
                          to={`/book?service=${service.id}`}
                          className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold uppercase tracking-[0.16em] transition-colors whitespace-nowrap"
                        >
                          <span>
                            {service.id === 'massage'
                              ? 'BOOK YOUR MASSAGE'
                              : 'BOOK THIS SERVICE'}
                          </span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </Link>
                        <Link
                          to="/price-list"
                          className="text-xs font-semibold uppercase tracking-[0.14em] text-[#080808] hover:text-[#FF2D7A] transition-colors"
                        >
                          View Price List
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
