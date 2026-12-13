import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, ExternalLink, Instagram, MapPin, MessageCircle, Phone } from 'lucide-react';
import { PageMeta } from '../components/PageMeta';
import { useSalon } from '../context/SalonContext';
import { DayKey } from '../types/salon';

const DAY_LABELS: { key: DayKey; label: string }[] = [
  { key: 'monday', label: 'Monday' },
  { key: 'tuesday', label: 'Tuesday' },
  { key: 'wednesday', label: 'Wednesday' },
  { key: 'thursday', label: 'Thursday' },
  { key: 'friday', label: 'Friday' },
  { key: 'saturday', label: 'Saturday' },
  { key: 'sunday', label: 'Sunday' },
];

export function ContactPage() {
  const { settings } = useSalon();
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('General Beauty Inquiry');
  const [message, setMessage] = useState('');

  const waNumber = settings.whatsappNumber || '254712020151';
  const composedText = `Hello SheeGlam Hair & Beauty Parlour! My name is ${
    name.trim() || 'a client'
  }.\nTopic: ${topic}\n${message.trim() || 'I would like more information about booking.'}`;
  const composedWaHref = `https://wa.me/${waNumber}?text=${encodeURIComponent(composedText)}`;

  const mapsQuery = encodeURIComponent(
    'Boon Apartments, TRM Drive, Opposite TRM, Roysambu, Nairobi, Kenya'
  );

  return (
    <div className="bg-white min-h-screen">
      <PageMeta
        title="Contact & Directions | SheeGlam Hair & Beauty Parlour"
        description="Visit SheeGlam at Boon Apartments, TRM Drive, Opposite TRM, beside TRM Car Yard, Roysambu, Nairobi. Call or WhatsApp 0712 020 151."
      />

      {/* Editorial Header */}
      <section className="bg-[#080808] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold mb-3">
            Roysambu · TRM Drive
          </p>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-white tracking-tight mb-4">
            Contact &amp; Directions
          </h1>
          <p className="text-base text-neutral-300 max-w-2xl leading-relaxed">
            Find us at Boon Apartments opposite Thika Road Mall (TRM), call our desk on{' '}
            <span className="font-mono text-white">{settings.phoneDisplay || '0712 020 151'}</span>
            , or send a direct WhatsApp message below.
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left Column: Address, Telephone, Socials & Live Hours */}
          <div className="lg:col-span-6 space-y-8">
            <div className="bg-[#FFF3F7] border border-black/10 p-6 sm:p-10 space-y-6">
              <div className="flex items-start gap-4">
                <MapPin className="w-5 h-5 text-[#D4AF37] shrink-0 mt-1" aria-hidden="true" />
                <div>
                  <h2 className="text-xs uppercase tracking-[0.16em] font-semibold text-[#080808] mb-1.5">
                    Parlour Address
                  </h2>
                  <p className="text-sm sm:text-base text-neutral-700 leading-relaxed">
                    {settings.address}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4 pt-5 border-t border-black/10">
                <Phone className="w-5 h-5 text-[#FF2D7A] shrink-0 mt-1" aria-hidden="true" />
                <div>
                  <h2 className="text-xs uppercase tracking-[0.16em] font-semibold text-[#080808] mb-1">
                    Telephone &amp; WhatsApp
                  </h2>
                  <a
                    href={`tel:+${waNumber}`}
                    className="font-mono text-xl font-semibold text-[#080808] hover:text-[#FF2D7A] transition-colors"
                  >
                    {settings.phoneDisplay || '0712 020 151'}
                  </a>
                </div>
              </div>

              <div className="pt-5 border-t border-black/10 flex flex-wrap gap-3">
                <a
                  href={`https://wa.me/${waNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>WhatsApp Us</span>
                </a>
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 border border-black/15 bg-white hover:border-[#FF2D7A] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                >
                  <Instagram className="w-4 h-4 text-[#FF2D7A]" aria-hidden="true" />
                  <span>Instagram</span>
                </a>
                <a
                  href={settings.tiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 border border-black/15 bg-white hover:border-[#080808] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                >
                  <span>TikTok</span>
                </a>
                {settings.facebookUrl && (
                  <a
                    href={settings.facebookUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-3 border border-black/15 bg-white hover:border-[#FF2D7A] text-[#080808] text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                  >
                    <span>Facebook</span>
                  </a>
                )}
              </div>
            </div>

            {/* Live Admin-Configurable Opening Hours */}
            <div className="bg-white border border-black/12 p-6 sm:p-10">
              <div className="flex items-center gap-2.5 mb-6">
                <Clock className="w-5 h-5 text-[#D4AF37]" aria-hidden="true" />
                <h2 className="font-display text-3xl font-semibold text-[#080808]">
                  Business Opening Hours
                </h2>
              </div>
              <ul className="divide-y divide-black/10 text-sm tabular-nums">
                {DAY_LABELS.map(({ key, label }) => {
                  const hours = settings.workingHours[key];
                  return (
                    <li key={key} className="py-3 flex items-center justify-between">
                      <span className="text-neutral-700 font-medium">{label}</span>
                      <span className="font-mono text-[#080808]">
                        {hours?.closed ? 'Closed' : `${hours?.open} – ${hours?.close}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* Right Column: Concierge Message + Google Maps Location */}
          <div className="lg:col-span-6 space-y-8">
            <div className="bg-white border border-black/12 p-6 sm:p-10 space-y-5">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-[#FF2D7A] font-semibold mb-1">
                  Direct Concierge
                </p>
                <h2 className="font-display text-3xl font-semibold text-[#080808]">
                  Message Us on WhatsApp
                </h2>
                <p className="text-sm text-neutral-600 mt-1">
                  Compose your inquiry below to open a pre-filled WhatsApp conversation with our
                  Roysambu front desk.
                </p>
              </div>

              <div>
                <label
                  htmlFor="contact-name"
                  className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2"
                >
                  Your Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Purity Njeri"
                  className="w-full h-12 px-4 bg-white border border-black/20 text-[#080808] text-sm focus:outline-none focus:border-[#FF2D7A]"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-topic"
                  className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2"
                >
                  Topic
                </label>
                <select
                  id="contact-topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full h-12 px-4 bg-white border border-black/20 text-[#080808] text-sm focus:outline-none focus:border-[#FF2D7A]"
                >
                  <option value="General Beauty Inquiry">General Beauty Inquiry</option>
                  <option value="Hairstyle Consultation & Quote">
                    Hairstyle Consultation &amp; Quote
                  </option>
                  <option value="Bridal / Event Glam">Bridal / Event Glam</option>
                  <option value="Massage & Spa Availability">Massage &amp; Spa Availability</option>
                  <option value="Directions to Boon Apartments">
                    Directions to Boon Apartments
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="contact-message"
                  className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] mb-2"
                >
                  Message
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Ask about availability, custom hair styles, or directions..."
                  className="w-full px-4 py-3 bg-white border border-black/20 text-[#080808] text-sm focus:outline-none focus:border-[#FF2D7A]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <a
                  href={composedWaHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-7 py-3.5 bg-[#FF2D7A] hover:bg-[#080808] text-white text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Open in WhatsApp</span>
                </a>
                <Link
                  to="/book"
                  className="text-xs font-semibold uppercase tracking-[0.12em] text-[#080808] hover:text-[#FF2D7A] transition-colors"
                >
                  Or Book Online &rarr;
                </Link>
              </div>
            </div>

            {/* Embedded Google Map */}
            <div className="border border-black/12 bg-white overflow-hidden">
              <div className="px-6 py-4 bg-[#FFF3F7] border-b border-black/10 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#080808]">
                    Google Maps · TRM Drive, Roysambu
                  </p>
                  <p className="text-xs text-neutral-600">
                    Opposite TRM, beside TRM Car Yard
                  </p>
                </div>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${mapsQuery}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF2D7A] hover:text-[#080808] whitespace-nowrap"
                >
                  <span>Directions</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
              <iframe
                title="Map showing SheeGlam Hair and Beauty Parlour at Boon Apartments, TRM Drive, Roysambu"
                src={`https://maps.google.com/maps?q=${mapsQuery}&t=&z=16&ie=UTF8&iwloc=&output=embed`}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="w-full h-72 border-0"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
