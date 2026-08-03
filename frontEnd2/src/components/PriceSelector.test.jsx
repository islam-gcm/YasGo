import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import PriceSelector, { clampPrice, initialPrice } from "./PriceSelector";

function PriceSelectorHarness() {
  const [value, setValue] = useState(5000);
  return <PriceSelector estimate={{ minimum: 4000, maximum: 6000 }} value={value} onChange={setValue}/>;
}

describe("PriceSelector", () => {
  it("chooses a valid midpoint and clamps values to the calculated range", () => {
    expect(initialPrice(4100, 5900)).toBe(5000);
    expect(clampPrice(3500, 4000, 6000)).toBe(4000);
    expect(clampPrice(7000, 4000, 6000)).toBe(6000);
  });

  it("supports slider and plus/minus price adjustments", () => {
    render(<PriceSelectorHarness/>);

    fireEvent.click(screen.getByRole("button", { name: "Increase offer by 100 DZD" }));
    expect(screen.getByRole("slider", { name: "Offer amount" }).value).toBe("5100");

    fireEvent.click(screen.getByRole("button", { name: "Decrease offer by 100 DZD" }));
    expect(screen.getByRole("slider", { name: "Offer amount" }).value).toBe("5000");

    fireEvent.change(screen.getByRole("slider", { name: "Offer amount" }), { target: { value: "5800" } });
    expect(screen.getByRole("slider", { name: "Offer amount" }).value).toBe("5800");
    expect(screen.getByText(/80%/).nextElementSibling.textContent).not.toBe("");
  });
});
