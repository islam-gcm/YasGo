import { ArrowUpRight, UserRound } from "lucide-react";

export function OfferCounterparty({
  role,
  accountId,
  onOpen,
}: {
  role: "user" | "driver";
  accountId?: string;
  onOpen: (accountId: string) => void;
}) {
  if (!accountId) return null;
  const label = role === "driver" ? "Customer profile" : "Driver profile";
  return (
    <button
      type="button"
      className="offer-counterparty"
      onClick={() => onOpen(accountId)}
      aria-label={`Open ${label}`}
    >
      <span className="avatar" aria-hidden="true">
        <UserRound size={15} />
      </span>
      <span className="offer-counterparty__copy">
        <strong>{label}</strong>
        <small>
          View name, rating and {role === "driver" ? "vehicle" : "history"}
        </small>
      </span>
      <ArrowUpRight size={15} aria-hidden="true" />
    </button>
  );
}
