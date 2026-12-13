import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Instagram,
  MapPin,
  Phone,
} from 'lucide-react';
import { PageMeta } from '../components/PageMeta';
import { SafeImage } from '../components/SafeImage';
import { useSalon } from '../context/SalonContext';
import { HERO_IMAGE_PATH, STUDIO_INTERIOR_IMAGE_PATH } from '../types/salon';

const WHY_SHEEGLAM_PILLARS = [
  {
    num: '01.',
    title: 'Professional Service',
    desc: 'Experienced stylists, nail artists, lash technicians, and spa therapists trained in meticulous, client-first salon standards.',
  },
  {
    num: '02.',
    title: 'Attention to Detail',
    desc: 'From seamless braid parting and cuticle precision to custom lash mapping and skin-matched glam finishes.',
  },
  {
    num: '03.',
    title: 'Relaxing Environment',
    desc: 'A serene black, blush, and gold beauty sanctuary on TRM Drive away from the rush outside.',
  },
  {
    num: '04.',
    title: 'Affordable Beauty Experiences',
    desc: 'Clear Kenyan Shilling pricing across nails, lashes, waxing, massages, dreadlocks, facials, and makeup alongside transparent consultations for custom hairstyling.',
  },
  {
    num: '05.',
    title: 'Complimentary WiFi',
    desc: 'Stay connected, work remotely, or stream comfortably throughout your appointment.',
  },
  {
    num: '06.',
    title: 'Hospitality: Tea, Coffee & Selected Wine',
    desc: 'Be welcomed with complimentary tea or coffee—plus wine served during selected premium services including pedicures and full-body waxing.',
  },
];

const HOME_WORK_FILTERS = [
  { id: 'all', label: 'All Work', categories: [] as string[] },
  { id: 'hair', label: 'Hair & Braids', categories: ['Hairstyles', 'Braids', 'Hair installations'] },
  { id: 'nails', label: 'Nails', categories: ['Nail designs', 'Pedicures'] },
  { id: 'lashes-makeup', label: 'Lashes & Makeup', categories: ['Cluster lashes', 'Individual lashes', 'Makeup'] },
  { id: 'locs-spa', label: 'Dreadlocks & Spa', categories: ['Dreadlocks', 'Facials', 'Waxing', 'Massage'] },
] as const;

const CLIENT_REVIEWS = [
  {
    id: 'review-1',
    label: 'Review 01 — Monicah',
    location: 'Client Story Preview — Roysambu',
    service: 'Hair Styling · Roysambu',
    quote:
      'I loved my experience at SheeGlam! The service was professional, the atmosphere was so welcoming, and I was really happy with how my hair turned out. Definitely a place I would visit again.',
  },
  {
    id: 'review-2',
    label: 'Review 02 — Annah',
    location: 'Client Story Preview — Roysambu',
    service: 'Pampering & Hospitality · Roysambu',
    quote:
      'SheeGlam is such a lovely place to unwind and get pampered. The team is friendly, the salon is comfortable, and I really appreciated the little touches like the tea and coffee. I had a wonderful experience!',
  },
  {
    id: 'review-3',
    label: 'Review 03 — Rose',
    location: 'Client Story Preview — Roysambu',
    service: 'Beauty & Self-Care · Roysambu',
    quote:
      'From the moment I walked in, I felt welcomed and well taken care of. I loved the attention to detail and the quality of service. SheeGlam is definitely worth recommending!',
  },
];

export function HomePage() {
  const { services, gallery, settings } = useSalon();
  const [workFilter, setWorkFilter] = useState<string>('all');
  const [testimonialIdx, setTestimonialIdx] = useState(0);

  const waNumber = settings.whatsappNumber || '254712020151';
  const waHref = `https://wa.me/${waNumber}`;
  const activeServices = useMemo(() => services.filter((s) => s.isActive), [services]);

  const filteredWork = useMemo(() => {
    const activeTab = HOME_WORK_FILTERS.find((f) => f.id === workFilter);
    const list =
      !activeTab || activeTab.id === 'all'
        ? gallery
        : gallery.filter((item) => (activeTab.categories as readonly string[]).includes(item.category));
    return list.slice(0, 6);
  }, [gallery, workFilter]);

  const currentTestimonial = CLIENT_REVIEWS[testimonialIdx];

  return (
    <div className="bg-white text-[#080808]">
      <PageMeta
        title="SheeGlam Hair & Beauty Parlour — Roysambu, Nairobi"
        description="Beauty is not just how you look. It's how you feel. Book Hair, Nails, Lashes, Waxing, Massage, Dreadlocks, Facials, and Makeup at SheeGlam in Roysambu, Nairobi."
      />

      {/* HERO SECTION: Full-width luxury editorial campaign */}
      <section className="relative min-h-[82vh] bg-[#080808] text-white flex items-end lg:items-center overflow-hidden">
        <div className="absolute inset-0">
          <SafeImage
            src={HERO_IMAGE_PATH}
            alt="Editorial portrait inside SheeGlam Hair & Beauty Parlour in Roysambu, Nairobi"
            className="w-full h-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#080808]/95 via-[#080808]/75 to-[#080808]/20"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#080808] via-transparent to-[#080808]/35"
          />
        </div>

        <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
          <div className="max-w-2xl">
            <p className="text-xs tracking-[0.26em] uppercase text-[#D4AF37] font-medium mb-4">
              Roysambu, Nairobi · Boon Apartments, TRM Drive
            </p>
            <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-semibold tracking-tight leading-[0.98] text-white mb-3">
              SHEEGLAM
            </h1>
            <p className="text-xs sm:text-sm tracking-[0.28em] uppercase text-neutral-300 mb-6">
              Hair &amp; Beauty Parlour
            </p>

            <p className="font-display italic text-2xl sm:text-3xl text-[#FFF3F7] leading-snug mb-4 [text-wrap:balance]">
              &ldquo;Beauty is not just how you look. It&rsquo;s how you feel.&rdquo;
            </p>
            <p className="text-base sm:text-lg text-neutral-200 leading-relaxed max-w-xl mb-9">
              Your destination for beautiful hair, flawless nails, stunning lashes and exceptional
              beauty treatments.
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <Link
                to="/book"
                className="inline-flex items-center justify-center gap-2.5 px-8 py-4 bg-[#FF2D7A] hover:bg-white hover:text-[#080808] text-white text-xs font-semibold tracking-[0.16em] uppercase transition-colors duration-150 whitespace-nowrap"
              >
                <span>BOOK YOUR EXPERIENCE</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/services"
                className="inline-flex items-center justify-center px-8 py-4 border border-[#D4AF37]/80 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase transition-colors duration-150 whitespace-nowrap"
              >
                EXPLORE OUR SERVICES
              </Link>
            </div>

            <div className="mt-12 pt-6 border-t border-white/15 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-neutral-300">
              <span className="font-display italic text-base text-[#D4AF37]">
                We Style While You Smile.
              </span>
              <span className="text-neutral-600" aria-hidden="true">·</span>
              <span>Opposite TRM, Beside TRM Car Yard</span>
              <span className="text-neutral-600" aria-hidden="true">·</span>
              <a
                href={`tel:+${waNumber}`}
                className="font-mono tabular-nums text-white hover:text-[#FF2D7A] transition-colors"
              >
                {settings.phoneDisplay || '0712 020 151'}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* SLIM ATELIER SPOTLIGHT */}
      {settings.promoActive && (
        <section className="bg-[#FFF3F7] border-b border-black/8">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <p className="text-sm text-[#080808]">
              <span className="font-semibold text-[#FF2D7A] uppercase tracking-[0.14em] text-xs mr-3">
                Studio Note
              </span>
              <span className="font-medium">{settings.promoTitle}</span>
              <span className="text-neutral-600"> — {settings.promoText}</span>
            </p>
            <Link
              to="/price-list"
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#080808] hover:text-[#FF2D7A] transition-colors whitespace-nowrap shrink-0"
            >
              <span>View Price List</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}

      {/* SECTION A: SERVICE CATEGORIES (Crisp White Editorial Canvas) */}
      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-black/10 mb-12">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-[#FF2D7A] font-semibold mb-2">
                Curated Disciplines
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-semibold text-[#080808] tracking-tight [text-wrap:balance]">
                Signature Beauty &amp; Spa Services
              </h2>
            </div>
            <Link
              to="/services"
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#080808] hover:text-[#FF2D7A] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Full Treatment Directory</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-12">
            {activeServices.map((service) => {
              const priced = service.treatments.filter(
                (t) => typeof t.priceKes === 'number' && t.priceKes > 0 && t.id !== 'lash-colour'
              );
              const lowestPrice =
                priced.length > 0 ? Math.min(...priced.map((t) => Number(t.priceKes))) : null;

              return (
                <article key={service.id} className="group flex flex-col">
                  <Link
                    to={`/services#${service.id}`}
                    className="block aspect-[4/3] overflow-hidden bg-[#FFF3F7] mb-4"
                  >
                    <SafeImage
                      src={service.coverImage}
                      alt={`${service.name} at SheeGlam Hair & Beauty Parlour`}
                      fallbackTitle={service.name}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </Link>

                  <div className="flex items-center justify-between text-xs text-neutral-500 mb-1.5">
                    <span>
                      {service.code} · {service.treatments.length} treatments
                    </span>
                    <span className="font-mono tabular-nums text-[#080808] font-medium">
                      {lowestPrice ? `From KES ${lowestPrice.toLocaleString()}` : 'Consultation'}
                    </span>
                  </div>

                  <h3 className="font-display text-2xl font-semibold text-[#080808] mb-2">
                    {service.name}
                  </h3>
                  <p className="text-sm text-neutral-600 leading-relaxed flex-1 mb-4">
                    {service.description}
                  </p>

                  <div className="pt-3 border-t border-black/10 flex items-center justify-between gap-4">
                    <Link
                      to={`/services#${service.id}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] hover:text-[#FF2D7A] transition-colors"
                    >
                      <span>Discover More</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                    <Link
                      to={`/book?service=${service.id}`}
                      className="text-xs font-semibold text-[#FF2D7A] hover:text-[#080808] transition-colors"
                    >
                      Book
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION B: OUR WORK (Soft Blush Contrast Canvas with Interactive Category Filtering) */}
      <section className="py-20 sm:py-24 bg-[#FFF3F7] border-y border-black/8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-[#FF2D7A] font-semibold mb-2">
                Lookbook &amp; Portfolio
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-semibold text-[#080808] tracking-tight">
                Our Work
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Filter homepage work showcase"
              className="flex flex-wrap items-center gap-1.5"
            >
              {HOME_WORK_FILTERS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setWorkFilter(tab.id)}
                  className={`px-4 py-2 text-xs font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 ${
                    workFilter === tab.id
                      ? 'bg-[#080808] text-white'
                      : 'bg-white text-[#080808] border border-black/10 hover:border-[#FF2D7A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredWork.length === 0 ? (
            <div className="bg-white border border-black/10 p-12 text-center">
              <p className="font-display text-2xl text-[#080808] mb-2">
                New portfolio photos coming soon
              </p>
              <p className="text-sm text-neutral-600 mb-5">
                Explore the full lookbook or book a tailored consultation with our stylists.
              </p>
              <Link
                to="/gallery"
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#FF2D7A] text-white text-xs font-semibold uppercase tracking-[0.14em]"
              >
                Open Gallery
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {filteredWork.map((item, index) => {
                const isHeroTile = index === 0;
                return (
                  <Link
                    key={item.id}
                    to="/gallery"
                    className={`group relative overflow-hidden bg-white border border-black/8 ${
                      isHeroTile
                        ? 'md:col-span-7 aspect-[4/3] md:aspect-[16/11]'
                        : index === 1
                        ? 'md:col-span-5 aspect-[4/3] md:aspect-auto'
                        : 'md:col-span-4 aspect-[4/3]'
                    }`}
                  >
                    <SafeImage
                      src={item.imageUrl}
                      alt={item.title}
                      fallbackTitle={item.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#080808]/85 via-[#080808]/20 to-transparent flex flex-col justify-end p-6">
                      <p className="text-xs text-[#D4AF37] mb-1">
                        {item.category}
                        {item.isPlaceholder ? ' · Studio Lookbook' : ''}
                      </p>
                      <h3 className="font-display text-2xl font-semibold text-white">
                        {item.title}
                      </h3>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          <div className="mt-10 flex justify-end">
            <Link
              to="/gallery"
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#080808] hover:text-[#FF2D7A] transition-colors"
            >
              <span>View Complete Portfolio</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* SECTION C: WHY SHEEGLAM (Deep Obsidian Split) */}
      <section className="py-20 sm:py-24 bg-[#080808] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-5 relative min-h-[360px] overflow-hidden border border-white/10">
              <SafeImage
                src={STUDIO_INTERIOR_IMAGE_PATH}
                alt="Warm black and gold interior at SheeGlam Hair & Beauty Parlour"
                className="w-full h-full object-cover lg:absolute lg:inset-0"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#080808]/95 via-[#080808]/60 to-transparent p-6">
                <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF37] mb-1">
                  The Roysambu Sanctuary
                </p>
                <p className="font-display italic text-2xl text-white">
                  We Style While You Smile.
                </p>
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between">
              <div className="mb-8">
                <p className="text-xs uppercase tracking-[0.22em] text-[#FF2D7A] font-semibold mb-2">
                  The SheeGlam Difference
                </p>
                <h2 className="font-display text-4xl sm:text-5xl font-semibold text-white tracking-tight [text-wrap:balance]">
                  Why Choose SheeGlam?
                </h2>
              </div>

              <div className="divide-y divide-white/12 border-t border-b border-white/12">
                {WHY_SHEEGLAM_PILLARS.map((item) => (
                  <div key={item.num} className="py-5 flex items-start gap-6">
                    <span className="font-mono text-sm text-[#D4AF37] pt-0.5 tabular-nums shrink-0">
                      {item.num}
                    </span>
                    <div>
                      <h3 className="text-base sm:text-lg font-semibold text-white mb-1">
                        {item.title}
                      </h3>
                      <p className="text-sm text-neutral-300 leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION D: CUSTOMER TESTIMONIALS */}
      <section className="py-20 sm:py-24 bg-white border-b border-black/8">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-[#FF2D7A] font-semibold mb-2">
                Client Impressions
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-semibold text-[#080808]">
                Guest Stories
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono text-xs tabular-nums text-neutral-500 mr-2">
                0{testimonialIdx + 1} / 0{CLIENT_REVIEWS.length}
              </span>
              <button
                type="button"
                aria-label="Previous client review"
                onClick={() =>
                  setTestimonialIdx(
                    (prev) => (prev - 1 + CLIENT_REVIEWS.length) % CLIENT_REVIEWS.length
                  )
                }
                className="w-11 h-11 border border-black/15 hover:border-[#FF2D7A] text-[#080808] flex items-center justify-center transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next client review"
                onClick={() =>
                  setTestimonialIdx((prev) => (prev + 1) % CLIENT_REVIEWS.length)
                }
                className="w-11 h-11 border border-black/15 hover:border-[#FF2D7A] text-[#080808] flex items-center justify-center transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="bg-[#FFF3F7] border border-black/10 p-8 sm:p-12">
            <p className="text-xs font-mono text-[#FF2D7A] mb-4">{currentTestimonial.label}</p>
            <blockquote className="font-display text-2xl sm:text-3xl text-[#080808] leading-snug mb-8 [text-wrap:balance]">
              &ldquo;{currentTestimonial.quote}&rdquo;
            </blockquote>
            <div className="pt-6 border-t border-black/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
              <span className="font-semibold text-[#080808]">
                {currentTestimonial.location}
              </span>
              <span className="text-neutral-600">{currentTestimonial.service}</span>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION E: FINAL BOOKING CALL TO ACTION + STUDIO INFO */}
      <section className="py-20 sm:py-24 bg-[#FFF3F7]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white border border-black/10 p-8 sm:p-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7">
              <p className="text-xs uppercase tracking-[0.22em] text-[#D4AF37] font-semibold mb-3">
                Reserve Your Session
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-semibold text-[#080808] leading-tight mb-5 [text-wrap:balance]">
                Your next beauty moment starts here.
              </h2>
              <div className="space-y-2.5 text-sm text-neutral-700 mb-7">
                <p className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{settings.address}</span>
                </p>
                <p className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-[#FF2D7A] shrink-0" aria-hidden="true" />
                  <a
                    href={`tel:+${waNumber}`}
                    className="font-mono tabular-nums text-[#080808] font-semibold hover:text-[#FF2D7A]"
                  >
                    {settings.phoneDisplay || '0712 020 151'}
                  </a>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs uppercase tracking-[0.14em] font-semibold text-[#080808]">
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-[#FF2D7A] transition-colors"
                >
                  <Instagram className="w-4 h-4 text-[#FF2D7A]" aria-hidden="true" />
                  <span>Instagram</span>
                </a>
                <span className="text-neutral-300" aria-hidden="true">·</span>
                <a
                  href={settings.tiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#FF2D7A] transition-colors"
                >
                  TikTok
                </a>
                {settings.facebookUrl && (
                  <>
                    <span className="text-neutral-300" aria-hidden="true">·</span>
                    <a
                      href={settings.facebookUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#FF2D7A] transition-colors"
                    >
                      Facebook
                    </a>
                  </>
                )}
                <span className="text-neutral-300" aria-hidden="true">·</span>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#FF2D7A] transition-colors"
                >
                  WhatsApp
                </a>
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col gap-3 lg:items-end">
              <Link
                to="/book"
                className="w-full lg:w-auto inline-flex items-center justify-center gap-2.5 px-9 py-4 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold tracking-[0.16em] uppercase transition-colors whitespace-nowrap"
              >
                <span>BOOK AN APPOINTMENT</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/contact"
                className="w-full lg:w-auto inline-flex items-center justify-center px-9 py-4 border border-black/15 hover:border-[#080808] text-[#080808] text-xs font-semibold tracking-[0.16em] uppercase transition-colors whitespace-nowrap"
              >
                Directions &amp; Opening Hours
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
