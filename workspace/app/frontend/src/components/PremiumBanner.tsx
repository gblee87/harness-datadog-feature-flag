import { useEffect } from 'react';
import { trackAction } from '../datadog';

interface PremiumBannerProps {
  onImpression?: () => void;
  onClick?: () => void;
}

export default function PremiumBanner({ onImpression, onClick }: PremiumBannerProps) {
  useEffect(() => {
    trackAction('banner_impression', { variant: 'premium' });
    onImpression?.();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClick = () => {
    trackAction('banner_click', { variant: 'premium' });
    onClick?.();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="w-full rounded-xl gradient-premium p-6 text-white shadow-lg transition-transform hover:scale-[1.01] focus:outline-none focus:ring-2 focus:ring-purple-400 focus:ring-offset-2"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456z" />
            </svg>
          </div>
          <div className="text-left">
            <p className="text-lg font-bold">20% OFF for VIP Members</p>
            <p className="text-sm text-purple-100">Exclusive premium discount on all plans</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-white/20 px-4 py-1.5 text-sm font-semibold">
            Claim Now
          </span>
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
          </svg>
        </div>
      </div>
    </button>
  );
}
