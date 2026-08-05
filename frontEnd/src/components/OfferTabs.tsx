import { MessageCircleMore } from "lucide-react";

export type OfferThreadTab = {
  key: string;
  label: string;
  count: number;
  pending: number;
};

export function OfferTabs({
  tabs,
  activeKey,
  onChange,
}: {
  tabs: OfferThreadTab[];
  activeKey?: string;
  onChange: (key: string) => void;
}) {
  if (tabs.length < 2) return null;
  return (
    <div className="offer-tabs" role="tablist" aria-label="Negotiation threads">
      {tabs.map((tab) => {
        const active = tab.key === activeKey;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={active}
            className={active ? "is-active" : ""}
            onClick={() => onChange(tab.key)}
          >
            <MessageCircleMore size={16} />
            <span>{tab.label}</span>
            <b>{tab.pending || tab.count}</b>
          </button>
        );
      })}
    </div>
  );
}
