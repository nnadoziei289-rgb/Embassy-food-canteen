import { Check, Minus, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatNaira } from '../data/embassyData';
import type { MenuItem, SelectedOption } from '../types/canteen';

interface DishCustomizerModalProps {
  item: MenuItem | null;
  onClose: () => void;
  onAddToCart: (item: MenuItem, quantity: number, options: SelectedOption[], note: string) => void;
}

export default function DishCustomizerModal({
  item,
  onClose,
  onAddToCart,
}: DishCustomizerModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [selectedMap, setSelectedMap] = useState<Record<string, string[]>>({});
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!item) return;
    setQuantity(1);
    setNote('');
    const defaults: Record<string, string[]> = {};
    item.optionGroups?.forEach((group) => {
      const firstAvailable = group.choices.find((c) => c.available !== false);
      if (group.required && firstAvailable) {
        defaults[group.id] = [firstAvailable.id];
      } else {
        defaults[group.id] = [];
      }
    });
    setSelectedMap(defaults);
  }, [item]);

  if (!item) return null;

  const toggleChoice = (groupId: string, choiceId: string, multiSelect: boolean) => {
    setSelectedMap((prev) => {
      const current = prev[groupId] || [];
      if (!multiSelect) {
        return { ...prev, [groupId]: [choiceId] };
      }
      const exists = current.includes(choiceId);
      return {
        ...prev,
        [groupId]: exists ? current.filter((id) => id !== choiceId) : [...current, choiceId],
      };
    });
  };

  const resolvedOptions: SelectedOption[] = [];
  let unitPrice = item.price;

  item.optionGroups?.forEach((group) => {
    const selectedIds = selectedMap[group.id] || [];
    group.choices.forEach((choice) => {
      if (choice.available !== false && selectedIds.includes(choice.id)) {
        unitPrice += choice.priceDelta;
        resolvedOptions.push({
          groupId: group.id,
          groupTitle: group.title,
          choiceId: choice.id,
          choiceLabel: choice.label,
          priceDelta: choice.priceDelta,
        });
      }
    });
  });

  unitPrice = Math.max(0, unitPrice);
  const lineTotal = unitPrice * quantity;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customizer-title"
    >
      <div className="modal-rise-in w-full sm:max-w-lg bg-[#FAF5EC] sm:rounded-[12px] rounded-t-[12px] border border-[rgba(29,25,23,0.16)] overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-4 bg-[#FFFDF9] border-b border-[rgba(29,25,23,0.12)] min-w-0">
          <div className="min-w-0">
            <p className="text-xs text-[#59504A]">
              {item.categoryLabel} <span aria-hidden="true">·</span> {item.prepMinutes} mins prep
            </p>
            <h3
              id="customizer-title"
              className="font-display text-lg sm:text-xl font-semibold text-[#1D1917] mt-0.5 break-words"
            >
              {item.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customization"
            className="w-11 h-11 inline-flex items-center justify-center rounded-[10px] text-[#59504A] hover:text-[#1D1917] hover:bg-[#F3EAD9] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-5 min-w-0">
          <p className="text-sm text-[#59504A] leading-[1.5]">{item.description}</p>

          {item.optionGroups?.map((group) => {
            const selectedIds = selectedMap[group.id] || [];
            return (
              <div key={group.id} className="space-y-2.5 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-[#1D1917]">{group.title}</h4>
                  <span className="text-xs text-[#59504A]">
                    {group.required ? 'Required' : 'Optional'}
                  </span>
                </div>

                <div className="space-y-2">
                  {group.choices.map((choice) => {
                    const soldOutChoice = choice.available === false;
                    const active = !soldOutChoice && selectedIds.includes(choice.id);
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        disabled={soldOutChoice}
                        onClick={() => toggleChoice(group.id, choice.id, group.multiSelect)}
                        className={`w-full min-h-[44px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[10px] border text-left transition-colors duration-180 min-w-0 ${
                          soldOutChoice
                            ? 'bg-[#F3EAD9]/60 border-[rgba(29,25,23,0.1)] text-[#59504A]/65 cursor-not-allowed'
                            : active
                              ? 'bg-[#FFFDF9] border-[#A61C24] text-[#1D1917] cursor-pointer'
                              : 'bg-[#FFFDF9]/80 border-[rgba(29,25,23,0.12)] text-[#59504A] hover:border-[rgba(29,25,23,0.28)] cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                              active
                                ? 'bg-[#A61C24] border-[#A61C24] text-white'
                                : 'border-[rgba(29,25,23,0.28)] bg-white'
                            }`}
                          >
                            {active && <Check className="w-3 h-3" />}
                          </span>
                          <span className="text-sm font-medium truncate">{choice.label}</span>
                        </div>
                        <span className="font-mono text-xs tabular-nums shrink-0 text-[#1D1917]">
                          {soldOutChoice
                            ? 'Sold Out'
                            : choice.priceDelta === 0
                              ? 'Included'
                              : `${choice.priceDelta > 0 ? '+' : ''}${formatNaira(choice.priceDelta)}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div>
            <label htmlFor="kitchen-note" className="block text-sm font-semibold text-[#1D1917] mb-1.5">
              Kitchen Instructions (Optional)
            </label>
            <input
              id="kitchen-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. More ewedu, warm gbegiri on the side, less pepper"
              maxLength={140}
              className="w-full px-3.5 py-2.5 min-h-[44px] rounded-[10px] bg-[#FFFDF9] border border-[rgba(29,25,23,0.16)] text-sm text-[#1D1917] placeholder:text-[#59504A]/65 focus:outline-none focus:border-[#A61C24]"
            />
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3.5 bg-[#FFFDF9] border-t border-[rgba(29,25,23,0.12)] flex items-center justify-between gap-3">
          <div className="inline-flex items-center border border-[rgba(29,25,23,0.16)] rounded-[10px] bg-[#FAF5EC] shrink-0">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="Decrease quantity"
              className="w-11 h-11 inline-flex items-center justify-center text-[#1D1917] hover:bg-[#F3EAD9] rounded-l-[10px] transition-colors cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-8 text-center font-mono text-sm font-semibold tabular-nums">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(20, q + 1))}
              aria-label="Increase quantity"
              className="w-11 h-11 inline-flex items-center justify-center text-[#1D1917] hover:bg-[#F3EAD9] rounded-r-[10px] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onAddToCart(item, quantity, resolvedOptions, note.trim());
              onClose();
            }}
            className="menu-btn flex-1 py-2.5 px-4 min-h-[44px] rounded-[10px] bg-[#A61C24] text-white text-sm font-medium hover:bg-[#84141B] tabular-nums cursor-pointer whitespace-nowrap truncate"
          >
            Add to Cart · {formatNaira(lineTotal)}
          </button>
        </div>
      </div>
    </div>
  );
}
