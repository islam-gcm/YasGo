import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowDownUp,
  Check,
  Clock3,
  MessageCircleMore,
  Send,
  X,
} from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { api, apiErrorMessage } from "../lib/api";
import { listFrom, money, shortDate } from "../lib/format";
import { useAuth } from "../state/AuthContext";
import type { DeliveryRequest, Offer, PriceEstimate } from "../types";
import { OfferCounterparty } from "./OfferCounterparty";
import { OfferTabs } from "./OfferTabs";
import PriceSelector, { initialPrice } from "./PriceSelector";
import { PublicProfileModal } from "./PublicProfileModal";
import { Button, EmptyState, Skeleton, Status, useToast } from "./ui";

type Target = {
  requestId?: string;
  tripId?: string;
  request?: Partial<DeliveryRequest>;
  title?: string;
};
type NegotiationValue = {
  openNegotiation: (target?: Target) => void;
  closeNegotiation: () => void;
  refreshNegotiations: () => void;
  pendingCount: number;
};
const Context = createContext<NegotiationValue | null>(null);

const threadKey = (
  offer: Pick<Offer, "requestId" | "driverId" | "tripId">,
) => `${offer.requestId}:${offer.driverId}:${offer.tripId}`;

export function useNegotiation() {
  const value = useContext(Context);
  if (!value)
    throw new Error("useNegotiation must be used inside NegotiationProvider");
  return value;
}

export function NegotiationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { account } = useAuth();
  const { toast } = useToast();
  const [open, setOpen] = useState(false),
    [target, setTarget] = useState<Target>({}),
    [offers, setOffers] = useState<Offer[]>([]),
    [loading, setLoading] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [estimate, setEstimate] = useState<PriceEstimate | null>(null),
    [amount, setAmount] = useState(0),
    [countering, setCountering] = useState<Offer | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null),
    [selectedThreadKey, setSelectedThreadKey] = useState<string>();
  const sheetRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const refresh = useCallback(async () => {
    if (!account) return;
    setLoading(true);
    try {
      const response = await api.get<unknown>("/offers/me?limit=100");
      setOffers(listFrom<Offer>(response.data));
    } catch (cause) {
      setError(
        apiErrorMessage(cause, "Unable to load offers."),
      );
    } finally {
      setLoading(false);
    }
  }, [account]);
  useEffect(() => {
    if (account) refresh();
    else setOffers([]);
  }, [account, refresh]);
  useEffect(() => {
    const update = () => refresh();
    ["yasgo:offer-changed", "yasgo:delivery-state-changed"].forEach((name) =>
      window.addEventListener(name, update),
    );
    return () =>
      ["yasgo:offer-changed", "yasgo:delivery-state-changed"].forEach((name) =>
        window.removeEventListener(name, update),
      );
  }, [refresh]);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const sheet = sheetRef.current;
    const focusable = () =>
      Array.from(
        sheet?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) || [],
      );
    requestAnimationFrame(() => (focusable()[0] || sheet)?.focus());
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) {
        event.preventDefault();
        sheet?.focus();
        return;
      }
      const first = items[0],
        last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      previous?.focus();
    };
  }, [open]);
  const loadEstimate = useCallback(
    async (requestId: string, tripId: string) => {
      setEstimate(null);
      setError("");
      try {
        const response = await api.post<{ estimate: PriceEstimate }>(
          "/price-estimates",
          { requestId, tripId },
        );
        setEstimate(response.data.estimate);
        setAmount(
          initialPrice(
            response.data.estimate.minimum,
            response.data.estimate.maximum,
          ),
        );
      } catch (cause) {
        setError(
          apiErrorMessage(cause, "Unable to calculate the permitted range."),
        );
      }
    },
    [],
  );
  const loadCounterRange = useCallback(async (offerId: string) => {
    setEstimate(null);
    setError("");
    try {
      const response = await api.get<{ priceRange: PriceEstimate }>(
        `/offers/${offerId}/price-range`,
      );
      setEstimate(response.data.priceRange);
      setAmount(
        initialPrice(
          response.data.priceRange.minimum,
          response.data.priceRange.maximum,
        ),
      );
    } catch (cause) {
      setError(
        apiErrorMessage(cause, "Unable to calculate the permitted range."),
      );
    }
  }, []);
  const openNegotiation = useCallback(
    (next: Target = {}) => {
      setTarget(next);
      setCountering(null);
      setProfileId(null);
      setSelectedThreadKey(
        next.requestId && next.tripId
          ? `${next.requestId}:${next.tripId}`
          : undefined,
      );
      setError("");
      setOpen(true);
      refresh();
      if (account?.role === "driver" && next.requestId && next.tripId)
        loadEstimate(next.requestId, next.tripId);
    },
    [account?.role, loadEstimate, refresh],
  );
  const visible = useMemo(
    () =>
      target.requestId
        ? offers.filter((item) => item.requestId === target.requestId)
        : offers,
    [offers, target.requestId],
  );
  const threadGroups = useMemo(() => {
    const grouped = new Map<string, Offer[]>();
    visible.forEach((offer) => {
      const key = threadKey(offer);
      grouped.set(key, [...(grouped.get(key) || []), offer]);
    });
    return [...grouped.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, items], index) => ({
        key,
        tripId: items[0].tripId,
        items,
        label:
          account?.role === "driver"
            ? `Request ${index + 1}`
            : `Driver ${index + 1}`,
      }));
  }, [account?.role, visible]);
  const activeThreadKey = useMemo(() => {
    if (!threadGroups.length) return selectedThreadKey;
    if (selectedThreadKey && threadGroups.some((group) => group.key === selectedThreadKey))
      return selectedThreadKey;
    if (target.tripId) {
      const matching = threadGroups.find((group) => group.tripId === target.tripId);
      if (matching) return matching.key;
    }
    return threadGroups[0].key;
  }, [selectedThreadKey, target.tripId, threadGroups]);
  const activeThread = threadGroups.find((group) => group.key === activeThreadKey);
  const threadOffers = activeThread?.items || visible;
  const threadTabs = threadGroups.map((group) => ({
    key: group.key,
    label: group.label,
    count: group.items.length,
    pending: group.items.filter((item) => item.status === "pending").length,
  }));
  const pendingCount = offers.filter(
    (item) => item.status === "pending",
  ).length;
  const accepted = threadOffers.some((item) => item.status === "accepted");
  useEffect(() => {
    if (
      countering &&
      !offers.some(
        (item) => item.id === countering.id && item.status === "pending",
      )
    ) {
      setCountering(null);
    }
  }, [countering, offers]);
  async function initial() {
    if (!target.requestId || !target.tripId) return;
    setBusy(true);
    try {
      await api.post(`/delivery-requests/${target.requestId}/offers`, {
        tripId: target.tripId,
        amountDA: amount,
      });
      toast("Offer sent. You can keep working while they reply.");
      await refresh();
    } catch (cause) {
      setError(
        apiErrorMessage(cause, "Unable to send offer."),
      );
    } finally {
      setBusy(false);
    }
  }
  async function decide(offer: Offer, status: "accepted" | "declined") {
    setBusy(true);
    try {
      await api.patch(`/offers/${offer.id}`, { status });
      toast(
        status === "accepted"
          ? "Offer accepted. Your delivery is now live."
          : "Offer declined.",
      );
      await refresh();
      window.dispatchEvent(new Event("yasgo:delivery-state-changed"));
    } catch (cause) {
      setError(
        apiErrorMessage(cause, "Unable to update offer."),
      );
    } finally {
      setBusy(false);
    }
  }
  async function beginCounter(offer: Offer) {
    setCountering(offer);
    setTarget((current) => ({
      ...current,
      requestId: offer.requestId,
      tripId: offer.tripId,
    }));
    setAmount(offer.amountDA);
    if (account?.role === "driver")
      await loadEstimate(offer.requestId, offer.tripId);
    else await loadCounterRange(offer.id);
  }
  async function sendCounter() {
    if (!countering) return;
    setBusy(true);
    try {
      await api.post(`/offers/${countering.id}/counteroffers`, {
        amountDA: amount,
      });
      toast("Counteroffer sent.");
      setCountering(null);
      await refresh();
    } catch (cause) {
      setError(
        apiErrorMessage(cause, "Unable to send counteroffer."),
      );
    } finally {
      setBusy(false);
    }
  }
  const canInitial =
    account?.role === "driver" &&
    target.requestId &&
    target.tripId &&
    !accepted &&
    !threadOffers.some((item) => item.status === "pending");
  const title =
    target.title ||
    (target.requestId
      ? `Request #${target.requestId.slice(-6)}`
      : "Offers & counteroffers");
  return (
    <Context.Provider
      value={{
        openNegotiation,
        closeNegotiation: () => setOpen(false),
        refreshNegotiations: refresh,
        pendingCount,
      }}
    >
      {children}
      <AnimatePresence>
        {open && (
          <motion.div
            className="negotiation-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
          >
            <motion.aside
              ref={sheetRef}
              className="negotiation-sheet"
              role="dialog"
              aria-modal="true"
              aria-label={title}
              initial={reduceMotion ? false : { y: "100%", opacity: 0.7 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { y: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 30, stiffness: 330 }}
              tabIndex={-1}
            >
              <header className="negotiation-head">
                <div>
                  <span className="eyebrow">Private negotiation</span>
                  <h2>{title}</h2>
                  <p>Review, counter or accept right here.</p>
                </div>
                <button onClick={() => setOpen(false)} aria-label="Close">
                  <X />
                </button>
              </header>
              <div className="negotiation-body">
                {error && <div className="form-error">{error}</div>}
                <OfferTabs
                  tabs={threadTabs}
                  activeKey={activeThreadKey}
                  onChange={(key) => {
                    setSelectedThreadKey(key);
                    setCountering(null);
                  }}
                />
                {canInitial && (
                  <section className="negotiation-compose">
                    <div>
                      <Send />
                      <span>
                        <strong>Send your offer</strong>
                        <small>
                          Choose an amount within the available range.
                        </small>
                      </span>
                    </div>
                    {estimate ? (
                      <>
                        <PriceSelector
                          estimate={estimate}
                          value={amount}
                          onChange={setAmount}
                          showSplit={account?.role === "driver"}
                        />
                        <Button onClick={initial} busy={busy} icon={<Send />}>
                          Send offer
                        </Button>
                      </>
                    ) : (
                      <Skeleton rows={2} />
                    )}
                  </section>
                )}
                {countering && !accepted && (
                  <section className="negotiation-compose is-counter">
                    <div>
                      <ArrowDownUp />
                      <span>
                        <strong>Your counteroffer</strong>
                        <small>
                          Current amount: {money(countering.amountDA)}
                        </small>
                      </span>
                    </div>
                    {estimate ? (
                      <PriceSelector
                        estimate={estimate}
                        value={amount}
                        onChange={setAmount}
                        showSplit={account?.role === "driver"}
                      />
                    ) : (
                      <Skeleton rows={2} />
                    )}
                    <div className="negotiation-actions">
                      <Button
                        variant="ghost"
                        onClick={() => setCountering(null)}
                      >
                        Cancel
                      </Button>
                      <Button onClick={sendCounter} busy={busy}>
                        Send counteroffer
                      </Button>
                    </div>
                  </section>
                )}
                {loading && !offers.length ? (
                  <Skeleton rows={4} />
                ) : threadOffers.length ? (
                  <div className="negotiation-thread">
                    {threadOffers.map((offer) => {
                      const mine = offer.createdById === account?.id;
                      const actionable = offer.status === "pending" && !mine;
                      const counterpartyId =
                        account?.role === "driver"
                          ? offer.senderId
                          : offer.driverId;
                      return (
                        <article
                          className={`negotiation-message ${mine ? "is-mine" : ""}`}
                          key={offer.id}
                        >
                          <div className="negotiation-message__meta">
                            <span>{mine ? "You" : "Their offer"}</span>
                            <Status value={offer.status} />
                          </div>
                          <OfferCounterparty
                            role={account?.role === "driver" ? "driver" : "user"}
                            accountId={counterpartyId}
                            onOpen={setProfileId}
                          />
                          {offer.status === "superseded" ? (
                            <del className="negotiation-message__amount-old">
                              {money(offer.amountDA)}
                            </del>
                          ) : (
                            <strong>{money(offer.amountDA)}</strong>
                          )}
                          {account?.role === "driver" && (
                            <small>
                              You receive {money(offer.driverTakeDA)} · YasGo{" "}
                              {money(offer.yasgoTakeDA)}
                            </small>
                          )}
                          <time>
                            <Clock3 />{" "}
                            {offer.status === "pending"
                              ? `Expires ${shortDate(offer.expiresAt)}`
                              : shortDate(offer.createdAt)}
                          </time>
                          {actionable && (
                            <div className="negotiation-actions">
                              <Button
                                variant="ghost"
                                icon={<X />}
                                onClick={() => decide(offer, "declined")}
                                disabled={busy}
                              >
                                Decline
                              </Button>
                              <Button
                                variant="secondary"
                                icon={<ArrowDownUp />}
                                onClick={() => beginCounter(offer)}
                                disabled={busy}
                              >
                                Counter
                              </Button>
                              <Button
                                icon={<Check />}
                                onClick={() => decide(offer, "accepted")}
                                busy={busy}
                              >
                                Accept
                              </Button>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  !canInitial && (
                    <EmptyState
                      icon={<MessageCircleMore />}
                      title="No offers yet"
                      text={
                        account?.role === "driver"
                          ? "Open this workspace from a matching load to make the first offer."
                          : "Driver offers will appear here in real time."
                      }
                    />
                  )
                )}
                {accepted && (
                  <div className="negotiation-accepted" role="status">
                    <Check />
                    <div>
                      <strong>Offer accepted</strong>
                      <span>This negotiation is closed for both participants.</span>
                    </div>
                  </div>
                )}
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
      <PublicProfileModal
        accountId={profileId}
        onClose={() => setProfileId(null)}
      />
    </Context.Provider>
  );
}
