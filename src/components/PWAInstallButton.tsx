import { Download, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'light' | 'dark';
}

export default function PWAInstallButton({ variant = 'light' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const buttonClasses =
    variant === 'dark'
      ? 'inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-white/25 bg-white/8 text-xs font-medium text-white hover:bg-white/15 transition-colors cursor-pointer'
      : 'inline-flex items-center gap-2 px-4 py-3 min-h-[46px] rounded-lg border border-[#0E5A36]/30 bg-white text-sm font-medium text-[#0E5A36] hover:bg-[#0E5A36]/5 transition-colors cursor-pointer';

  if (isInstallable) {
    return (
      <button type="button" onClick={install} className={buttonClasses}>
        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button type="button" onClick={() => setShowIOSGuide(true)} className={buttonClasses}>
          <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Install on iPhone</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Install Embassy Food Canteen on iOS"
          >
            <div className="w-full max-w-sm rounded-xl bg-[#FFFBF5] border border-[#1B1715]/15 p-6 shadow-xl text-[#1B1715]">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display text-lg font-semibold">
                  Save Embassy App to Home Screen
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close instructions"
                  className="p-1 rounded-md text-[#574D47] hover:text-[#1B1715] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-[#574D47] list-decimal list-inside">
                <li>
                  Tap the <strong className="text-[#1B1715]">Share</strong> icon in your Safari
                  toolbar.
                </li>
                <li>
                  Scroll down and select{' '}
                  <strong className="text-[#1B1715]">Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong className="text-[#1B1715]">Add</strong> for instant menu access and
                  reordering in Osogbo.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full py-2.5 rounded-lg bg-[#0E5A36] text-white text-sm font-medium hover:bg-[#0A4328] cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
