import { useEffect } from 'react';
import { trackAction } from '../datadog';

interface StandardBannerProps {
  onImpression?: () => void;
  onClick?: () => void;
}

export default function StandardBanner({ onImpression, onClick }: StandardBannerProps) {
  useEffect(() => {
    trackAction('banner_impression', { variant: 'standard' });
    onImpression?.();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClick = () => {
    trackAction('banner_click', { variant: 'standard' });
    onClick?.();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="w-full rounded-xl gradient-standard p-6 text-white shadow-lg transition-transform hover:scale-[1.01] focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 6h.008v.008H6V6z" />
            </svg>
          </div>
          <div className="text-left">
            <p className="text-lg font-bold">5% OFF Today</p>
            <p className="text-sm text-blue-100">Limited time offer for all users</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-white/20 px-4 py-1.5 text-sm font-semibold">
            Learn More
          </span>
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
          </svg>
        </div>
      </div>
    </button>
  );
}
