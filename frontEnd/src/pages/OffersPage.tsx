import { ArrowDownUp, Check, Clock3, MessageCircleMore, X } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  EmptyState,
  Modal,
  Page,
  Skeleton,
  Status,
  useToast,
} from "../components/ui";
import { useApiData } from "../hooks/useApiData";
import { api, apiErrorMessage } from "../lib/api";
import { listFrom, money, shortDate } from "../lib/format";
import { useAuth } from "../state/AuthContext";
import type { Offer, PriceEstimate } from "../types";
import { OfferCounterparty } from "../components/OfferCounterparty";
import { OfferTabs } from "../components/OfferTabs";
import PriceSelector, { initialPrice } from "../components/PriceSelector";
import { PublicProfileModal } from "../components/PublicProfileModal";

export default function OffersPage() {
  const { account } = useAuth();
  const { toast } = useToast();
  const offers = useApiData<unknown>("/offers/me?limit=100", { items: [] });
  const items = listFrom<Offer>(offers.data);
  const [selectedThreadKey, setSelectedThreadKey] = useState<string>();
  const threadGroups = useMemo(() => {
    const grouped = new Map<string, Offer[]>();
    items.forEach((offer) => {
      const key = `${offer.requestId}:${offer.driverId}:${offer.tripId}`;
      grouped.set(key, [...(grouped.get(key) || []), offer]);
    });
    return [...grouped.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, group], index) => ({
        key,
        group,
        label:
          account?.role === "driver"
            ? `Request ${index + 1}`
            : `Driver ${index + 1}`,
      }));
  }, [account?.role, items]);
  const activeThreadKey =
    selectedThreadKey && threadGroups.some((thread) => thread.key === selectedThreadKey)
      ? selectedThreadKey
      : threadGroups[0]?.key;
  const visibleItems =
    threadGroups.find((thread) => thread.key === activeThreadKey)?.group || items;
  const threadTabs = threadGroups.map((thread) => ({
    key: thread.key,
    label: thread.label,
    count: thread.group.length,
    pending: thread.group.filter((item) => item.status === "pending").length,
  }));
  const reloadOffers = offers.reload;
  const [counter, setCounter] = useState<Offer | null>(null);
  const [counterEstimate, setCounterEstimate] =
    useState<PriceEstimate | null>(null);
  const [counterAmount, setCounterAmount] = useState(0);
  const [counterRangeLoading, setCounterRangeLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);
  useEffect(() => {
    const refresh = () => reloadOffers();
    const events = ["yasgo:offer-changed", "yasgo:delivery-state-changed"];
    events.forEach((event) => window.addEventListener(event, refresh));
    return () =>
      events.forEach((event) => window.removeEventListener(event, refresh));
  }, [reloadOffers]);
  useEffect(() => {
    if (
      counter &&
      !items.some((item) => item.id === counter.id && item.status === "pending")
    ) {
      closeCounter();
    }
  }, [counter, items]);
  async function decide(offer: Offer, status: "accepted" | "declined") {
    setBusy(true);
    try {
      await api.patch(`/offers/${offer.id}`, {
        status,
        ...(status === "declined"
          ? { closedReason: "participant_declined" }
          : {}),
      });
      toast(
        status === "accepted"
          ? "Offer accepted. Your delivery is now live."
          : "Offer declined.",
      );
      offers.reload();
    } catch (cause) {
      toast(
        apiErrorMessage(cause, "Unable to update offer."),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }
  async function openCounter(offer: Offer) {
    setCounter(offer);
    setCounterEstimate(null);
    setCounterAmount(offer.amountDA);
    setCounterRangeLoading(true);
    try {
      const response = await api.get<{ priceRange: PriceEstimate }>(
        `/offers/${offer.id}/price-range`,
      );
      setCounterEstimate(response.data.priceRange);
      setCounterAmount(
        initialPrice(
          response.data.priceRange.minimum,
          response.data.priceRange.maximum,
        ),
      );
    } catch (cause) {
      toast(
        apiErrorMessage(cause, "Unable to load the permitted price range."),
        "error",
      );
      setCounter(null);
    } finally {
      setCounterRangeLoading(false);
    }
  }
  function closeCounter() {
    setCounter(null);
    setCounterEstimate(null);
  }
  async function counterOffer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!counter || !counterEstimate) return;
    setBusy(true);
    try {
      await api.post(`/offers/${counter.id}/counteroffers`, {
        amountDA: counterAmount,
      });
      toast("Counteroffer sent.");
      closeCounter();
      offers.reload();
    } catch (cause) {
      toast(
        apiErrorMessage(cause, "Unable to counter."),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page>
      <div className="page-head">
        <div>
          <span className="eyebrow">Negotiations</span>
          <h1>Offers</h1>
          <p>Track offers, counters and decisions.</p>
        </div>
      </div>
      <OfferTabs
        tabs={threadTabs}
        activeKey={activeThreadKey}
        onChange={(key) => {
          setSelectedThreadKey(key);
          closeCounter();
        }}
      />
      {offers.loading ? (
        <Skeleton rows={4} />
      ) : visibleItems.length ? (
        <div className="offer-list">
          {visibleItems.map((offer) => (
            <Card key={offer.id} className="offer-card">
              <div className="offer-card__head">
                <div>
                  <span className="avatar">
                    {account?.role === "driver" ? "YG" : "DR"}
                  </span>
                  <div>
                    <small>
                      {account?.role === "driver"
                        ? "Your offer"
                        : "Driver offer"}
                    </small>
                    <strong>Request #{offer.requestId.slice(-6)}</strong>
                  </div>
                </div>
                <Status value={offer.status} />
              </div>
              <OfferCounterparty
                role={account?.role === "driver" ? "driver" : "user"}
                accountId={
                  account?.role === "driver" ? offer.senderId : offer.driverId
                }
                onOpen={setProfileId}
              />
              <div className="offer-price">
                <small>Total offer</small>
                {offer.status === "superseded" ? (
                  <del className="offer-price__old">{money(offer.amountDA)}</del>
                ) : (
                  <strong>{money(offer.amountDA)}</strong>
                )}
                {account?.role === "driver" && (
                  <span>
                    You earn {money(offer.driverTakeDA)} · YasGo{" "}
                    {money(offer.yasgoTakeDA)}
                  </span>
                )}
              </div>
              <div className="offer-card__foot">
                <span>
                  <Clock3 />{" "}
                  {offer.status === "pending"
                    ? `Expires ${shortDate(offer.expiresAt)}`
                    : shortDate(offer.createdAt)}
                </span>
                {offer.status === "pending" &&
                  offer.createdById !== account?.id && (
                    <div>
                      <Button
                        variant="ghost"
                        onClick={() => decide(offer, "declined")}
                        disabled={busy}
                        icon={<X />}
                      >
                        Decline
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => openCounter(offer)}
                        icon={<ArrowDownUp />}
                      >
                        Counter
                      </Button>
                      <Button
                        onClick={() => decide(offer, "accepted")}
                        disabled={busy}
                        icon={<Check />}
                      >
                        Accept
                      </Button>
                    </div>
                  )}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<MessageCircleMore />}
          title="No offers yet"
          text={
            account?.role === "driver"
              ? "Find a matching request from one of your active trips to send an offer."
              : "Offers from compatible drivers will appear here."
          }
        />
      )}
      <Modal
        open={Boolean(counter)}
        title="Make a counteroffer"
        onClose={closeCounter}
      >
        <form className="simple-form" onSubmit={counterOffer}>
          <p>
            The current offer is <strong>{money(counter?.amountDA)}</strong>.
            Move the slider to choose a price that works for you.
          </p>
          {counterRangeLoading ? (
            <Skeleton rows={2} />
          ) : counterEstimate ? (
            <PriceSelector
              estimate={counterEstimate}
              value={counterAmount}
              onChange={setCounterAmount}
              showSplit={account?.role === "driver"}
            />
          ) : null}
          <Button type="submit" busy={busy} disabled={!counterEstimate}>
            Send counteroffer
          </Button>
        </form>
      </Modal>
      <PublicProfileModal
        accountId={profileId}
        onClose={() => setProfileId(null)}
      />
    </Page>
  );
}
