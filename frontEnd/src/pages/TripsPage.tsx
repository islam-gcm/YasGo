import {
  ArrowRight,
  Clock3,
  MapPin,
  Moon,
  Navigation,
  Route,
  Search,
  Sun,
  Trash2,
  Truck,
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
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
import {
  api,
  ApiError,
  apiFieldErrors,
  clearFieldError,
  type FieldErrors,
} from "../lib/api";
import { idOf, listFrom, locationLabel, money, shortDate } from "../lib/format";
import type { Trip, Vehicle, Wilaya } from "../types";
import { useNegotiation } from "../components/NegotiationWorkspace";
import { useAuth } from '../state/AuthContext';

type Match = {
  requestId: string;
  pickupWilaya: string;
  pickupLandmark?: string;
  destinationWilaya: string;
  destinationLandmark?: string;
  pickupDistanceKm: number;
  distanceBasis?: "live" | "area_center";
  tripDistanceKm: number;
  weightKg: number;
  requiresRefrigeration: boolean;
  preferredDate: string;
};

const localDateTimeValue = (date = new Date()) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  local.setSeconds(0, 0);
  return local.toISOString().slice(0, 16);
};

type TripDraft = {
  vehicleId: string;
  departureCode: string;
  arrivalCode: string;
  departureAt: string;
  shift: "day" | "night";
};

const emptyTripDraft = (): TripDraft => ({
  vehicleId: "",
  departureCode: "",
  arrivalCode: "",
  departureAt: localDateTimeValue(),
  shift: "day",
});

export default function TripsPage() {
  const { openNegotiation } = useNegotiation();
  const { account } = useAuth();
  const [params, setParams] = useSearchParams();
  const { toast } = useToast();
  const trips = useApiData<{ trips: Trip[] }>("/driver-trips/me", {
    trips: [],
  });
  const vehicles = useApiData<{ vehicles: Vehicle[] }>("/vehicles/me", {
    vehicles: [],
  });
  const wilayas = useApiData<Wilaya[]>("/wilayas", []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [tripDraft, setTripDraft] = useState(emptyTripDraft);
  const [minimumDepartureTime, setMinimumDepartureTime] = useState(
    localDateTimeValue,
  );
  const tripModalOpen = params.get("new") === "true";
  const activeVehicles = useMemo(
    () => vehicles.data.vehicles.filter((vehicle) => vehicle.isActive),
    [vehicles.data.vehicles],
  );
  const selected = useMemo(
    () => trips.data.trips.find((t) => idOf(t) === params.get("id")),
    [trips.data.trips, params],
  );
  useEffect(() => {
    if (tripModalOpen || trips.loading || selected?.status === "active") return;
    const nextActiveTrip = trips.data.trips.find(
      (trip) => trip.status === "active",
    );
    if (nextActiveTrip) {
      setParams({ id: idOf(nextActiveTrip) }, { replace: true });
    }
  }, [selected, setParams, tripModalOpen, trips.data.trips, trips.loading]);
  const matches = useApiData<unknown>(
    selected ? `/driver-trips/${idOf(selected)}/matches?limit=50` : null,
    { items: [] },
  );
  const matchItems = listFrom<Match>(matches.data);
  const reloadMatches = matches.reload;
  useEffect(() => {
    const refresh = () => reloadMatches();
    window.addEventListener("yasgo:request-changed", refresh);
    return () => window.removeEventListener("yasgo:request-changed", refresh);
  }, [reloadMatches]);
  useEffect(() => {
    if (!selected || !account?.isOnline) return;
    const refresh = () => {
      if (document.visibilityState === "visible") reloadMatches();
    };
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [account?.isOnline, reloadMatches, selected]);
  useEffect(() => {
    if (activeVehicles.length !== 1) return;
    setTripDraft((current) =>
      current.vehicleId
        ? current
        : { ...current, vehicleId: idOf(activeVehicles[0]) },
    );
  }, [activeVehicles]);
  useEffect(() => {
    if (!tripModalOpen) return;
    const keepTimingCurrent = () => {
      const now = localDateTimeValue();
      setMinimumDepartureTime(now);
      setTripDraft((current) => ({
        ...current,
        departureAt:
          !current.departureAt || current.departureAt < now
            ? now
            : current.departureAt,
      }));
    };
    keepTimingCurrent();
    const timer = window.setInterval(keepTimingCurrent, 30_000);
    return () => window.clearInterval(timer);
  }, [tripModalOpen]);
  const [offerMatch, setOfferMatch] = useState<Match | null>(null);
  const closeTripModal = () => {
    setParams({});
    setError("");
    setFieldErrors({});
    setTripDraft({
      ...emptyTripDraft(),
      vehicleId:
        activeVehicles.length === 1 ? idOf(activeVehicles[0]) : "",
    });
  };
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const selectedDate = new Date(tripDraft.departureAt);
    const currentMinute = new Date();
    currentMinute.setSeconds(0, 0);
    if (
      Number.isNaN(selectedDate.getTime()) ||
      selectedDate.getTime() < currentMinute.getTime()
    ) {
      setFieldErrors({
        departureAt: "Choose the current time or a future departure time.",
      });
      return;
    }
    setBusy(true);
    setError("");
    setFieldErrors({});
    try {
      await api.post("/driver-trips", {
        vehicleId: tripDraft.vehicleId,
        departure: { wilayaCode: tripDraft.departureCode },
        ...(tripDraft.arrivalCode
          ? { arrival: { wilayaCode: tripDraft.arrivalCode } }
          : {}),
        departureAt: selectedDate.toISOString(),
        shift: tripDraft.shift,
      });
      toast("Trip published. Go online to see matches.");
      closeTripModal();
      trips.reload();
    } catch (cause) {
      const nextFieldErrors = apiFieldErrors(cause, {
        "departure.wilayaCode": "departureCode",
        "arrival.wilayaCode": "arrivalCode",
      });
      setFieldErrors(nextFieldErrors);
      if (!Object.keys(nextFieldErrors).length)
        setError(cause instanceof ApiError ? cause.message : "Unable to publish trip.");
    } finally {
      setBusy(false);
    }
  }
  async function cancel(id: string) {
    if (!window.confirm("Cancel this trip?")) return;
    try {
      await api.delete(`/driver-trips/${id}`);
      toast("Trip cancelled.");
      trips.reload();
    } catch (cause) {
      toast(
        cause instanceof ApiError ? cause.message : "Unable to cancel.",
        "error",
      );
    }
  }
  async function sendOffer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !offerMatch) return;
    setBusy(true);
    const data = new FormData(event.currentTarget);
    try {
      await api.post(`/delivery-requests/${offerMatch.requestId}/offers`, {
        tripId: idOf(selected),
        amountDA: Number(data.get("amount")),
      });
      setOfferMatch(null);
      matches.reload();
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page>
      <div className="page-head">
        <div>
          <span className="eyebrow">Driver workspace</span>
          <h1>Trips & matches</h1>
          <p>Publish a trip to see compatible loads near your route.</p>
        </div>
        <Button icon={<Route />} onClick={() => setParams({ new: "true" })}>
          Publish trip
        </Button>
      </div>
      {trips.loading ? (
        <Skeleton rows={3} />
      ) : trips.data.trips.length ? (
        <div className="trip-layout">
          <div className="trip-list">
            {trips.data.trips.map((trip) => (
              <Card
                className={`trip-card ${selected && idOf(selected) === idOf(trip) ? "is-selected" : ""}`}
                key={idOf(trip)}
              >
                <button
                  className="trip-card__main"
                  onClick={() => setParams({ id: idOf(trip) })}
                >
                  <div className="trip-card__icon">
                    {trip.shift === "day" ? <Sun /> : <Moon />}
                  </div>
                  <div>
                    <small>{shortDate(trip.departureAt)}</small>
                    <h3>
                      {trip.departure.wilaya?.nameFr} →{" "}
                      {trip.arrival?.wilaya?.nameFr || "Open destination"}
                    </h3>
                    <p>
                      {trip.vehicle.make} {trip.vehicle.model} ·{" "}
                      {trip.vehicle.capacityKg} kg
                    </p>
                  </div>
                  <Status value={trip.status} />
                </button>
                {trip.status === "active" && (
                  <button
                    className="trip-delete"
                    onClick={() => cancel(idOf(trip))}
                  >
                    <Trash2 /> Cancel
                  </button>
                )}
              </Card>
            ))}
          </div>
          <aside className="matches-panel">
            <div className="section-row">
              <div>
                <span className="eyebrow">Best fit first</span>
                <h2>{selected ? "Matching loads" : "Select a trip"}</h2>
              </div>
              {selected && <Search />}
            </div>
            {!selected ? (
              <EmptyState
                icon={<Navigation />}
                title="Choose an active trip"
                text="Matching requests are sorted by pickup distance."
              />
            ) : matches.loading ? (
              <Skeleton rows={3} />
            ) : matches.error ? (
              <EmptyState
                icon={<Navigation />}
                title={
                  /online/i.test(matches.error)
                    ? "Go online to see matches"
                    : "Matching is temporarily unavailable"
                }
                text={matches.error}
              />
            ) : matchItems.length ? (
              <div className="match-list">
                {matchItems.map((match) => (
                  <Card key={match.requestId} className="match-card">
                    <div>
                      <span className="match-distance">
                        {match.distanceBasis === "live"
                          ? `${match.pickupDistanceKm.toFixed(1)} km from your live location`
                          : `About ${match.pickupDistanceKm.toFixed(1)} km from the area centre`}
                      </span>
                      {match.requiresRefrigeration && (
                        <span className="cold-badge">Cold</span>
                      )}
                    </div>
                    <h3>
                      {locationLabel(
                        match.pickupWilaya,
                        match.pickupLandmark,
                        "Pickup",
                      )}{" "}
                      <ArrowRight />{" "}
                      {locationLabel(
                        match.destinationWilaya,
                        match.destinationLandmark,
                        "Destination",
                      )}
                    </h3>
                    <p>
                      {match.weightKg} kg · {match.tripDistanceKm.toFixed(0)} km
                      route
                    </p>
                    <small>
                      <Clock3 /> {shortDate(match.preferredDate)}
                    </small>
                    <Button
                      onClick={() =>
                        openNegotiation({
                          requestId: match.requestId,
                          tripId: idOf(selected),
                          title: `${locationLabel(match.pickupWilaya, match.pickupLandmark, "Pickup")} → ${locationLabel(match.destinationWilaya, match.destinationLandmark, "Destination")}`,
                        })
                      }
                    >
                      Price & offer
                    </Button>
                  </Card>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<Truck />}
                title="No compatible loads yet"
                text="Stay online to receive new matching requests."
              />
            )}
          </aside>
        </div>
      ) : (
        <EmptyState
          icon={<Route />}
          title="No trips published"
          text="Add a route, schedule and vehicle to start matching."
          action={
            <Button onClick={() => setParams({ new: "true" })}>
              Publish first trip
            </Button>
          }
        />
      )}
      <Modal
        open={tripModalOpen}
        title="Publish a trip"
        onClose={closeTripModal}
      >
        <form className="simple-form" onSubmit={create}>
          <p className="trip-form-intro">
            Choose where you can start. Exact customer pickup points appear in
            your matches.
          </p>
          <Field
            label="Vehicle"
            error={fieldErrors.vehicleId}
            hint={
              activeVehicles.length
                ? "Only approved, active vehicles are available."
                : "Add and activate a vehicle before publishing a trip."
            }
          >
            <select
              name="vehicleId"
              value={tripDraft.vehicleId}
              onChange={(event) => {
                setTripDraft((current) => ({
                  ...current,
                  vehicleId: event.target.value,
                }));
                setFieldErrors((current) => clearFieldError(current, "vehicleId"));
              }}
              aria-invalid={Boolean(fieldErrors.vehicleId)}
              required
            >
              <option value="">Choose an active vehicle</option>
              {activeVehicles.map((v) => (
                <option value={idOf(v)} key={idOf(v)}>
                  {v.make} {v.model} · {v.capacityKg} kg
                </option>
              ))}
            </select>
          </Field>
          <div className="inline-fields">
            <Field
              label="Starting area"
              hint="The wilaya where you are ready to collect a load."
              error={fieldErrors.departureCode}
            >
              <select
                name="departureCode"
                value={tripDraft.departureCode}
                onChange={(event) => {
                  setTripDraft((current) => ({
                    ...current,
                    departureCode: event.target.value,
                  }));
                  setFieldErrors((current) => clearFieldError(current, "departureCode"));
                }}
                aria-invalid={Boolean(fieldErrors.departureCode)}
                required
              >
                <option value="">Choose a wilaya</option>
                {wilayas.data.map((w) => (
                  <option value={w.code} key={w.code}>
                    {w.nameFr}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Destination area (optional)"
              hint="Leave open to see compatible loads to any wilaya."
              error={fieldErrors.arrivalCode}
            >
              <select
                name="arrivalCode"
                value={tripDraft.arrivalCode}
                onChange={(event) =>
                  setTripDraft((current) => ({
                    ...current,
                    arrivalCode: event.target.value,
                  }))
                }
              >
                <option value="">Open destination</option>
                {wilayas.data.map((w) => (
                  <option value={w.code} key={w.code}>
                    {w.nameFr}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="inline-fields">
            <Field label="Departure time" error={fieldErrors.departureAt}>
              <input
                name="departureAt"
                type="datetime-local"
                min={minimumDepartureTime}
                value={tripDraft.departureAt}
                onChange={(event) => {
                  setTripDraft((current) => ({
                    ...current,
                    departureAt: event.target.value,
                  }));
                  setFieldErrors((current) => clearFieldError(current, "departureAt"));
                }}
                aria-invalid={Boolean(fieldErrors.departureAt)}
                required
              />
              <button
                type="button"
                className="trip-use-now"
                onClick={() => {
                  const now = localDateTimeValue();
                  setMinimumDepartureTime(now);
                  setTripDraft((current) => ({
                    ...current,
                    departureAt: now,
                  }));
                }}
              >
                Use now
              </button>
            </Field>
            <Field label="Shift" error={fieldErrors.shift}>
              <select
                name="shift"
                value={tripDraft.shift}
                onChange={(event) =>
                  setTripDraft((current) => ({
                    ...current,
                    shift: event.target.value as "day" | "night",
                  }))
                }
                required
              >
                <option value="day">Day</option>
                <option value="night">Night</option>
              </select>
            </Field>
          </div>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <Button
            type="submit"
            busy={busy}
            disabled={
              !tripDraft.vehicleId ||
              !tripDraft.departureCode ||
              !tripDraft.departureAt
            }
          >
            Publish trip <ArrowRight />
          </Button>
        </form>
      </Modal>
      <Modal
        open={Boolean(offerMatch)}
        title="Price this delivery"
        onClose={() => setOfferMatch(null)}
      >
        <form className="simple-form" onSubmit={sendOffer}>
          <Card className="summary-card">
            <MapPin />
            <div>
              <small>Route</small>
              <strong>
                {locationLabel(
                  offerMatch?.pickupWilaya,
                  offerMatch?.pickupLandmark,
                  "Pickup",
                )}{" "}
                →{" "}
                {locationLabel(
                  offerMatch?.destinationWilaya,
                  offerMatch?.destinationLandmark,
                  "Destination",
                )}
              </strong>
              <p>
                {offerMatch?.weightKg} kg · about{" "}
                {offerMatch?.tripDistanceKm.toFixed(0)} km
              </p>
            </div>
          </Card>
          <Field
            label="Offer amount (DZD)"
            hint="YasGo splits 80% to you and 20% platform fee."
          >
            <input name="amount" type="number" min="1" required autoFocus />
          </Field>
          <p className="split-note">
            Example: on {money(10000)}, you receive {money(8000)}.
          </p>
          <Button type="submit" busy={busy}>
            Send offer
          </Button>
        </form>
      </Modal>
    </Page>
  );
}
