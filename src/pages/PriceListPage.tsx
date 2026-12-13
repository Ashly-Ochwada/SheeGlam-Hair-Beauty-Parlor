import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import { PageMeta } from '../components/PageMeta';
import { useSalon } from '../context/SalonContext';

const EXPRESS_MASSAGES = [
  { name: 'Indian Head & Back Relief', min30: 900, min45: 1200 },
  { name: 'Foot & Leg Rejuvenation (Reflexology)', min30: 1000, min45: 1300 },
  { name: 'Swedish Back Massage (Upper Body Focus)', min30: 1300, min45: 1800 },
  { name: 'Deep Tissue (Focused Area Only)', min30: 1600, min45: 2200 },
];

const FULL_BODY_MASSAGES = [
  { name: 'Swedish Full Body Massage', min60: 3000, min90: 4000 },
  { name: 'Aromatherapy Relaxation Massage', min60: 3200, min90: 4200 },
  { name: 'Deep Tissue Muscle Release', min60: 3800, min90: 4800 },
  { name: 'Hot Stone Therapy', min60: 4200, min90: 5200 },
];

export function PriceListPage() {
  const { services } = useSalon();
  const massageService = services.find((s) => s.id === 'massage' && s.isActive);
  const waxingService = services.find((s) => s.id === 'waxing' && s.isActive);
  const otherServices = services.filter(
    (s) => s.id !== 'massage' && s.id !== 'waxing' && s.isActive
  );

  const waxingGroups = waxingService
    ? (Array.from(
        new Set(waxingService.treatments.map((t) => t.group || 'Waxing'))
      ) as string[])
    : [];

  return (
    <div className="bg-white min-h-screen">
      <PageMeta
        title="Price List (KES) | SheeGlam Hair & Beauty Parlour"
        description="Official Kenyan Shilling (KES) rate menu for Nails, Waxing, Men's Waxing, Vajacial, Facials, Dreadlocks, Lashes, Makeup, and Massage at SheeGlam Roysambu."
      />

      {/* Header */}
      <section className="bg-[#080808] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="max-w-2xl">
            <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold mb-3">
              Curated Rate Ledger · KES
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-white tracking-tight mb-4">
              SheeGlam Price List
            </h1>
            <p className="text-base text-neutral-300 leading-relaxed">
              Transparent Kenyan Shilling pricing across Nails, Lashes, Waxing, Vajacial, Massages,
              Dreadlocks, Facials, and Makeup. Bespoke hairstyles and custom design work are quoted
              upon consultation.
            </p>
          </div>
          <Link
            to="/book"
            className="inline-flex items-center justify-center gap-2 px-7 py-4 bg-[#FF2D7A] hover:bg-white hover:text-[#080808] text-white text-xs font-semibold uppercase tracking-[0.16em] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Book Appointment</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-16">
        {/* Dedicated Waxing, Men's Waxing & Vajacial Showcase */}
        {waxingService && (
          <section className="bg-[#080808] text-white border border-black/10 p-6 sm:p-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-white/15 mb-10">
              <div>
                <p className="text-xs uppercase tracking-[0.22em] text-[#D4AF37] font-semibold mb-2">
                  Category {waxingService.code} · Smooth Skin &amp; Intimate Care
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-semibold text-white">
                  Waxing, Men&rsquo;s Waxing &amp; Vajacial
                </h2>
              </div>
              <Link
                to="/book?service=waxing"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-[#FF2D7A] hover:bg-white hover:text-[#080808] text-white text-xs font-semibold uppercase tracking-[0.16em] transition-colors whitespace-nowrap shrink-0"
              >
                <span>BOOK WAXING OR VAJACIAL</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
              {waxingGroups.map((groupName) => (
                <div key={groupName}>
                  <h3 className="text-xs uppercase tracking-[0.18em] text-[#FF2D7A] font-semibold mb-4">
                    {groupName === "Women's Waxing" ? 'Waxing' : groupName}
                  </h3>
                  <ul className="divide-y divide-white/12 border-t border-b border-white/12 text-sm">
                    {waxingService.treatments
                      .filter((t) => (t.group || 'Waxing') === groupName)
                      .map((t) => (
                        <li
                          key={t.id}
                          className="py-3.5 flex items-center justify-between gap-4"
                        >
                          <span className="text-white font-medium">{t.name}</span>
                          <span className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-[#D4AF37] whitespace-nowrap">
                            {typeof t.priceKes === 'number'
                              ? t.priceLabel || `KES ${t.priceKes.toLocaleString()}`
                              : t.priceLabel || 'Price upon consultation'}
                          </span>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>

            {/* Complimentary Steaming Offers from Official Pricelist */}
            <div className="mt-10 pt-8 border-t border-white/15 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-5 bg-white/5 border border-[#FF2D7A]/40 flex items-start gap-3.5">
                <Sparkles className="w-5 h-5 text-[#FF2D7A] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-[#D4AF37] font-semibold mb-1">
                    Complimentary Package Bonus
                  </p>
                  <p className="text-sm text-white">
                    Get both <strong>Brazilian</strong> and <strong>Full Vajacial</strong> and get a{' '}
                    <strong className="text-[#FF2D7A]">Free Steaming</strong>.
                  </p>
                </div>
              </div>
              <div className="p-5 bg-white/5 border border-[#D4AF37]/40 flex items-start gap-3.5">
                <Sparkles className="w-5 h-5 text-[#D4AF37] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-[#D4AF37] font-semibold mb-1">
                    Complimentary Ritual
                  </p>
                  <p className="text-sm text-white">
                    Enjoy <strong className="text-[#FF2D7A]">Free Body Steaming</strong> after a
                    body scrub session.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Dedicated Massage Editorial Menu */}
        {massageService && (
          <section className="bg-[#FFF3F7] border border-black/10 p-6 sm:p-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-black/10 mb-10">
              <div>
                <p className="text-xs uppercase tracking-[0.22em] text-[#FF2D7A] font-semibold mb-2">
                  Category {massageService.code} · Spa &amp; Holistic Therapy
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-semibold text-[#080808]">
                  Massage Treatments
                </h2>
              </div>
              <Link
                to="/book?service=massage"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-[#080808] hover:bg-[#FF2D7A] text-white text-xs font-semibold uppercase tracking-[0.16em] transition-colors whitespace-nowrap shrink-0"
              >
                <span>BOOK YOUR MASSAGE</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
              {/* Express Massages */}
              <div>
                <h3 className="text-xs uppercase tracking-[0.18em] text-[#080808] font-semibold mb-4">
                  Express Massages
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-black/15 text-[11px] uppercase tracking-wider text-neutral-500">
                        <th className="py-3 pr-4 font-semibold">Treatment</th>
                        <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">
                          30 Min
                        </th>
                        <th className="py-3 pl-3 font-semibold text-right whitespace-nowrap">
                          45 Min
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/10 text-sm">
                      {EXPRESS_MASSAGES.map((row) => (
                        <tr key={row.name}>
                          <td className="py-4 pr-4 text-[#080808] font-medium">{row.name}</td>
                          <td className="py-4 px-3 text-right font-mono tabular-nums text-neutral-700 whitespace-nowrap">
                            KES {row.min30.toLocaleString()}
                          </td>
                          <td className="py-4 pl-3 text-right font-mono tabular-nums font-semibold text-[#080808] whitespace-nowrap">
                            KES {row.min45.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Full Body Treatments */}
              <div>
                <h3 className="text-xs uppercase tracking-[0.18em] text-[#080808] font-semibold mb-4">
                  Full Body Treatments
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-black/15 text-[11px] uppercase tracking-wider text-neutral-500">
                        <th className="py-3 pr-4 font-semibold">Treatment</th>
                        <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">
                          60 Min
                        </th>
                        <th className="py-3 pl-3 font-semibold text-right whitespace-nowrap">
                          90 Min
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/10 text-sm">
                      {FULL_BODY_MASSAGES.map((row) => (
                        <tr key={row.name}>
                          <td className="py-4 pr-4 text-[#080808] font-medium">{row.name}</td>
                          <td className="py-4 px-3 text-right font-mono tabular-nums text-neutral-700 whitespace-nowrap">
                            KES {row.min60.toLocaleString()}
                          </td>
                          <td className="py-4 pl-3 text-right font-mono tabular-nums font-semibold text-[#080808] whitespace-nowrap">
                            KES {row.min90.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Editorial Columns for Nails, Facials, Dreadlocks, Lashes, Makeup & Hair */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
          {otherServices.map((service) => (
            <section
              key={service.id}
              className="border-t-2 border-[#080808] pt-6 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-end justify-between gap-4 pb-5 border-b border-black/10 mb-2">
                  <div>
                    <p className="text-xs text-[#FF2D7A] font-semibold uppercase tracking-[0.18em] mb-1">
                      Category {service.code}
                    </p>
                    <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808]">
                      {service.name}
                    </h2>
                  </div>
                  <Link
                    to={`/book?service=${service.id}`}
                    className="px-4 py-2 border border-black/15 hover:bg-[#FF2D7A] hover:border-[#FF2D7A] hover:text-white text-xs font-semibold uppercase tracking-wider text-[#080808] transition-colors whitespace-nowrap"
                  >
                    Book {service.name}
                  </Link>
                </div>

                <ul className="divide-y divide-black/10 text-sm">
                  {service.treatments.map((t) => (
                    <li
                      key={t.id}
                      className="py-3.5 flex items-center justify-between gap-4"
                    >
                      <span className="text-[#080808] font-medium">{t.name}</span>
                      <span
                        className={`font-mono tabular-nums text-xs sm:text-sm whitespace-nowrap ${
                          typeof t.priceKes === 'number'
                            ? 'font-semibold text-[#080808]'
                            : 'text-neutral-600'
                        }`}
                      >
                        {typeof t.priceKes === 'number'
                          ? t.priceLabel || `KES ${t.priceKes.toLocaleString()}`
                          : t.priceLabel || 'Price upon consultation'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          ))}
        </div>

        {/* Pricing Disclaimer */}
        <div className="p-6 bg-[#FFF3F7] border border-black/10 text-center">
          <p className="text-sm text-neutral-700">
            Please note that prices are subject to change. Custom hairstyles, Builder Gel or Gum
            Gel tip length variations, and loc styling or maintenance require confirmation upon
            consultation.
          </p>
        </div>
      </div>
    </div>
  );
}
