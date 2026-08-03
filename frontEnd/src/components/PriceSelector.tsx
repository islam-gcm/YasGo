import { Minus, Plus } from "lucide-react";
import { money } from "../lib/format";
import type { PriceEstimate } from "../types";

const STEP = 100;
export const clampPrice = (value: number, minimum: number, maximum: number) =>
  Math.min(
    maximum,
    Math.max(minimum, Number.isFinite(value) ? value : minimum),
  );
export const initialPrice = (minimum: number, maximum: number) =>
  clampPrice(
    Math.round((minimum + maximum) / 2 / STEP) * STEP,
    minimum,
    maximum,
  );
export default function PriceSelector({
  estimate,
  value,
  onChange,
  showSplit = true,
}: {
  estimate: PriceEstimate;
  value: number;
  onChange: (value: number) => void;
  showSplit?: boolean;
}) {
  const min = Number(estimate.minimum),
    max = Number(estimate.maximum),
    selected = clampPrice(Number(value), min, max),
    driver = Math.round(selected * 0.8),
    progress = max === min ? 100 : ((selected - min) / (max - min)) * 100;
  const update = (next: number) => onChange(clampPrice(next, min, max));
  return (
    <section className="price-selector">
      <header>
        <span>
          <small>Total price</small>
          <output>{money(selected)}</output>
        </span>
        <span>
          <small>Allowed range</small>
          <strong>
            {money(min)} – {money(max)}
          </strong>
        </span>
      </header>
      <div className="price-selector__control">
        <button
          type="button"
          aria-label={`Decrease offer by ${STEP} DA`}
          onClick={() => update(selected - STEP)}
          disabled={selected <= min}
        >
          <Minus />
        </button>
        <input
          aria-label="Offer amount"
          type="range"
          min={min}
          max={max}
          step={STEP}
          value={selected}
          style={{ "--price-progress": `${progress}%` } as React.CSSProperties}
          onChange={(e) => update(Number(e.target.value))}
        />
        <button
          type="button"
          aria-label={`Increase offer by ${STEP} DA`}
          onClick={() => update(selected + STEP)}
          disabled={selected >= max}
        >
          <Plus />
        </button>
      </div>
      {showSplit && (
        <div className="price-selector__split">
          <span>
          <small>Driver receives · 80%</small>
            <strong>{money(driver)}</strong>
          </span>
          <span>
          <small>YasGo service · 20%</small>
            <strong>{money(selected - driver)}</strong>
          </span>
        </div>
      )}
    </section>
  );
}
