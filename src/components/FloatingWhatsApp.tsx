import { MessageCircle } from 'lucide-react';
import { useSalon } from '../context/SalonContext';

export function FloatingWhatsApp() {
  const { settings } = useSalon();
  const waNumber = settings.whatsappNumber || '254712020151';
  const defaultMsg = encodeURIComponent(
    'Hello SheeGlam Hair & Beauty Parlour! I would like to inquire about booking an appointment.'
  );

  return (
    <a
      href={`https://wa.me/${waNumber}?text=${defaultMsg}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat and book with SheeGlam on WhatsApp"
      className="group fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 h-12 px-4 sm:px-5 bg-[#080808] hover:bg-[#FF2D7A] text-white shadow-xl shadow-black/25 border border-[#D4AF37]/50 hover:border-[#FF2D7A] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2D7A]"
    >
      <MessageCircle className="w-4 h-4 text-[#FF2D7A] group-hover:text-white shrink-0" aria-hidden="true" />
      <span className="hidden sm:inline text-xs font-semibold uppercase tracking-[0.12em] whitespace-nowrap">
        WhatsApp Concierge
      </span>
    </a>
  );
}
