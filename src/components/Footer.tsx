import { Link } from 'react-router-dom';
import { Instagram, MapPin, Phone } from 'lucide-react';
import { useSalon } from '../context/SalonContext';
import { DayKey, LOGO_IMAGE_PATH } from '../types/salon';

const SUMMARY_DAYS: { key: DayKey; label: string }[] = [
  { key: 'monday', label: 'Monday' },
  { key: 'friday', label: 'Friday' },
  { key: 'saturday', label: 'Saturday' },
  { key: 'sunday', label: 'Sunday' },
];

export function Footer() {
  const { settings } = useSalon();
  const waNumber = settings.whatsappNumber || '254712020151';
  const waHref = `https://wa.me/${waNumber}`;

  return (
    <footer className="bg-[#080808] border-t border-white/10 text-neutral-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12">
          {/* Brand Column */}
          <div>
            <Link to="/" className="inline-flex items-center gap-3 mb-5">
              <img
                src={LOGO_IMAGE_PATH}
                alt="SheeGlam Hair and Beauty Parlour"
                className="h-12 w-auto object-contain"
              />
              <div>
                <p className="font-display text-2xl font-semibold text-white">
                  Shee<span className="text-[#D4AF37]">Glam</span>
                </p>
                <p className="text-xs text-neutral-400">Hair &amp; Beauty Parlour</p>
              </div>
            </Link>
            <p className="font-display italic text-xl text-[#D4AF37] mb-3">
              We Style While You Smile.
            </p>
            <p className="text-sm text-neutral-400 leading-relaxed">
              A contemporary luxury hair, nail, lash, skincare, and massage sanctuary on TRM Drive,
              Roysambu.
            </p>
          </div>

          {/* Explore Links */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#D4AF37] mb-5">
              Navigate
            </h3>
            <ul className="space-y-3 text-sm">
              <li>
                <Link to="/services" className="hover:text-white transition-colors">
                  Services
                </Link>
              </li>
              <li>
                <Link to="/gallery" className="hover:text-white transition-colors">
                  Our Work
                </Link>
              </li>
              <li>
                <Link to="/price-list" className="hover:text-white transition-colors">
                  Price List (KES)
                </Link>
              </li>
              <li>
                <Link to="/book" className="text-[#FF2D7A] font-medium hover:text-white transition-colors">
                  Book Appointment
                </Link>
              </li>
              <li>
                <Link to="/track" className="hover:text-white transition-colors">
                  Track My Booking
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-white transition-colors">
                  About SheeGlam
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-white transition-colors">
                  Contact &amp; Directions
                </Link>
              </li>
            </ul>
          </div>

          {/* Visit & Contact */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#D4AF37] mb-5">
              Parlour Address
            </h3>
            <div className="space-y-3.5 text-sm text-neutral-400">
              <p className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{settings.address}</span>
              </p>
              <p className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#FF2D7A] shrink-0" aria-hidden="true" />
                <a
                  href={`tel:+${waNumber}`}
                  className="font-mono tabular-nums text-white hover:text-[#D4AF37] transition-colors"
                >
                  {settings.phoneDisplay || '0712 020 151'}
                </a>
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-3 text-xs uppercase tracking-wider">
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-neutral-300 hover:text-[#FF2D7A] transition-colors"
                >
                  <Instagram className="w-4 h-4" aria-hidden="true" />
                  <span>Instagram</span>
                </a>
                <span className="text-neutral-600" aria-hidden="true">·</span>
                <a
                  href={settings.tiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-neutral-300 hover:text-[#D4AF37] transition-colors"
                >
                  TikTok
                </a>
                {settings.facebookUrl && (
                  <>
                    <span className="text-neutral-600" aria-hidden="true">·</span>
                    <a
                      href={settings.facebookUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-neutral-300 hover:text-[#FF2D7A] transition-colors"
                    >
                      Facebook
                    </a>
                  </>
                )}
                <span className="text-neutral-600" aria-hidden="true">·</span>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-neutral-300 hover:text-[#FF2D7A] transition-colors"
                >
                  WhatsApp
                </a>
              </div>
            </div>
          </div>

          {/* Salon Hours */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#D4AF37] mb-5">
              Opening Hours
            </h3>
            <ul className="space-y-2.5 text-sm text-neutral-400 tabular-nums">
              {SUMMARY_DAYS.map(({ key, label }) => {
                const hours = settings.workingHours[key];
                return (
                  <li key={key} className="flex justify-between gap-4">
                    <span>{label === 'Monday' ? 'Mon – Thu' : label}</span>
                    <span className="font-mono text-neutral-200">
                      {hours?.closed ? 'Closed' : `${hours?.open} – ${hours?.close}`}
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-6 pt-4 border-t border-white/10">
              <Link
                to="/admin"
                className="text-xs text-neutral-400 hover:text-[#D4AF37] transition-colors"
              >
                Salon Staff &amp; Admin Portal
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-14 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-500">
          <p>
            &copy; {new Date().getFullYear()} SheeGlam Hair &amp; Beauty Parlour. All rights reserved.
          </p>
          <p>Boon Apartments, TRM Drive · Opposite TRM · Roysambu, Nairobi</p>
        </div>
      </div>
    </footer>
  );
}
