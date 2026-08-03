import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Box,
  CalendarDays,
  Check,
  ClipboardCheck,
  FileCheck2,
  MapPin,
  Plus,
  Radio,
  Route,
  Search,
  ShieldCheck,
  Snowflake,
  Trash2,
  Truck,
  Upload,
  X,
} from "lucide-react";
import { apiFetch, upload } from "../lib/api";
import {
  centerOf,
  date,
  idOf,
  items,
  localInputDate,
  money,
  nearestWilaya,
  title,
} from "../lib/format";
import {
  Badge,
  Button,
  Confirm,
  Empty,
  Field,
  FileDrop,
  Loading,
  RouteLine,
  Sheet,
} from "../components/UI";
import CurrentLocationButton from "../components/CurrentLocationButton";
import PriceSelector, { initialPrice } from "../components/PriceSelector";

const vehicleBlank = {
  make: "",
  model: "",
  year: new Date().getFullYear(),
  registrationNumber: "",
  capacityKg: "",
  capacityVolumeM3: "",
  hasRefrigeration: false,
  carteGriseNumber: "",
  file: null,
};
const applicationBlank = {
  vehicleId: "",
  licenceNumber: "",
  licenceIssuedAt: "",
  casierJudiciaireNumber: "",
  licenseFile: null,
  recordFile: null,
};
const tripBlank = () => ({
  vehicleId: "",
  departureWilayaCode: "",
  departureAddress: "",
  departureCoordinates: null,
  arrivalWilayaCode: "",
  arrivalAddress: "",
  departureAt: localInputDate(24),
  shift: "day",
});

export default function DriveScreen({
  account,
  refreshAccount,
  notify,
  onNavigate,
}) {
  const [tab, setTab] = useState(
    account.driverApprovalStatus === "approved" ? "trips" : "setup",
  );
  const [vehicles, setVehicles] = useState([]);
  const [application, setApplication] = useState(null);
  const [trips, setTrips] = useState([]);
  const [wilayas, setWilayas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [vehicle, setVehicle] = useState(vehicleBlank);
  const [applicationForm, setApplicationForm] = useState(applicationBlank);
  const [trip, setTrip] = useState(tripBlank);
  const [sheet, setSheet] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancelTrip, setCancelTrip] = useState(null);
  const [matches, setMatches] = useState({ trip: null, requests: [] });
  const [offer, setOffer] = useState({
    requestId: "",
    tripId: "",
    amountDA: "",
    estimate: null,
  });
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [dismissedRequests, setDismissedRequests] = useState([]);
  const wilayaMap = useMemo(
    () => new Map(wilayas.map((w) => [w.code, w])),
    [wilayas],
  );

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [vehicleResult, appResult, tripResult] = await Promise.allSettled([
        apiFetch("/vehicles/me"),
        apiFetch("/driver-applications/me"),
        account.driverApprovalStatus === "approved"
          ? apiFetch("/driver-trips/me?limit=100")
          : Promise.resolve(null),
      ]);
      if (vehicleResult.status === "fulfilled")
        setVehicles(items(vehicleResult.value, "vehicles"));
      if (appResult.status === "fulfilled")
        setApplication(appResult.value.data.application);
      if (tripResult.status === "fulfilled")
        setTrips(items(tripResult.value, "trips"));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
    apiFetch("/wilayas?limit=100")
      .then((payload) => setWilayas(items(payload)))
      .catch(() => {});
  }, [account.driverApprovalStatus]);

  async function createVehicle(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const vehicleRegistrationFileId = (
        await upload(vehicle.file, "vehicle_registration")
      ).id;
      const payload = await apiFetch("/vehicles", {
        method: "POST",
        body: {
          make: vehicle.make,
          model: vehicle.model,
          year: Number(vehicle.year),
          registrationNumber: vehicle.registrationNumber,
          capacityKg: Number(vehicle.capacityKg),
          ...(vehicle.capacityVolumeM3
            ? { capacityVolumeM3: Number(vehicle.capacityVolumeM3) }
            : {}),
          hasRefrigeration: vehicle.hasRefrigeration,
          carteGriseNumber: vehicle.carteGriseNumber,
          vehicleRegistrationFileId,
        },
      });
      notify("Vehicle registered");
      setVehicle(vehicleBlank);
      setApplicationForm({
        ...applicationBlank,
        vehicleId: idOf(payload.data.vehicle),
      });
      setSheet("application");
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitApplication(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const [driverLicense, criminalRecord] = await Promise.all([
        upload(applicationForm.licenseFile, "driver_license"),
        upload(applicationForm.recordFile, "criminal_record"),
      ]);
      const body = {
        vehicleId: applicationForm.vehicleId,
        licenceNumber: applicationForm.licenceNumber,
        licenceIssuedAt: applicationForm.licenceIssuedAt,
        driverLicenseFileId: driverLicense.id,
        casierJudiciaireNumber: applicationForm.casierJudiciaireNumber,
        criminalRecordFileId: criminalRecord.id,
      };
      await apiFetch(
        application ? "/driver-applications/me" : "/driver-applications",
        { method: application ? "PATCH" : "POST", body },
      );
      notify(application ? "Application resubmitted" : "Application submitted");
      setSheet("");
      await load();
      await refreshAccount();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function createTrip(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = {
        vehicleId: trip.vehicleId,
        departure: {
          wilayaCode: trip.departureWilayaCode,
          address: trip.departureAddress,
          location: {
            type: "Point",
            coordinates:
              trip.departureCoordinates ||
              centerOf(wilayaMap.get(trip.departureWilayaCode)),
          },
        },
        ...(trip.arrivalWilayaCode
          ? {
              arrival: {
                wilayaCode: trip.arrivalWilayaCode,
                address: trip.arrivalAddress,
                location: {
                  type: "Point",
                  coordinates: centerOf(wilayaMap.get(trip.arrivalWilayaCode)),
                },
              },
            }
          : {}),
        departureAt: new Date(trip.departureAt).toISOString(),
        shift: trip.shift,
      };
      await apiFetch("/driver-trips", { method: "POST", body });
      notify("Trip published — your live request radar is ready");
      setSheet("");
      setTrip(tripBlank());
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function findMatches(selectedTrip) {
    setMatches({ trip: selectedTrip, requests: [] });
    setSheet("matches");
    try {
      const payload = await apiFetch(
        `/driver-trips/${idOf(selectedTrip)}/matches?limit=100`,
      );
      setMatches({ trip: selectedTrip, requests: items(payload) });
    } catch (requestError) {
      notify(requestError.message);
    }
  }

  async function prepareOffer(request, selectedTrip = matches.trip) {
    const base = {
      requestId: request.requestId || idOf(request),
      tripId: idOf(selectedTrip),
      amountDA: "",
      estimate: null,
    };
    setOffer(base);
    setSheet("offer");
    try {
      const payload = await apiFetch("/price-estimates", {
        method: "POST",
        body: { requestId: base.requestId, tripId: base.tripId },
      });
      const estimate = payload.data.estimate;
      setOffer({
        ...base,
        estimate,
        amountDA: initialPrice(estimate.minimum, estimate.maximum),
      });
    } catch (requestError) {
      notify(requestError.message);
    }
  }

  async function sendOffer(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await apiFetch(`/delivery-requests/${offer.requestId}/offers`, {
        method: "POST",
        body: { tripId: offer.tripId, amountDA: Number(offer.amountDA) },
      });
      notify("Offer sent to the sender");
      setSheet("matches");
    } catch (requestError) {
      notify(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancelSelectedTrip() {
    try {
      await apiFetch(`/driver-trips/${cancelTrip}`, { method: "DELETE" });
      notify("Trip cancelled");
      setCancelTrip(null);
      await load();
    } catch (requestError) {
      notify(requestError.message);
    }
  }

  const approved = account.driverApprovalStatus === "approved";
  const activeTrips = trips.filter((item) => item.status === "active");
  const activeTripKey = activeTrips
    .map((item) => idOf(item))
    .sort()
    .join(",");

  useEffect(() => {
    if (!approved || !account.isOnline || !activeTrips.length) {
      setIncomingRequests([]);
      return undefined;
    }
    let cancelled = false;
    const refreshIncoming = async () => {
      const results = await Promise.allSettled(
        activeTrips.map(async (activeTrip) => {
          const payload = await apiFetch(
            `/driver-trips/${idOf(activeTrip)}/matches?limit=100`,
          );
          return items(payload).map((request) => ({
            ...request,
            trip: activeTrip,
          }));
        }),
      );
      if (cancelled) return;
      const bestByRequest = new Map();
      for (const result of results) {
        if (result.status !== "fulfilled") continue;
        for (const request of result.value) {
          const current = bestByRequest.get(request.requestId);
          if (!current || request.pickupDistanceKm < current.pickupDistanceKm)
            bestByRequest.set(request.requestId, request);
        }
      }
      setIncomingRequests(
        [...bestByRequest.values()].sort(
          (a, b) => a.pickupDistanceKm - b.pickupDistanceKm,
        ),
      );
    };
    const handleRequestChange = () => refreshIncoming();
    refreshIncoming();
    const recoveryInterval = window.setInterval(refreshIncoming, 15000);
    window.addEventListener("yasgo:request.match.created", handleRequestChange);
    window.addEventListener("yasgo:request.cancelled", handleRequestChange);
    return () => {
      cancelled = true;
      window.clearInterval(recoveryInterval);
      window.removeEventListener(
        "yasgo:request.match.created",
        handleRequestChange,
      );
      window.removeEventListener(
        "yasgo:request.cancelled",
        handleRequestChange,
      );
    };
  }, [approved, account.isOnline, activeTripKey]);

  const visibleIncomingRequests = incomingRequests.filter(
    (request) => !dismissedRequests.includes(request.requestId),
  );
  return (
    <div className="screen">
      <header className="screen-heading">
        <div>
          <span className="kicker">Driver workspace</span>
          <h1>Drive & earn</h1>
          <p>Turn spare vehicle capacity into useful, paid kilometres.</p>
        </div>
        {approved ? (
          <Button
            size="lg"
            onClick={() => {
              setTrip({ ...tripBlank(), vehicleId: idOf(vehicles[0]) || "" });
              setSheet("trip");
            }}
          >
            <Plus size={18} /> Publish trip
          </Button>
        ) : null}
      </header>
      <div className="page-tabs">
        <button
          className={tab === "setup" ? "active" : ""}
          onClick={() => setTab("setup")}
        >
          <ShieldCheck size={18} /> Driver setup
        </button>
        <button
          className={tab === "trips" ? "active" : ""}
          onClick={() => setTab("trips")}
          disabled={!approved}
        >
          <Route size={18} /> My trips
        </button>
      </div>
      {error && !sheet ? (
        <div className="alert alert--error">{error}</div>
      ) : null}
      {!loading && tab === "trips" && activeTrips.length ? (
        <section className="request-radar">
          <header>
            <span className="request-radar__signal">
              <Radio size={19} />
              <i />
            </span>
            <div>
              <span className="kicker">Live request radar</span>
              <h2>
                {!account.isOnline
                  ? "Request radar paused"
                  : visibleIncomingRequests.length
                    ? `${visibleIncomingRequests.length} cargo ${visibleIncomingRequests.length === 1 ? "request" : "requests"} nearby`
                    : "Scanning for cargo"}
              </h2>
              <p>
                {account.isOnline
                  ? "Matches appear automatically for fixed and open-destination trips."
                  : "Go online to start receiving compatible delivery requests."}
              </p>
            </div>
            <Badge value={account.isOnline ? "online" : "offline"} />
          </header>
          {!account.isOnline ? (
            <div className="request-radar__empty request-radar__empty--offline">
              <span>
                <Radio size={21} />
              </span>
              <p>
                <strong>You’re offline</strong>
                <small>
                  Your published trips stay saved while the radar is paused.
                </small>
              </p>
              <Button
                size="sm"
                variant="light"
                onClick={() => onNavigate("home")}
              >
                Go to availability
              </Button>
            </div>
          ) : visibleIncomingRequests.length ? (
            <div className="incoming-request-strip">
              {visibleIncomingRequests.map((request, index) => (
                <article
                  className={
                    index === 0
                      ? "incoming-request incoming-request--best"
                      : "incoming-request"
                  }
                  key={`${request.requestId}-${idOf(request.trip)}`}
                >
                  <div className="incoming-request__top">
                    <span>
                      {request.requiresRefrigeration ? (
                        <Snowflake size={21} />
                      ) : (
                        <Box size={21} />
                      )}
                    </span>
                    <div>
                      <small>
                        {index === 0 ? "Closest pickup" : `Match ${index + 1}`}
                      </small>
                      <strong>
                        {request.weightKg} kg{" "}
                        {request.requiresRefrigeration
                          ? "cold-chain cargo"
                          : "merchandise"}
                      </strong>
                    </div>
                    <button
                      type="button"
                      aria-label="Pass on this request"
                      onClick={() =>
                        setDismissedRequests((current) => [
                          ...current,
                          request.requestId,
                        ])
                      }
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <RouteLine
                    from={{ address: request.pickupWilaya }}
                    to={{ address: request.destinationWilaya }}
                    compact
                  />
                  <div className="incoming-request__meta">
                    <span>
                      <MapPin size={14} />
                      {Math.round(request.pickupDistanceKm || 0)} km to pickup
                    </span>
                    <span>
                      {request.trip.arrival
                        ? "Fixed route"
                        : "Open destination"}
                    </span>
                  </div>
                  <footer>
                    <small>Preferred {date(request.preferredDate, true)}</small>
                    <Button
                      size="sm"
                      onClick={() => {
                        setMatches({
                          trip: request.trip,
                          requests: incomingRequests.filter(
                            (item) => idOf(item.trip) === idOf(request.trip),
                          ),
                        });
                        prepareOffer(request, request.trip);
                      }}
                    >
                      View price <ArrowRight size={16} />
                    </Button>
                  </footer>
                </article>
              ))}
            </div>
          ) : (
            <div className="request-radar__empty">
              <span>
                <Search size={21} />
              </span>
              <p>
                <strong>You’re online</strong>
                <small>
                  We’ll surface compatible requests here as soon as users post
                  them.
                </small>
              </p>
            </div>
          )}
        </section>
      ) : null}
      {loading ? (
        <Loading rows={4} />
      ) : tab === "setup" ? (
        <>
          <section
            className={`approval-hero approval-hero--${account.driverApprovalStatus || "not_submitted"}`}
          >
            <div>
              <span className="kicker kicker--light">Verification status</span>
              <h2>
                {approved
                  ? "You’re cleared to carry."
                  : application
                    ? "Your file is being reviewed."
                    : "Complete your driver file."}
              </h2>
              <p>
                {approved
                  ? "Publish trips, discover matching requests, and make secure offers."
                  : application
                    ? "An administrator will verify your documents before trips unlock."
                    : "Register a vehicle and upload the required documents to begin."}
              </p>
            </div>
            <div className="approval-seal">
              <BadgeCheck size={35} />
              <span>
                {title(account.driverApprovalStatus || "not submitted")}
              </span>
            </div>
          </section>
          <section className="setup-steps">
            <div className={vehicles.length ? "done" : "active"}>
              <span>{vehicles.length ? <Check size={17} /> : "1"}</span>
              <p>
                <strong>Add a vehicle</strong>
                <small>Capacity and registration</small>
              </p>
            </div>
            <i />
            <div
              className={application ? "done" : vehicles.length ? "active" : ""}
            >
              <span>{application ? <Check size={17} /> : "2"}</span>
              <p>
                <strong>Submit documents</strong>
                <small>Licence and criminal record</small>
              </p>
            </div>
            <i />
            <div className={approved ? "done" : application ? "active" : ""}>
              <span>{approved ? <Check size={17} /> : "3"}</span>
              <p>
                <strong>Get approved</strong>
                <small>Manual verification</small>
              </p>
            </div>
          </section>
          <div className="setup-cards">
            <article>
              <span className="setup-card__icon">
                <Truck size={24} />
              </span>
              <div>
                <span className="kicker">Step one</span>
                <h3>Your vehicles</h3>
                <p>Register the vehicle you’ll use to transport merchandise.</p>
              </div>
              {vehicles.length ? (
                <div className="vehicle-stack">
                  {vehicles.map((item) => (
                    <div key={idOf(item)}>
                      <Truck size={18} />
                      <p>
                        <strong>
                          {item.make} {item.model}
                        </strong>
                        <small>
                          {item.registrationNumber} · {item.capacityKg} kg
                          {item.hasRefrigeration ? " · Refrigerated" : ""}
                        </small>
                      </p>
                      {item.hasRefrigeration ? (
                        <Snowflake
                          size={16}
                          aria-label="Refrigerated vehicle"
                        />
                      ) : (
                        <Badge value={item.isActive ? "active" : "inactive"} />
                      )}
                    </div>
                  ))}
                </div>
              ) : null}
              <Button
                variant="soft"
                onClick={() => {
                  setError("");
                  setSheet("vehicle");
                }}
              >
                <Plus size={17} /> Add a vehicle
              </Button>
            </article>
            <article className={!vehicles.length ? "disabled-card" : ""}>
              <span className="setup-card__icon setup-card__icon--pink">
                <ClipboardCheck size={24} />
              </span>
              <div>
                <span className="kicker">Step two</span>
                <h3>Driver application</h3>
                <p>
                  Your documents stay private and are visible only to admins.
                </p>
              </div>
              {application ? (
                <div className="application-state">
                  <FileCheck2 size={21} />
                  <p>
                    <small>Current application</small>
                    <strong>
                      <Badge value={application.status} />
                    </strong>
                    {application.decisionNote ? (
                      <span>{application.decisionNote}</span>
                    ) : null}
                  </p>
                </div>
              ) : null}
              {!approved ? (
                <Button
                  disabled={!vehicles.length}
                  variant="soft"
                  onClick={() => {
                    setApplicationForm({
                      ...applicationBlank,
                      vehicleId: idOf(vehicles[0]) || "",
                    });
                    setError("");
                    setSheet("application");
                  }}
                >
                  {application?.status === "rejected"
                    ? "Correct & resubmit"
                    : "Submit application"}
                  <ArrowRight size={17} />
                </Button>
              ) : (
                <div className="verified-strip">
                  <BadgeCheck size={19} /> Documents verified
                </div>
              )}
            </article>
          </div>
        </>
      ) : (
        <section className="section-block section-block--flush">
          <header className="section-title">
            <div>
              <span className="kicker">Your routes</span>
              <h2>Published trips</h2>
            </div>
            <Button
              onClick={() => {
                setTrip({ ...tripBlank(), vehicleId: idOf(vehicles[0]) || "" });
                setSheet("trip");
              }}
            >
              <Plus size={17} /> New trip
            </Button>
          </header>
          {trips.length === 0 ? (
            <Empty
              icon={Route}
              title="No routes published"
              text="Add a planned journey and we’ll show cargo that fits."
              action={
                <Button onClick={() => setSheet("trip")}>
                  <Plus size={17} /> Publish your first trip
                </Button>
              }
            />
          ) : (
            <div className="trip-grid">
              {trips.map((item) => (
                <article className="trip-card" key={idOf(item)}>
                  <header>
                    <span>
                      <Truck size={22} />
                    </span>
                    <div>
                      <strong>
                        {item.vehicle?.make} {item.vehicle?.model}
                      </strong>
                      <small>
                        {item.vehicle?.capacityKg} kg capacity ·{" "}
                        {title(item.shift)} shift
                      </small>
                    </div>
                    <Badge value={item.status} />
                  </header>
                  <RouteLine
                    from={item.departure}
                    to={item.arrival || { address: "Open destination" }}
                  />
                  <footer>
                    <span>
                      <CalendarDays size={15} />
                      {date(item.departureAt, true)}
                    </span>
                    {item.status === "active" ? (
                      <div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setCancelTrip(idOf(item))}
                        >
                          <Trash2 size={16} />
                        </Button>
                        <Button size="sm" onClick={() => findMatches(item)}>
                          <Search size={16} /> Browse requests
                        </Button>
                      </div>
                    ) : null}
                  </footer>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {sheet === "vehicle" ? (
        <Sheet
          wide
          title="Register a vehicle"
          subtitle="Add capacity for safe merchandise transport."
          onClose={() => setSheet("")}
        >
          <form className="sheet-form" onSubmit={createVehicle}>
            {error ? <div className="alert alert--error">{error}</div> : null}
            <div className="form-two">
              <Field label="Make">
                <input
                  required
                  placeholder="Renault"
                  value={vehicle.make}
                  onChange={(e) =>
                    setVehicle({ ...vehicle, make: e.target.value })
                  }
                />
              </Field>
              <Field label="Model">
                <input
                  required
                  placeholder="Master"
                  value={vehicle.model}
                  onChange={(e) =>
                    setVehicle({ ...vehicle, model: e.target.value })
                  }
                />
              </Field>
              <Field label="Year">
                <input
                  required
                  type="number"
                  min="1980"
                  max={new Date().getFullYear()}
                  value={vehicle.year}
                  onChange={(e) =>
                    setVehicle({ ...vehicle, year: e.target.value })
                  }
                />
              </Field>
              <Field label="Registration number">
                <input
                  required
                  placeholder="00123-116-16"
                  value={vehicle.registrationNumber}
                  onChange={(e) =>
                    setVehicle({
                      ...vehicle,
                      registrationNumber: e.target.value,
                    })
                  }
                />
              </Field>
              <Field label="Capacity (kg)">
                <input
                  required
                  type="number"
                  min="1"
                  value={vehicle.capacityKg}
                  onChange={(e) =>
                    setVehicle({ ...vehicle, capacityKg: e.target.value })
                  }
                />
              </Field>
              <Field label="Volume (m³)" hint="Optional">
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={vehicle.capacityVolumeM3}
                  onChange={(e) =>
                    setVehicle({ ...vehicle, capacityVolumeM3: e.target.value })
                  }
                />
              </Field>
            </div>
            <label
              className={`feature-toggle${vehicle.hasRefrigeration ? " feature-toggle--active" : ""}`}
            >
              <input
                type="checkbox"
                checked={vehicle.hasRefrigeration}
                onChange={(e) =>
                  setVehicle({ ...vehicle, hasRefrigeration: e.target.checked })
                }
              />
              <span>
                <Snowflake size={21} />
              </span>
              <p>
                <strong>Refrigerated vehicle</strong>
                <small>
                  This vehicle can safely carry cold-chain merchandise.
                </small>
              </p>
              <i aria-hidden="true" />
            </label>
            <Field label="Carte grise number">
              <input
                required
                value={vehicle.carteGriseNumber}
                onChange={(e) =>
                  setVehicle({ ...vehicle, carteGriseNumber: e.target.value })
                }
              />
            </Field>
            <FileDrop
              label="Upload vehicle registration"
              file={vehicle.file}
              onChange={(file) => setVehicle({ ...vehicle, file })}
            />
            <Button size="lg" className="full-width" loading={busy}>
              Upload & register <ArrowRight size={18} />
            </Button>
          </form>
        </Sheet>
      ) : null}

      {sheet === "application" ? (
        <Sheet
          wide
          title={application ? "Update your application" : "Driver application"}
          subtitle="Private documents are securely uploaded."
          onClose={() => setSheet("")}
        >
          <form className="sheet-form" onSubmit={submitApplication}>
            {error ? <div className="alert alert--error">{error}</div> : null}
            <Field label="Vehicle">
              <select
                required
                value={applicationForm.vehicleId}
                onChange={(e) =>
                  setApplicationForm({
                    ...applicationForm,
                    vehicleId: e.target.value,
                  })
                }
              >
                {vehicles.map((v) => (
                  <option key={idOf(v)} value={idOf(v)}>
                    {v.make} {v.model} — {v.registrationNumber}
                  </option>
                ))}
              </select>
            </Field>
            <div className="form-two">
              <Field label="Licence number">
                <input
                  required
                  minLength="2"
                  value={applicationForm.licenceNumber}
                  onChange={(e) =>
                    setApplicationForm({
                      ...applicationForm,
                      licenceNumber: e.target.value,
                    })
                  }
                />
              </Field>
              <Field label="Issued on" hint="Must be at least 2 years old">
                <input
                  required
                  type="date"
                  value={applicationForm.licenceIssuedAt}
                  onChange={(e) =>
                    setApplicationForm({
                      ...applicationForm,
                      licenceIssuedAt: e.target.value,
                    })
                  }
                />
              </Field>
            </div>
            <FileDrop
              label="Upload driving licence"
              file={applicationForm.licenseFile}
              onChange={(licenseFile) =>
                setApplicationForm({ ...applicationForm, licenseFile })
              }
            />
            <FileDrop
              label="Upload criminal record"
              file={applicationForm.recordFile}
              onChange={(recordFile) =>
                setApplicationForm({ ...applicationForm, recordFile })
              }
            />
            <Field label="Casier judiciaire number">
              <input
                required
                minLength="2"
                value={applicationForm.casierJudiciaireNumber}
                onChange={(e) =>
                  setApplicationForm({
                    ...applicationForm,
                    casierJudiciaireNumber: e.target.value,
                  })
                }
              />
            </Field>
            <Button size="lg" className="full-width" loading={busy}>
              Submit for review <ArrowRight size={18} />
            </Button>
          </form>
        </Sheet>
      ) : null}

      {sheet === "trip" ? (
        <Sheet
          wide
          title="Publish a trip"
          subtitle="Share the route you already plan to drive."
          onClose={() => setSheet("")}
        >
          <form className="sheet-form" onSubmit={createTrip}>
            {error ? <div className="alert alert--error">{error}</div> : null}
            <Field label="Vehicle">
              <select
                required
                value={trip.vehicleId}
                onChange={(e) =>
                  setTrip({ ...trip, vehicleId: e.target.value })
                }
              >
                <option value="">Select a vehicle</option>
                {vehicles.map((v) => (
                  <option key={idOf(v)} value={idOf(v)}>
                    {v.make} {v.model} — {v.capacityKg} kg
                    {v.hasRefrigeration ? " — refrigerated" : ""}
                  </option>
                ))}
              </select>
            </Field>
            <CurrentLocationButton
              coordinates={trip.departureCoordinates}
              onLocation={({ coordinates }) => {
                const closestWilaya = nearestWilaya(wilayas, coordinates);
                setTrip((current) => ({
                  ...current,
                  departureCoordinates: coordinates,
                  ...(closestWilaya
                    ? { departureWilayaCode: closestWilaya.code }
                    : {}),
                }));
              }}
            />
            <div className="form-two">
              <Field label="Departure wilaya">
                <select
                  required
                  value={trip.departureWilayaCode}
                  onChange={(e) =>
                    setTrip({
                      ...trip,
                      departureWilayaCode: e.target.value,
                      departureCoordinates: null,
                    })
                  }
                >
                  <option value="">Choose</option>
                  {wilayas.map((w) => (
                    <option key={w.code} value={w.code}>
                      {w.code} — {w.nameFr}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Departure address">
                <input
                  required
                  value={trip.departureAddress}
                  onChange={(e) =>
                    setTrip({ ...trip, departureAddress: e.target.value })
                  }
                />
              </Field>
              <Field label="Arrival wilaya" hint="Optional for an open route">
                <select
                  value={trip.arrivalWilayaCode}
                  onChange={(e) =>
                    setTrip({ ...trip, arrivalWilayaCode: e.target.value })
                  }
                >
                  <option value="">Open destination</option>
                  {wilayas.map((w) => (
                    <option key={w.code} value={w.code}>
                      {w.code} — {w.nameFr}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Arrival address">
                <input
                  disabled={!trip.arrivalWilayaCode}
                  required={Boolean(trip.arrivalWilayaCode)}
                  value={trip.arrivalAddress}
                  onChange={(e) =>
                    setTrip({ ...trip, arrivalAddress: e.target.value })
                  }
                />
              </Field>
              <Field label="Departure time">
                <input
                  required
                  type="datetime-local"
                  value={trip.departureAt}
                  onChange={(e) =>
                    setTrip({ ...trip, departureAt: e.target.value })
                  }
                />
              </Field>
              <Field label="Shift">
                <select
                  value={trip.shift}
                  onChange={(e) => setTrip({ ...trip, shift: e.target.value })}
                >
                  <option value="day">Day</option>
                  <option value="night">Night</option>
                </select>
              </Field>
            </div>
            <Button size="lg" className="full-width" loading={busy}>
              Publish trip <ArrowRight size={18} />
            </Button>
          </form>
        </Sheet>
      ) : null}

      {sheet === "matches" ? (
        <Sheet
          wide
          title="Cargo matches"
          subtitle={
            matches.trip
              ? `${matches.trip.departure?.wilaya?.nameFr || matches.trip.departure?.address || "Departure"} → ${matches.trip.arrival?.wilaya?.nameFr || matches.trip.arrival?.address || "Any destination"}`
              : "Loading route"
          }
          onClose={() => setSheet("")}
        >
          {matches.requests.length === 0 ? (
            <Empty
              icon={Search}
              title="No matching cargo yet"
              text="New compatible requests will appear here."
            />
          ) : (
            <div className="match-list">
              {matches.requests.map((request) => (
                <article key={request.requestId}>
                  <header>
                    <span>
                      {request.requiresRefrigeration ? (
                        <Snowflake size={21} />
                      ) : (
                        <Box size={21} />
                      )}
                    </span>
                    <div>
                      <strong>
                        {request.requiresRefrigeration
                          ? "Refrigerated shipment"
                          : "Merchandise shipment"}
                      </strong>
                      <small>
                        {request.weightKg} kg ·{" "}
                        {Math.round(request.pickupDistanceKm || 0)} km from your
                        departure
                        {request.requiresRefrigeration ? " · Cold chain" : ""}
                      </small>
                    </div>
                    <Badge value="match" />
                  </header>
                  <RouteLine
                    from={{ address: request.pickupWilaya }}
                    to={{ address: request.destinationWilaya }}
                    compact
                  />
                  <footer>
                    <span>Preferred {date(request.preferredDate, true)}</span>
                    <Button size="sm" onClick={() => prepareOffer(request)}>
                      Price & offer <ArrowRight size={16} />
                    </Button>
                  </footer>
                </article>
              ))}
            </div>
          )}
        </Sheet>
      ) : null}

      {sheet === "offer" ? (
        <Sheet
          title="Choose your price"
          subtitle="Set a fair total within the calculated range."
          onClose={() => setSheet("matches")}
        >
          <form className="sheet-form" onSubmit={sendOffer}>
            {offer.estimate ? (
              <>
                <PriceSelector
                  estimate={offer.estimate}
                  value={offer.amountDA}
                  onChange={(amountDA) => setOffer({ ...offer, amountDA })}
                />
                {offer.estimate.factors?.requiresRefrigeration ? (
                  <p className="price-selector__note">
                    <Snowflake size={15} /> This range includes a{" "}
                    {Math.round(
                      (offer.estimate.factors.refrigerationFactor - 1) * 100,
                    )}
                    % cold-chain adjustment.
                  </p>
                ) : null}
              </>
            ) : (
              <Loading rows={2} />
            )}
            <Button size="lg" disabled={!offer.estimate} loading={busy}>
              Send {offer.amountDA ? money(offer.amountDA) : "offer"}{" "}
              <ArrowRight size={18} />
            </Button>
          </form>
        </Sheet>
      ) : null}
      <Confirm
        open={Boolean(cancelTrip)}
        title="Cancel this trip?"
        message="Any active matches tied to this route will no longer be available."
        danger
        confirmLabel="Cancel trip"
        onCancel={() => setCancelTrip(null)}
        onConfirm={cancelSelectedTrip}
      />
    </div>
  );
}
