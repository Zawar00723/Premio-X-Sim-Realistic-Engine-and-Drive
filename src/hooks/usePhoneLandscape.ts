import { useEffect, useState } from 'react';

const PHONE_LANDSCAPE_QUERY =
  '(orientation: landscape) and (max-height: 540px) and (max-width: 1024px)';

export function usePhoneLandscape(): boolean {
  const [isPhoneLandscape, setIsPhoneLandscape] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(PHONE_LANDSCAPE_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia(PHONE_LANDSCAPE_QUERY);
    const update = () => setIsPhoneLandscape(mq.matches);
    update();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  return isPhoneLandscape;
}
