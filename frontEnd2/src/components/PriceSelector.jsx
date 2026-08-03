import { Minus, Plus } from "lucide-react";
import { money } from "../lib/format";

export const PRICE_STEP_DA = 100;

export function clampPrice(value, minimum, maximum) {
  const numericValue = Number(value);
  const safeValue = Number.isFinite(numericValue) ? numericValue : minimum;
  return Math.min(maximum, Math.max(minimum, safeValue));
}

export function initialPrice(minimum, maximum) {
  const midpoint = (minimum + maximum) / 2;
  return clampPrice(Math.round(midpoint / PRICE_STEP_DA) * PRICE_STEP_DA, minimum, maximum);
}

export default function PriceSelector({ estimate, value, onChange }) {
  const minimum = Number(estimate.minimum);
  const maximum = Number(estimate.maximum);
  const selected = clampPrice(value, minimum, maximum);
  const driverTake = Math.round(selected * 0.8);
  const platformTake = selected - driverTake;
  const progress = maximum === minimum ? 100 : ((selected - minimum) / (maximum - minimum)) * 100;

  const update = (nextValue) => onChange(clampPrice(nextValue, minimum, maximum));

  return <section className="price-selector" aria-label="Choose your offer price">
    <header className="price-selector__header">
      <span><small>Your total price</small><output aria-live="polite">{money(selected)}</output></span>
      <span className="price-selector__range">Allowed range<br/><strong>{money(minimum)} – {money(maximum)}</strong></span>
    </header>
    <div className="price-selector__control">
      <button type="button" aria-label={`Decrease offer by ${PRICE_STEP_DA} DZD`} disabled={selected <= minimum} onClick={() => update(selected - PRICE_STEP_DA)}><Minus size={22}/></button>
      <div className="price-selector__rail">
        <input
          aria-label="Offer amount"
          type="range"
          min={minimum}
          max={maximum}
          step={PRICE_STEP_DA}
          value={selected}
          style={{ "--price-progress": `${progress}%` }}
          onChange={(event) => update(event.target.value)}
        />
        <div className="price-selector__bounds"><span>Min</span><span>Max</span></div>
      </div>
      <button type="button" aria-label={`Increase offer by ${PRICE_STEP_DA} DZD`} disabled={selected >= maximum} onClick={() => update(selected + PRICE_STEP_DA)}><Plus size={22}/></button>
    </div>
    <div className="price-selector__split">
      <span><small>Driver receives · 80%</small><strong>{money(driverTake)}</strong></span>
      <i/>
      <span><small>YasGo service · 20%</small><strong>{money(platformTake)}</strong></span>
    </div>
  </section>;
}
