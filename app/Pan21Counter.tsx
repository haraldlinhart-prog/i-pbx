'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

const DEFAULT_ID = '1E0C8B';

/**
 * PAN21 visitor counter (pan21counter.de). Rendered in the root layout so every page is counted;
 * the script is reloaded on each route change so in-app navigation counts like a full page load.
 */
export default function Pan21Counter() {
  const pathname = usePathname();

  useEffect(() => {
    const script = document.createElement('script');
    script.src = 'https://www.pan21counter.de/c.js?id=' + (DEFAULT_ID);
    script.async = true;
    document.body.appendChild(script);
    return () => script.remove();
  }, [pathname]);

  return (
    <div style={{ display: 'flex', justifyContent: 'center', margin: '16px 0' }}>
      <div id="pan21counter" />
    </div>
  );
}
