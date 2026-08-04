import {
  Check,
  CircleCheck,
  Crosshair,
  Navigation,
  PackageCheck,
  RefreshCw,
  Star,
} from "lucide-react";
import { FormEvent, useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  Page,
  Skeleton,
  Status,
  useToast,
} from "../components/ui";
import { useApiData } from "../hooks/useApiData";
import { useRealtime } from "../hooks/useRealtime";
import { api, ApiError } from "../lib/api";
import {
  idOf,
  listFrom,
  money,
  shortDate,
  stopLabel,
  titleCase,
} from "../lib/format";
import { useAuth } from "../state/AuthContext";
import type { Delivery } from "../types";
import RouteMap from "../components/RouteMap";

const steps = ["accepted", "picked_up", "in_transit", "arrived", "delivered"];
export default function DeliveriesPage() {
  const { account } = useAuth();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const deliveries = useApiData<unknown>(
    account?.role === "admin"
      ? "/admin/deliveries?limit=100"
      : "/deliveries/me?limit=100",
    { items: [] },
  );
  const items = listFrom<Delivery>(deliveries.data);
  const selected = useMemo(
    () => items.find((item) => idOf(item) === params.get("id")) || items[0],
    [items, params],
  );
  const details = useApiData<{ delivery: Delivery }>(
    selected && account?.role !== "admin"
      ? `/deliveries/${idOf(selected)}`
      : null,
    { delivery: selected as Delivery },
  );
  const latest = useApiData<any>(
    selected ? `/deliveries/${idOf(selected)}/location-updates/latest` : null,
    { locationUpdate: null },
  );
  const current = details.data.delivery || selected;
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(false);
  const reloadDeliveries = deliveries.reload;
  const reloadDetails = details.reload;
  const reloadLatest = latest.reload;
  const reload = useCallback(() => {
    reloadDeliveries();
    reloadDetails();
    reloadLatest();
  }, [reloadDeliveries, reloadDetails, reloadLatest]);
  useRealtime(
    selected ? { type: "delivery", id: idOf(selected) } : null,
    reload,
  );
  async function advance() {
    if (!current) return;
    const currentIndex = steps.indexOf(current.status);
    const next = steps[Math.min(currentIndex + 1, steps.length - 1)];
    setBusy(true);
    try {
      const deliveryId = idOf(current);
      await api.patch(`/deliveries/${deliveryId}`, { status: next });
      if (next === "picked_up") {
        window.dispatchEvent(
          new CustomEvent("yasgo:tracking-start", {
            detail: { deliveryId },
          }),
        );
        toast("Pickup confirmed. Live location sharing is starting.");
      } else {
        toast(`Delivery marked ${titleCase(next)}.`);
      }
      window.dispatchEvent(new Event("yasgo:delivery-state-changed"));
      reload();
    } catch (cause) {
      toast(
        cause instanceof ApiError
          ? cause.message
          : "Unable to update delivery.",
        "error",
      );
    } finally {
      setBusy(false);
    }
  }
  async function shareLocation() {
    if (!current || !navigator.geolocation)
      return toast("Location is unavailable on this device.", "error");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          await api.post(`/deliveries/${idOf(current)}/location-updates`, {
            location: {
              type: "Point",
              coordinates: [coords.longitude, coords.latitude],
            },
            accuracyMeters: coords.accuracy,
            recordedAt: new Date().toISOString(),
          });
          toast("Live location shared.");
          latest.reload();
        } catch (cause) {
          toast(
            cause instanceof ApiError
              ? cause.message
              : "Unable to share location.",
            "error",
          );
        } finally {
          setBusy(false);
        }
      },
      () => {
        setBusy(false);
        toast("Allow location access to share your position.", "error");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }
  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!current) return;
    setBusy(true);
    const data = new FormData(event.currentTarget);
    try {
      await api.post(`/deliveries/${idOf(current)}/reviews`, {
        rating: Number(data.get("rating")),
        comment: String(data.get("comment")) || undefined,
      });
      toast("Thanks—your review helps the YasGo community.");
      setReview(false);
    } catch (cause) {
      toast(
        cause instanceof ApiError ? cause.message : "Unable to send review.",
        "error",
      );
    } finally {
      setBusy(false);
    }
  }
  const arrivalEligibility = latest.data?.arrivalEligibility;
  const latestLocation =
    latest.data?.locationUpdate?.location || latest.data?.location;
  const latestAccuracy =
    latest.data?.locationUpdate?.accuracyMeters || latest.data?.accuracyMeters;
  const arrivalBlocked =
    current?.status === "in_transit" && !arrivalEligibility?.canMarkArrived;
  const arrivalDistance = Number(arrivalEligibility?.distanceMeters);
  const arrivalMessage = arrivalBlocked
    ? Number.isFinite(arrivalDistance)
      ? `${arrivalDistance >= 1000 ? `${(arrivalDistance / 1000).toFixed(arrivalDistance >= 10000 ? 0 : 1)} km` : `${Math.round(arrivalDistance)} m`} from destination · enter the ${arrivalEligibility.radiusMeters || current?.arrivalRadiusMeters || 500} m arrival zone to continue.`
      : "A recent, accurate GPS location is required before marking arrival."
    : "";
  return (
    <Page>
      <div className="page-head">
        <div>
          <span className="eyebrow">Live tracking</span>
          <h1>
            {account?.role === "admin"
              ? "Delivery monitoring"
              : "Your deliveries"}
          </h1>
          <p>Status, route and driver location.</p>
        </div>
        <Button variant="secondary" icon={<RefreshCw />} onClick={reload}>
          Refresh
        </Button>
      </div>
      {deliveries.loading ? (
        <Skeleton rows={4} />
      ) : items.length ? (
        <div className="tracking-layout">
          <aside className="delivery-list">
            {items.map((delivery) => (
              <button
                key={idOf(delivery)}
                className={idOf(delivery) === idOf(selected) ? "active" : ""}
                onClick={() => setParams({ id: idOf(delivery) })}
              >
                <span className="resource-icon">
                  <PackageCheck />
                </span>
                <div>
                  <strong>
                    {stopLabel(delivery.request?.pickup, "Pickup")} →{" "}
                    {stopLabel(delivery.request?.destination, "Destination")}
                  </strong>
                  <small>
                    {shortDate(delivery.createdAt)} ·{" "}
                    {money(delivery.acceptedOffer?.amountDA)}
                  </small>
                </div>
                <Status value={delivery.status} />
              </button>
            ))}
          </aside>
          {current && (
            <section className="tracking-detail">
              <div className="tracking-map-wrap">
                <RouteMap
                  from={current.request?.pickup}
                  to={current.request?.destination}
                  liveLocation={latestLocation}
                  accuracyMeters={latestAccuracy}
                  arrivalRadiusMeters={
                    latest.data?.arrivalEligibility?.radiusMeters ||
                    current.arrivalRadiusMeters ||
                    500
                  }
                />
                <div className="map-badge">
                  <i className="live-dot is-live" />{" "}
                  {latestLocation
                    ? "Live location received"
                    : "Waiting for driver GPS"}
                </div>
              </div>
              <Card className="tracking-summary">
                <div>
                  <span className="eyebrow">
                    Delivery #{idOf(current).slice(-6)}
                  </span>
                  <h2>
                    {stopLabel(current.request?.pickup, "Pickup")} →{" "}
                    {stopLabel(current.request?.destination, "Destination")}
                  </h2>
                  <p>
                    {account?.role === "driver"
                      ? `Sender: ${current.sender?.fullName || "Customer"}`
                      : `Driver: ${current.driver?.fullName || "Assigned driver"}`}
                  </p>
                </div>
                <Status value={current.status} />
              </Card>
              <div className="timeline">
                {steps.map((step, index) => {
                  const active = index <= steps.indexOf(current.status);
                  return (
                    <div className={active ? "active" : ""} key={step}>
                      <span>{active ? <Check /> : index + 1}</span>
                      <small>{titleCase(step)}</small>
                    </div>
                  );
                })}
              </div>
              {account?.role === "driver" &&
                !["delivered", "cancelled"].includes(current.status) && (
                  <div className="driver-actions">
                    {["picked_up", "in_transit"].includes(current.status) ? (
                      <Button
                        variant="secondary"
                        icon={<Crosshair />}
                        onClick={shareLocation}
                        busy={busy}
                      >
                        Refresh live location
                      </Button>
                    ) : (
                      <p className="tracking-auto-note" role="status">
                        Live location sharing starts automatically after pickup.
                      </p>
                    )}
                    <Button
                      icon={<CircleCheck />}
                      onClick={advance}
                      busy={busy}
                      disabled={arrivalBlocked}
                    >
                      {current.status === "arrived"
                        ? "Mark delivered"
                        : `Mark ${titleCase(steps[steps.indexOf(current.status) + 1])}`}
                    </Button>
                    {arrivalMessage && (
                      <p className="arrival-guidance" role="status">
                        <Navigation /> {arrivalMessage}
                      </p>
                    )}
                  </div>
                )}
              {current.status === "delivered" && account?.role !== "admin" && (
                <Button
                  variant="secondary"
                  icon={<Star />}
                  onClick={() => setReview(true)}
                >
                  Leave a review
                </Button>
              )}
            </section>
          )}
        </div>
      ) : (
        <EmptyState
          icon={<PackageCheck />}
          title="No deliveries yet"
          text="Accepted offers appear here as active deliveries."
        />
      )}
      <Modal
        open={review}
        title="How did it go?"
        onClose={() => setReview(false)}
      >
        <form className="simple-form" onSubmit={submitReview}>
          <Field label="Rating">
            <select name="rating" required defaultValue="5">
              <option value="5">★★★★★ Excellent</option>
              <option value="4">★★★★ Good</option>
              <option value="3">★★★ Okay</option>
              <option value="2">★★ Needs improvement</option>
              <option value="1">★ Poor</option>
            </select>
          </Field>
          <Field label="Comment (optional)">
            <textarea
              name="comment"
              rows={4}
              maxLength={1000}
              placeholder="Share something helpful..."
            />
          </Field>
          <Button type="submit" busy={busy}>
            Send review
          </Button>
        </form>
      </Modal>
    </Page>
  );
}
