import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export default function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#1B1715] border border-[#D4821A]/50 px-3.5 py-2 text-xs font-medium text-[#FFFBF5] shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#F09A3E] shrink-0" aria-hidden="true" />
      <span>Offline mode — cached menu remains available.</span>
    </div>
  );
}
