import { Bike, Check, CheckCircle2, ChefHat, PackageCheck, Utensils } from 'lucide-react';
import type { FulfillmentType, KitchenOrderStatus } from '../types/canteen';

interface OrderProgressStepperProps {
  kitchenStatus: KitchenOrderStatus;
  fulfillmentType: FulfillmentType;
  deliveryEta?: string;
}

const STAGE_ORDER: Record<KitchenOrderStatus, number> = {
  confirmed: 0,
  preparing: 1,
  ready: 2,
  dispatched: 3,
  completed: 4,
};

export default function OrderProgressStepper({
  kitchenStatus,
  fulfillmentType,
  deliveryEta = '30–40 mins',
}: OrderProgressStepperProps) {
  const currentIndex = STAGE_ORDER[kitchenStatus] ?? 0;

  const steps: {
    key: KitchenOrderStatus;
    label: string;
    detail: string;
    Icon: typeof CheckCircle2;
  }[] = [
    {
      key: 'confirmed',
      label: 'Order Confirmed',
      detail: 'Received at Jaleyemi Kitchen desk',
      Icon: CheckCircle2,
    },
    {
      key: 'preparing',
      label: 'Kitchen Preparing',
      detail: 'Freshly dishing swallows, soups & proteins',
      Icon: ChefHat,
    },
    {
      key: 'ready',
      label: fulfillmentType === 'dine-in' ? 'Plated for Table' : 'Packed & Ready',
      detail:
        fulfillmentType === 'delivery'
          ? 'Sealed hot for Osogbo rider pickup'
          : fulfillmentType === 'pickup'
            ? 'Ready at Jaleyemi takeaway counter'
            : 'Being served to your dining table',
      Icon: PackageCheck,
    },
    {
      key: 'dispatched',
      label:
        fulfillmentType === 'delivery'
          ? 'Out for Delivery'
          : fulfillmentType === 'pickup'
            ? 'At Pickup Counter'
            : 'Served at Table',
      detail:
        fulfillmentType === 'delivery'
          ? `Rider en route across Osogbo (${deliveryEta})`
          : fulfillmentType === 'pickup'
            ? 'Ask for your order code at reception'
            : 'Enjoy your meal at Embassy Food Canteen',
      Icon: fulfillmentType === 'delivery' ? Bike : Utensils,
    },
    {
      key: 'completed',
      label: 'Completed',
      detail: 'Order fulfilled. Thank you for dining with us.',
      Icon: Check,
    },
  ];

  const progressFraction = currentIndex / (steps.length - 1);

  return (
    <div className="space-y-4" aria-label="Order preparation and delivery progress">
      {/* Compact Horizontal Progress Bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#B81D2B]">
            {steps[currentIndex]?.label || 'Confirmed'}
          </span>
          <span className="font-mono text-[#574D47] tabular-nums">
            Step {currentIndex + 1} of {steps.length}
          </span>
        </div>

        <div className="h-1.5 w-full rounded-full bg-[#F3EAD9] overflow-hidden">
          <div
            style={{
              transform: `scaleX(${Math.max(0.08, progressFraction)})`,
              transformOrigin: 'left center',
            }}
            className="h-full w-full bg-[#A61C24] rounded-full transition-transform duration-400 ease-[cubic-bezier(0.22,1,0.36,1)]"
          />
        </div>
      </div>

      {/* Connected Vertical Stepper */}
      <ol className="relative space-y-3">
        {steps.map((step, index) => {
          const isCompleted = index < currentIndex;
          const isCurrent = index === currentIndex;
          const isReached = index <= currentIndex;
          const { Icon } = step;

          return (
            <li key={step.key} className="relative flex items-start gap-3">
              {/* Vertical Connector Line */}
              {index < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`absolute left-[15px] top-8 bottom-[-12px] w-[1.5px] ${
                    isCompleted ? 'bg-[#0E5A36]' : 'bg-[#1B1715]/12'
                  }`}
                />
              )}

              {/* Step Node */}
              <span
                className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                  isCurrent
                    ? 'bg-[#B81D2B] border-[#B81D2B] text-white'
                    : isCompleted
                      ? 'bg-[#0E5A36]/12 border-[#0E5A36]/35 text-[#0E5A36]'
                      : 'bg-[#FFFBF5] border-[#1B1715]/15 text-[#574D47]'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
              </span>

              {/* Step Text */}
              <div className="pt-0.5 min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p
                    className={`text-xs sm:text-sm font-semibold ${
                      isReached ? 'text-[#1B1715]' : 'text-[#574D47]'
                    }`}
                  >
                    {step.label}
                  </p>
                  {isCurrent && (
                    <span className="font-mono text-[11px] font-semibold text-[#B81D2B] shrink-0">
                      Current
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#574D47] mt-0.5 leading-snug">{step.detail}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
