import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Box,
  CalendarDays,
  Camera,
  Check,
  ChevronRight,
  ImagePlus,
  MapPin,
  PackageOpen,
  Plus,
  Scale,
  Snowflake,
  Trash2,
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

const blank = () => ({
  pickupWilayaCode: "",
  pickupAddress: "",
  pickupCoordinates: null,
  destinationWilayaCode: "",
  destinationAddress: "",
  productDescription: "",
  category: "General merchandise",
  weightKg: "",
  lengthCm: "",
  widthCm: "",
  heightCm: "",
  requiresRefrigeration: false,
  preferredDate: localInputDate(36),
  image: null,
});

export default function SendScreen({ account, notify }) {
  const [requests, setRequests] = useState([]);
  const [wilayas, setWilayas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [offers, setOffers] = useState([]);
  const [offerBusy, setOfferBusy] = useState(false);
  const [counter, setCounter] = useState({ id: "", amountDA: "" });
  const [cancelId, setCancelId] = useState(null);
  const [filter, setFilter] = useState("all");

  const wilayaMap = useMemo(
    () => new Map(wilayas.map((wilaya) => [wilaya.code, wilaya])),
    [wilayas],
  );
  const filteredRequests = requests.filter(
    (request) =>
      filter === "all" ||
      (filter === "open" &&
        ["pending", "negotiating"].includes(request.status)) ||
      (filter === "closed" &&
        ["accepted", "cancelled"].includes(request.status)),
  );
  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const payload = await apiFetch("/delivery-requests/me?limit=100");
      setRequests(items(payload));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
    apiFetch("/wilayas?limit=100")
      .then((payload) => setWilayas(items(payload)))
      .catch(() => {});
  }, []);

  async function openRequest(request) {
    setSelected(request);
    setOffers([]);
    try {
      const payload = await apiFetch(
        `/delivery-requests/${idOf(request)}/offers`,
      );
      setOffers(items(payload));
    } catch (requestError) {
      if (request.status === "negotiating") notify(requestError.message);
    }
  }

  async function createRequest(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      let imageFileId;
      if (form.image)
        imageFileId = (await upload(form.image, "product_image")).id;
      const body = {
        pickup: {
          wilayaCode: form.pickupWilayaCode,
          address: form.pickupAddress,
          location: {
            type: "Point",
            coordinates:
              form.pickupCoordinates ||
              centerOf(wilayaMap.get(form.pickupWilayaCode)),
          },
        },
        destination: {
          wilayaCode: form.destinationWilayaCode,
          address: form.destinationAddress,
          location: {
            type: "Point",
            coordinates: centerOf(wilayaMap.get(form.destinationWilayaCode)),
          },
        },
        productDescription: form.productDescription,
        category: form.category,
        weightKg: Number(form.weightKg),
        dimensions: {
          lengthCm: Number(form.lengthCm),
          widthCm: Number(form.widthCm),
          heightCm: Number(form.heightCm),
        },
        requiresRefrigeration: form.requiresRefrigeration,
        preferredDate: new Date(form.preferredDate).toISOString(),
        ...(imageFileId ? { imageFileId } : {}),
      };
      await apiFetch("/delivery-requests", { method: "POST", body });
      notify("Your transport request is live");
      setCreating(false);
      setStep(1);
      setForm(blank());
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    try {
      await apiFetch(`/delivery-requests/${cancelId}`, { method: "DELETE" });
      notify("Request cancelled");
      setCancelId(null);
      setSelected(null);
      await load();
    } catch (requestError) {
      notify(requestError.message);
    }
  }

  async function decide(id, status) {
    setOfferBusy(true);
    try {
      await apiFetch(`/offers/${id}`, {
        method: "PATCH",
        body: {
          status,
          ...(status === "declined"
            ? { closedReason: "participant_declined" }
            : {}),
        },
      });
      notify(
        status === "accepted"
          ? "Offer accepted — your delivery is ready"
          : "Offer declined",
      );
      setSelected(null);
      await load();
    } catch (requestError) {
      notify(requestError.message);
    } finally {
      setOfferBusy(false);
    }
  }

  async function sendCounter(event) {
    event.preventDefault();
    setOfferBusy(true);
    try {
      await apiFetch(`/offers/${counter.id}/counteroffers`, {
        method: "POST",
        body: { amountDA: Number(counter.amountDA) },
      });
      notify("Counteroffer sent");
      const payload = await apiFetch(
        `/delivery-requests/${idOf(selected)}/offers`,
      );
      setOffers(items(payload));
      setCounter({ id: "", amountDA: "" });
    } catch (requestError) {
      notify(requestError.message);
    } finally {
      setOfferBusy(false);
    }
  }

  return (
    <div className="screen">
      <header className="screen-heading">
        <div>
          <span className="kicker">Merchandise transport</span>
          <h1>Send something</h1>
          <p>Tell drivers what’s moving and where it needs to go.</p>
        </div>
        <Button
          size="lg"
          onClick={() => {
            setError("");
            setStep(1);
            setCreating(true);
          }}
        >
          <Plus size={18} /> New request
        </Button>
      </header>

      <section className="request-overview">
        <div>
          <span>
            <PackageOpen size={20} />
          </span>
          <p>
            <small>Total requests</small>
            <strong>{requests.length}</strong>
          </p>
        </div>
        <div>
          <span>
            <Scale size={20} />
          </span>
          <p>
            <small>Awaiting offers</small>
            <strong>
              {
                requests.filter((request) => request.status === "pending")
                  .length
              }
            </strong>
          </p>
        </div>
        <div>
          <span>
            <Check size={20} />
          </span>
          <p>
            <small>Accepted</small>
            <strong>
              {
                requests.filter((request) => request.status === "accepted")
                  .length
              }
            </strong>
          </p>
        </div>
      </section>
      {error && !creating ? (
        <div className="alert alert--error">{error}</div>
      ) : null}

      <section className="section-block section-block--flush">
        <header className="section-title">
          <div>
            <span className="kicker">Your shipments</span>
            <h2>Transport requests</h2>
          </div>
          <div className="filter-chips" aria-label="Filter requests">
            {["all", "open", "closed"].map((value) => (
              <button
                type="button"
                aria-pressed={filter === value}
                className={filter === value ? "active" : ""}
                onClick={() => setFilter(value)}
                key={value}
              >
                {value[0].toUpperCase() + value.slice(1)}
              </button>
            ))}
          </div>
        </header>
        {loading ? (
          <Loading />
        ) : requests.length === 0 ? (
          <Empty
            title="Ready when you are"
            text="Create your first request and matching drivers will be notified."
            action={
              <Button onClick={() => setCreating(true)}>
                <Plus size={17} /> Create request
              </Button>
            }
          />
        ) : filteredRequests.length === 0 ? (
          <Empty
            title={`No ${filter} requests`}
            text="Choose another filter to see your other transport requests."
          />
        ) : (
          <div className="request-list">
            {filteredRequests.map((request, index) => (
              <button
                className="request-card"
                style={{ "--delay": `${index * 60}ms` }}
                onClick={() => openRequest(request)}
                key={idOf(request)}
              >
                <div className="request-card__top">
                  <span className="parcel-art">
                    {request.requiresRefrigeration ? (
                      <Snowflake size={25} />
                    ) : (
                      <Box size={25} />
                    )}
                    <i />
                  </span>
                  <div>
                    <p>
                      <strong>{request.productDescription}</strong>
                      <small>
                        {request.category} · {request.weightKg} kg
                        {request.requiresRefrigeration ? " · Refrigerated" : ""}
                      </small>
                    </p>
                  </div>
                  <Badge value={request.status} />
                </div>
                <RouteLine
                  from={request.pickup}
                  to={request.destination}
                  compact
                />
                <footer>
                  <span>
                    <CalendarDays size={15} />{" "}
                    {date(request.preferredDate, true)}
                  </span>
                  <span>
                    View details <ChevronRight size={16} />
                  </span>
                </footer>
              </button>
            ))}
          </div>
        )}
      </section>

      {creating ? (
        <Sheet
          wide
          title="Create a transport request"
          subtitle={`Step ${step} of 3 · ${step === 1 ? "Route" : step === 2 ? "Merchandise" : "Schedule & review"}`}
          onClose={() => setCreating(false)}
        >
          <div className="form-progress">
            <i className="active" />
            <i className={step >= 2 ? "active" : ""} />
            <i className={step >= 3 ? "active" : ""} />
          </div>
          <form onSubmit={createRequest}>
            {error ? <div className="alert alert--error">{error}</div> : null}
            {step === 1 ? (
              <div className="sheet-step slide-in">
                <div className="step-heading">
                  <span>
                    <MapPin size={22} />
                  </span>
                  <div>
                    <h3>Where is it going?</h3>
                    <p>Choose pickup and destination points.</p>
                  </div>
                </div>
                <CurrentLocationButton
                  coordinates={form.pickupCoordinates}
                  onLocation={({ coordinates }) => {
                    const closestWilaya = nearestWilaya(wilayas, coordinates);
                    setForm((current) => ({
                      ...current,
                      pickupCoordinates: coordinates,
                      ...(closestWilaya
                        ? { pickupWilayaCode: closestWilaya.code }
                        : {}),
                    }));
                  }}
                />
                <Field label="Pickup wilaya">
                  <select
                    required
                    value={form.pickupWilayaCode}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        pickupWilayaCode: e.target.value,
                        pickupCoordinates: null,
                      })
                    }
                  >
                    <option value="">Choose a wilaya</option>
                    {wilayas.map((w) => (
                      <option value={w.code} key={w.code}>
                        {w.code} — {w.nameFr || w.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Exact pickup address">
                  <input
                    required
                    placeholder="Street, building or landmark"
                    value={form.pickupAddress}
                    onChange={(e) =>
                      setForm({ ...form, pickupAddress: e.target.value })
                    }
                  />
                </Field>
                <div className="route-divider">
                  <span />
                  <ArrowRight size={17} />
                  <span />
                </div>
                <Field label="Destination wilaya">
                  <select
                    required
                    value={form.destinationWilayaCode}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        destinationWilayaCode: e.target.value,
                      })
                    }
                  >
                    <option value="">Choose a wilaya</option>
                    {wilayas.map((w) => (
                      <option value={w.code} key={w.code}>
                        {w.code} — {w.nameFr || w.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Exact destination address">
                  <input
                    required
                    placeholder="Street, building or landmark"
                    value={form.destinationAddress}
                    onChange={(e) =>
                      setForm({ ...form, destinationAddress: e.target.value })
                    }
                  />
                </Field>
                <Button
                  type="button"
                  size="lg"
                  disabled={
                    !form.pickupWilayaCode ||
                    !form.pickupAddress ||
                    !form.destinationWilayaCode ||
                    !form.destinationAddress
                  }
                  onClick={() => setStep(2)}
                >
                  Continue <ArrowRight size={18} />
                </Button>
              </div>
            ) : null}
            {step === 2 ? (
              <div className="sheet-step slide-in">
                <div className="step-heading">
                  <span>
                    <Box size={22} />
                  </span>
                  <div>
                    <h3>What are we moving?</h3>
                    <p>Accurate details help drivers offer a fair price.</p>
                  </div>
                </div>
                <Field label="Description">
                  <input
                    required
                    placeholder="e.g. Two sealed electronics boxes"
                    value={form.productDescription}
                    onChange={(e) =>
                      setForm({ ...form, productDescription: e.target.value })
                    }
                  />
                </Field>
                <div className="form-two">
                  <Field label="Category">
                    <select
                      value={form.category}
                      onChange={(e) =>
                        setForm({ ...form, category: e.target.value })
                      }
                    >
                      {[
                        "General merchandise",
                        "Electronics",
                        "Furniture",
                        "Documents",
                        "Clothing",
                        "Fragile goods",
                        "Automotive parts",
                      ].map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Weight (kg)">
                    <input
                      required
                      type="number"
                      min="0.1"
                      step="0.1"
                      placeholder="12"
                      value={form.weightKg}
                      onChange={(e) =>
                        setForm({ ...form, weightKg: e.target.value })
                      }
                    />
                  </Field>
                </div>
                <fieldset className="dimensions">
                  <legend>Dimensions in centimetres</legend>
                  <div>
                    {["lengthCm", "widthCm", "heightCm"].map((key) => (
                      <Field label={key.replace("Cm", "")} key={key}>
                        <input
                          required
                          type="number"
                          min="0.1"
                          placeholder="0"
                          value={form[key]}
                          onChange={(e) =>
                            setForm({ ...form, [key]: e.target.value })
                          }
                        />
                      </Field>
                    ))}
                  </div>
                </fieldset>
                <label
                  className={`feature-toggle${form.requiresRefrigeration ? " feature-toggle--active" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={form.requiresRefrigeration}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        requiresRefrigeration: e.target.checked,
                      })
                    }
                  />
                  <span>
                    <Snowflake size={21} />
                  </span>
                  <p>
                    <strong>Refrigerated vehicle required</strong>
                    <small>
                      Only drivers with refrigerated vehicles will receive this
                      request.
                    </small>
                  </p>
                  <i aria-hidden="true" />
                </label>
                <FileDrop
                  imageOnly
                  label="Add a merchandise photo (optional)"
                  file={form.image}
                  onChange={(image) => setForm({ ...form, image })}
                />
                <div className="sheet-actions">
                  <Button
                    type="button"
                    variant="soft"
                    onClick={() => setStep(1)}
                  >
                    <ArrowLeft size={17} /> Back
                  </Button>
                  <Button
                    type="button"
                    disabled={
                      !form.productDescription ||
                      !form.weightKg ||
                      !form.lengthCm ||
                      !form.widthCm ||
                      !form.heightCm
                    }
                    onClick={() => setStep(3)}
                  >
                    Review <ArrowRight size={17} />
                  </Button>
                </div>
              </div>
            ) : null}
            {step === 3 ? (
              <div className="sheet-step slide-in">
                <div className="step-heading">
                  <span>
                    <Check size={22} />
                  </span>
                  <div>
                    <h3>Review your request</h3>
                    <p>Everything look right? Let’s find a driver.</p>
                  </div>
                </div>
                <div className="request-review">
                  <RouteLine
                    from={{ address: form.pickupAddress }}
                    to={{ address: form.destinationAddress }}
                  />
                  <div className="review-parcel">
                    <span>
                      {form.requiresRefrigeration ? (
                        <Snowflake size={25} />
                      ) : (
                        <Box size={25} />
                      )}
                    </span>
                    <p>
                      <strong>{form.productDescription}</strong>
                      <small>
                        {form.category} · {form.weightKg} kg · {form.lengthCm} ×{" "}
                        {form.widthCm} × {form.heightCm} cm
                        {form.requiresRefrigeration
                          ? " · Refrigerated vehicle required"
                          : ""}
                      </small>
                    </p>
                  </div>
                </div>
                <Field label="Preferred pickup">
                  <input
                    required
                    type="datetime-local"
                    value={form.preferredDate}
                    onChange={(e) =>
                      setForm({ ...form, preferredDate: e.target.value })
                    }
                  />
                </Field>
                <div className="sheet-actions">
                  <Button
                    type="button"
                    variant="soft"
                    onClick={() => setStep(2)}
                  >
                    <ArrowLeft size={17} /> Back
                  </Button>
                  <Button type="submit" loading={busy}>
                    Publish request <ArrowRight size={17} />
                  </Button>
                </div>
              </div>
            ) : null}
          </form>
        </Sheet>
      ) : null}

      {selected ? (
        <Sheet
          wide
          title={selected.productDescription}
          subtitle={`${selected.category} · ${selected.weightKg} kg`}
          onClose={() => setSelected(null)}
        >
          <div className="detail-hero">
            <span className="parcel-art parcel-art--large">
              <Box size={30} />
              <i />
            </span>
            <div>
              <Badge value={selected.status} />
              <p>Requested for {date(selected.preferredDate, true)}</p>
            </div>
          </div>
          <RouteLine from={selected.pickup} to={selected.destination} />
          <div className="spec-grid">
            <div>
              <small>Weight</small>
              <strong>{selected.weightKg} kg</strong>
            </div>
            <div>
              <small>Size</small>
              <strong>
                {selected.dimensions?.lengthCm} × {selected.dimensions?.widthCm}{" "}
                × {selected.dimensions?.heightCm} cm
              </strong>
            </div>
            <div>
              <small>Temperature</small>
              <strong>
                {selected.requiresRefrigeration
                  ? "Refrigerated vehicle required"
                  : "No refrigeration required"}
              </strong>
            </div>
          </div>
          <section className="offers-section">
            <header>
              <div>
                <span className="kicker">Driver responses</span>
                <h3>
                  {offers.length} offer{offers.length === 1 ? "" : "s"}
                </h3>
              </div>
            </header>
            {offers.length === 0 ? (
              <div className="soft-empty soft-empty--small">
                <span>
                  <TruckIcon />
                </span>
                <div>
                  <strong>Waiting for drivers</strong>
                  <p>Matching drivers will see this request.</p>
                </div>
              </div>
            ) : (
              <div className="offer-list">
                {offers.map((offer) => (
                  <article className="offer-card" key={idOf(offer)}>
                    <div>
                      <span className="avatar-mini">
                        {offer.driver?.fullName?.[0] || "D"}
                      </span>
                      <p>
                        <strong>
                          {offer.driver?.fullName || "YasGo driver"}
                        </strong>
                        <small>
                          {offer.driver?.averageRating
                            ? `★ ${offer.driver.averageRating}`
                            : "Verified driver"}
                        </small>
                      </p>
                      <strong className="offer-price">
                        {money(offer.amountDA)}
                      </strong>
                    </div>
                    <footer>
                      <Badge value={offer.status} />
                      {offer.status === "pending" &&
                      offer.createdById !== account.id ? (
                        <div>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setCounter({
                                id: idOf(offer),
                                amountDA: offer.amountDA,
                              })
                            }
                          >
                            Counter
                          </Button>
                          <Button
                            size="sm"
                            variant="soft"
                            onClick={() => decide(idOf(offer), "declined")}
                          >
                            Decline
                          </Button>
                          <Button
                            size="sm"
                            loading={offerBusy}
                            onClick={() => decide(idOf(offer), "accepted")}
                          >
                            Accept
                          </Button>
                        </div>
                      ) : offer.status === "pending" ? (
                        <span className="waiting-note">
                          <ClockIcon /> Waiting for driver
                        </span>
                      ) : null}
                    </footer>
                  </article>
                ))}
              </div>
            )}
          </section>
          {["pending", "negotiating"].includes(selected.status) ? (
            <Button
              variant="danger-soft"
              className="full-width"
              onClick={() => setCancelId(idOf(selected))}
            >
              <Trash2 size={17} /> Cancel request
            </Button>
          ) : null}
        </Sheet>
      ) : null}

      {counter.id ? (
        <Sheet
          title="Make a counteroffer"
          subtitle="Suggest a price that works for you."
          onClose={() => setCounter({ id: "", amountDA: "" })}
        >
          <form onSubmit={sendCounter}>
            <Field label="Your price (DZD)">
              <input
                autoFocus
                required
                type="number"
                min="1"
                value={counter.amountDA}
                onChange={(e) =>
                  setCounter({ ...counter, amountDA: e.target.value })
                }
              />
            </Field>
            <Button className="full-width" size="lg" loading={offerBusy}>
              Send counteroffer <ArrowRight size={18} />
            </Button>
          </form>
        </Sheet>
      ) : null}
      <Confirm
        open={Boolean(cancelId)}
        title="Cancel this request?"
        message="Drivers will no longer be able to send offers. This cannot be undone."
        danger
        confirmLabel="Cancel request"
        onCancel={() => setCancelId(null)}
        onConfirm={cancel}
      />
    </div>
  );
}

function TruckIcon() {
  return <PackageOpen size={23} />;
}
function ClockIcon() {
  return <CalendarDays size={14} />;
}
