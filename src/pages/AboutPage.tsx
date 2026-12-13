import { Link } from 'react-router-dom';
import { ArrowRight, Coffee, Heart, Instagram, MapPin, MessageCircle, Phone, Sparkles, Wifi, Wine } from 'lucide-react';
import { PageMeta } from '../components/PageMeta';
import { SafeImage } from '../components/SafeImage';
import { useSalon } from '../context/SalonContext';
import { HERO_IMAGE_PATH, STUDIO_INTERIOR_IMAGE_PATH } from '../types/salon';

const ABOUT_SERVICES = [
  {
    name: 'Hair',
    detail: 'Styling, braiding and wig installation.',
    href: '/services#hair',
  },
  {
    name: 'Nails',
    detail: 'Gel, builder gel, gum gel, Gel-X, manicures and pedicures.',
    href: '/services#nails',
  },
  {
    name: 'Lashes',
    detail: 'Professional eyelash extensions.',
    href: '/services#lashes',
  },
  {
    name: 'Waxing',
    detail: 'Professional waxing services for both women and men.',
    href: '/services#waxing',
  },
  {
    name: 'Skincare',
    detail: 'Facials and vajacials.',
    href: '/services#facials',
  },
  {
    name: 'Massage',
    detail: 'Relaxing and therapeutic massage treatments.',
    href: '/services#massage',
  },
  {
    name: 'Makeup',
    detail: 'Professional makeup for everyday looks and special occasions.',
    href: '/services#makeup',
  },
];

const EXPERIENCE_PILLARS = [
  {
    num: '01.',
    text: 'Skilled professionals committed to quality and hygiene.',
    icon: Sparkles,
  },
  {
    num: '02.',
    text: 'Affordable beauty services without compromising standards.',
    icon: Heart,
  },
  {
    num: '03.',
    text: 'Complimentary tea or coffee for every client.',
    icon: Coffee,
  },
  {
    num: '04.',
    text: 'Wine served during selected premium services, including pedicures and full-body waxing.',
    icon: Wine,
  },
  {
    num: '05.',
    text: 'Free Wi-Fi to keep you connected while you unwind.',
    icon: Wifi,
  },
  {
    num: '06.',
    text: 'Friendly, personalized service that makes every client feel welcome.',
    icon: Heart,
  },
  {
    num: '07.',
    text: 'A convenient location near TRM Mall in Roysambu.',
    icon: MapPin,
  },
];

export function AboutPage() {
  const { settings } = useSalon();
  const waNumber = settings.whatsappNumber || '254712020151';
  const phoneDisplay = settings.phoneDisplay || '0712 020 151';

  return (
    <div className="bg-white min-h-screen">
      <PageMeta
        title="About SheeGlam | Hair & Beauty Parlour in Roysambu"
        description="At SheeGlam Hair & Beauty Parlour on TRM Drive, Roysambu, beauty is more than just how you look; it's about how you feel. We Style While You Smile."
      />

      {/* Editorial Header */}
      <section className="bg-[#080808] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold mb-3">
            About SheeGlam · Roysambu, Nairobi
          </p>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-white tracking-tight max-w-3xl [text-wrap:balance]">
            We Style While You Smile.
          </h1>
        </div>
      </section>

      {/* Brand Story Split */}
      <section className="py-16 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-[#FF2D7A] font-semibold mb-3">
                  The Parlour Philosophy
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808] leading-tight mb-6 [text-wrap:balance]">
                  More than how you look—how you feel when you walk out our doors.
                </h2>
                <p className="text-base text-neutral-700 leading-relaxed mb-5">
                  At <strong className="font-semibold text-[#080808]">SheeGlam Hair &amp; Beauty Parlour</strong>,
                  beauty is more than just how you look; it&rsquo;s about how you feel when you
                  walk out our doors.
                </p>
                <p className="text-base text-neutral-700 leading-relaxed mb-5">
                  We are dedicated to helping every client look and feel their best through quality
                  beauty services delivered by skilled professionals. We believe everyone deserves to
                  feel beautiful, confident and cared for without having to compromise on
                  affordability or quality.
                </p>
                <p className="text-base text-neutral-700 leading-relaxed mb-8">
                  Our salon brings together professional expertise, personalized customer care and a
                  relaxing atmosphere to create an experience worth coming back for. Whether
                  you&rsquo;re refreshing your hairstyle, treating yourself to a manicure, getting
                  ready for a special occasion or simply taking a moment to unwind, SheeGlam is here
                  to make you feel special.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-6 border-t border-black/10">
                <Link
                  to="/book"
                  className="inline-flex items-center gap-2 px-7 py-3.5 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                >
                  <span>Book Your Experience</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/price-list"
                  className="inline-flex items-center px-7 py-3.5 border border-black/15 hover:border-[#080808] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                >
                  View Price List (KES)
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6 grid grid-cols-2 gap-4 items-stretch">
              <div className="aspect-[3/4] overflow-hidden bg-[#FFF3F7]">
                <SafeImage
                  src={HERO_IMAGE_PATH}
                  alt="SheeGlam beauty artistry"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="aspect-[3/4] overflow-hidden bg-[#FFF3F7] mt-8">
                <SafeImage
                  src={STUDIO_INTERIOR_IMAGE_PATH}
                  alt="SheeGlam Hair & Beauty Parlour interior in Roysambu"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Our Services Overview */}
      <section className="py-16 sm:py-24 bg-[#FFF3F7] border-t border-black/8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-black/10 mb-10">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-[#FF2D7A] font-semibold mb-2">
                Under One Roof
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-semibold text-[#080808]">
                Our Services
              </h2>
            </div>
            <p className="text-sm text-neutral-700 max-w-md">
              We offer a comprehensive range of beauty and self-care services under one roof:
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {ABOUT_SERVICES.map((item, idx) => (
              <Link
                key={item.name}
                to={item.href}
                className="group bg-white border border-black/10 hover:border-[#FF2D7A] p-6 flex flex-col justify-between transition-colors"
              >
                <div>
                  <span className="font-mono text-xs text-[#D4AF37] font-semibold block mb-2">
                    0{idx + 1}.
                  </span>
                  <h3 className="font-display text-2xl font-semibold text-[#080808] group-hover:text-[#FF2D7A] transition-colors mb-2">
                    {item.name}
                  </h3>
                  <p className="text-sm text-neutral-600 leading-relaxed">{item.detail}</p>
                </div>
                <span className="mt-6 pt-3 border-t border-black/10 inline-flex items-center justify-between text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] group-hover:text-[#FF2D7A]">
                  <span>Explore {item.name}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* The SheeGlam Experience */}
      <section className="py-16 sm:py-24 bg-[#080808] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5">
              <p className="text-xs uppercase tracking-[0.22em] text-[#FF2D7A] font-semibold mb-2">
                Hospitality &amp; Craft
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-semibold text-white tracking-tight mb-5 [text-wrap:balance]">
                The SheeGlam Experience
              </h2>
              <p className="text-base text-neutral-300 leading-relaxed mb-6">
                What makes a visit to SheeGlam special is the attention we give to the little things.
              </p>
              <p className="font-display italic text-2xl text-[#D4AF37] leading-snug">
                &ldquo;We want every visit to feel like time well spent, not just another salon
                appointment.&rdquo;
              </p>
            </div>

            <div className="lg:col-span-7 divide-y divide-white/12 border-t border-b border-white/12">
              {EXPERIENCE_PILLARS.map((item) => (
                <div key={item.num} className="py-5 flex items-start gap-5">
                  <span className="font-mono text-sm text-[#D4AF37] tabular-nums pt-0.5 shrink-0">
                    {item.num}
                  </span>
                  <p className="text-sm sm:text-base text-neutral-200 leading-relaxed">
                    {item.text}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Mission, Vision & Visit Us */}
      <section className="py-16 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="bg-[#FFF3F7] border border-black/10 p-8 sm:p-10">
              <p className="text-xs uppercase tracking-[0.2em] text-[#FF2D7A] font-semibold mb-2">
                Purpose
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808] mb-4">
                Our Mission
              </h2>
              <p className="text-base text-neutral-700 leading-relaxed">
                To empower confidence through exceptional beauty and self-care services that enhance
                every client&rsquo;s natural beauty while creating memorable, welcoming and
                personalized experiences.
              </p>
            </div>

            <div className="bg-[#FFF3F7] border border-black/10 p-8 sm:p-10">
              <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF37] font-semibold mb-2">
                Aspiration
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808] mb-4">
                Our Vision
              </h2>
              <p className="text-base text-neutral-700 leading-relaxed">
                To become one of Nairobi&rsquo;s most trusted and recognized beauty brands,
                celebrated for quality, professionalism, innovation and outstanding customer
                satisfaction.
              </p>
            </div>
          </div>

          <div className="border border-black/12 bg-white p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <p className="text-xs uppercase tracking-[0.22em] text-[#FF2D7A] font-semibold">
                Visit Us
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#080808]">
                SheeGlam Hair &amp; Beauty Parlour
              </h2>
              <p className="text-sm sm:text-base text-neutral-700">
                Boon Apartments, TRM Drive, Roysambu, Nairobi, Kenya.
              </p>
              <p className="flex items-center gap-2.5 text-sm sm:text-base text-[#080808]">
                <Phone className="w-4 h-4 text-[#FF2D7A] shrink-0" aria-hidden="true" />
                <span>
                  <strong className="font-semibold">Phone / WhatsApp:</strong>{' '}
                  <a
                    href={`tel:+${waNumber}`}
                    className="font-mono font-semibold hover:text-[#FF2D7A] transition-colors"
                  >
                    {phoneDisplay}
                  </a>
                </span>
              </p>
              <p className="text-sm sm:text-base text-neutral-700 pt-1">
                Come in for the beauty services you love. Leave with the confidence you deserve.
              </p>
              <p className="font-display italic text-xl text-[#D4AF37]">
                SheeGlam &mdash; We Style While You Smile.
              </p>
            </div>

            <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col gap-3 lg:items-end">
              <Link
                to="/book"
                className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
              >
                <span>Book Appointment</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <a
                href={`https://wa.me/${waNumber}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 border border-black/15 hover:border-[#FF2D7A] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-[#FF2D7A]" aria-hidden="true" />
                <span>WhatsApp {phoneDisplay}</span>
              </a>
              <div className="flex flex-wrap items-center gap-4 pt-2 text-xs uppercase tracking-wider text-neutral-600">
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-[#FF2D7A] transition-colors"
                >
                  <Instagram className="w-3.5 h-3.5 text-[#FF2D7A]" aria-hidden="true" />
                  <span>Instagram</span>
                </a>
                <span aria-hidden="true">·</span>
                <a
                  href={settings.tiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#080808] transition-colors"
                >
                  TikTok
                </a>
                {settings.facebookUrl && (
                  <>
                    <span aria-hidden="true">·</span>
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
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
