import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Bell, Menu, X } from 'lucide-react';
import { useSalon } from '../context/SalonContext';
import { LOGO_IMAGE_PATH } from '../types/salon';

const NAV_ITEMS = [
  { to: '/', label: 'Home' },
  { to: '/services', label: 'Services' },
  { to: '/gallery', label: 'Our Work' },
  { to: '/price-list', label: 'Price List' },
  { to: '/track', label: 'Track Booking' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];

export function Navbar() {
  const { settings, isAdmin, pendingBookingsCount } = useSalon();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 h-16 sm:h-[72px] bg-white/95 backdrop-blur-md border-b border-black/10">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">
        {/* Zone 1: Brand mark (single-line, zero subtitle clutter) */}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2D7A]"
        >
          <img
            src={LOGO_IMAGE_PATH}
            alt="SheeGlam Hair and Beauty Parlour"
            className="h-10 sm:h-11 w-auto object-contain shrink-0"
          />
          <span className="font-display text-2xl font-semibold tracking-tight text-[#080808]">
            Shee<span className="text-[#D4AF37]">Glam</span>
          </span>
        </Link>

        {/* Zone 2: Refined typography navigation links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-5 xl:gap-6 text-xs tracking-[0.13em] uppercase font-medium text-neutral-600"
        >
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors duration-150 ${
                  isActive
                    ? 'text-[#080808] border-[#FF2D7A]'
                    : 'border-transparent hover:text-[#080808] hover:border-[#D4AF37]'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Zone 3: Primary Action + Live Admin Alert Link + Mobile Trigger */}
        <div className="flex items-center gap-2.5 shrink-0">
          {isAdmin && (
            <Link
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center gap-2 px-3 py-2 border border-black/15 bg-[#FFF3F7] hover:border-[#FF2D7A] text-[#080808] text-xs font-semibold tracking-[0.1em] uppercase transition-colors whitespace-nowrap shrink-0"
              title="Open Admin Dashboard"
            >
              <Bell className="w-3.5 h-3.5 text-[#FF2D7A]" aria-hidden="true" />
              <span className="hidden sm:inline">Admin</span>
              {pendingBookingsCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 bg-[#FF2D7A] text-white font-mono text-[11px] font-bold">
                  {pendingBookingsCount}
                </span>
              )}
            </Link>
          )}

          <Link
            to="/book"
            className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold tracking-[0.12em] uppercase transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2D7A]"
          >
            Book Appointment
          </Link>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden inline-flex items-center justify-center w-11 h-11 border border-black/15 bg-white text-[#080808] hover:border-[#FF2D7A] transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-x-0 top-16 bottom-0 z-50 bg-white border-t border-black/10 overflow-y-auto">
          <nav
            aria-label="Mobile Navigation"
            className="max-w-lg mx-auto px-6 py-8 flex flex-col divide-y divide-black/8"
          >
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `min-h-[52px] flex items-center justify-between py-3 font-display text-2xl transition-colors ${
                    isActive
                      ? 'text-[#FF2D7A] font-semibold'
                      : 'text-[#080808] hover:text-[#FF2D7A]'
                  }`
                }
              >
                <span>{item.label}</span>
              </NavLink>
            ))}

            <div className="pt-6 border-t-0">
              <Link
                to="/book"
                onClick={() => setMobileOpen(false)}
                className="min-h-[52px] flex items-center justify-center bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold tracking-[0.14em] uppercase transition-colors"
              >
                Book Your Experience
              </Link>
            </div>

            <div className="mt-8 pt-6 border-t border-black/10 flex items-center justify-between text-sm text-neutral-600">
              <a
                href={`tel:+${settings.whatsappNumber || '254712020151'}`}
                className="text-[#080808] font-mono tabular-nums hover:text-[#FF2D7A] transition-colors"
              >
                {settings.phoneDisplay || '0712 020 151'}
              </a>
              <Link
                to="/admin"
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center gap-2 text-neutral-600 hover:text-[#080808] transition-colors"
              >
                <span>Admin Portal</span>
                {isAdmin && pendingBookingsCount > 0 && (
                  <span className="inline-flex items-center justify-center px-1.5 py-0.5 bg-[#FF2D7A] text-white font-mono text-[11px] font-bold">
                    {pendingBookingsCount}
                  </span>
                )}
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
