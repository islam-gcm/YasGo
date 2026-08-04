import {
  ArrowRight,
  Box,
  Camera,
  Clock3,
  MapPin,
  MessageCircleMore,
  PackagePlus,
  Snowflake,
  Trash2,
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
import { idOf, listFrom, shortDate, stopLabel } from "../lib/format";
import { nearestWilayaTo } from "../lib/location";
import type { DeliveryRequest, Wilaya } from "../types";
import CurrentLocationButton from "../components/CurrentLocationButton";
import { useNegotiation } from "../components/NegotiationWorkspace";

type StopDraft = {
  wilayaCode: string;
  address: string;
  longitude: string;
  latitude: string;
  source: "manual" | "gps";
};
type PackageDraft = {
  category: string;
  weightKg: string;
  productDescription: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  requiresRefrigeration: boolean;
};

const emptyStop: StopDraft = {
  wilayaCode: "",
  address: "",
  longitude: "",
  latitude: "",
  source: "manual",
};
const emptyPackage: PackageDraft = {
  category: "",
  weightKg: "",
  productDescription: "",
  lengthCm: "",
  widthCm: "",
  heightCm: "",
  requiresRefrigeration: false,
};
const localDateTimeValue = (date = new Date()) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  local.setSeconds(0, 0);
  return local.toISOString().slice(0, 16);
};

export default function RequestsPage() {
  const { openNegotiation } = useNegotiation();
  const [params, setParams] = useSearchParams();
  const open = params.get("new") === "true";
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const clearRequestError = (field: string) =>
    setFieldErrors((current) => clearFieldError(current, field));
  const [pickup, setPickup] = useState({ ...emptyStop });
  const [destination, setDestination] = useState({ ...emptyStop });
  const [packageDraft, setPackageDraft] = useState({ ...emptyPackage });
  const [minimumPickupTime, setMinimumPickupTime] = useState(
    localDateTimeValue,
  );
  const [preferredDate, setPreferredDate] = useState(localDateTimeValue);
  const [publicationMode, setPublicationMode] = useState<"now" | "scheduled">(
    "now",
  );
  const [imageFileId, setImageFileId] = useState<string>();
  const { toast } = useToast();
  const requests = useApiData<unknown>("/delivery-requests/me?limit=50", {
    items: [],
  });
  const reloadRequests = requests.reload;
  const wilayas = useApiData<Wilaya[]>("/wilayas", []);
  const items = listFrom<DeliveryRequest>(requests.data);
  const selected = useMemo(
    () => items.find((item) => idOf(item) === params.get("id")),
    [items, params],
  );
  const close = () => {
    setParams({});
    setStep(1);
    setError("");
    setFieldErrors({});
    setPickup({ ...emptyStop });
    setDestination({ ...emptyStop });
    setPackageDraft({ ...emptyPackage });
    setImageFileId(undefined);
    const now = localDateTimeValue();
    setMinimumPickupTime(now);
    setPreferredDate(now);
    setPublicationMode("now");
  };
  useEffect(() => {
    if (!open || step !== 3) return;
    const keepTimingCurrent = () => {
      const now = localDateTimeValue();
      setMinimumPickupTime(now);
      setPreferredDate((current) => (!current || current < now ? now : current));
    };
    keepTimingCurrent();
    const timer = window.setInterval(keepTimingCurrent, 30_000);
    return () => window.clearInterval(timer);
  }, [open, step]);
  useEffect(() => {
    const timer = window.setInterval(() => reloadRequests(), 30_000);
    return () => window.clearInterval(timer);
  }, [reloadRequests]);
  const chooseWilaya = (target: "pickup" | "destination", code: string) => {
    const item = wilayas.data.find((w) => w.code === code);
    const update = {
      wilayaCode: code,
      longitude: String(item?.center.coordinates[0] ?? ""),
      latitude: String(item?.center.coordinates[1] ?? ""),
      source: "manual" as const,
    };
    if (target === "pickup") setPickup((s) => ({ ...s, ...update }));
    else setDestination((s) => ({ ...s, ...update }));
  };
  const selectCurrentPickup = (coordinates: [number, number]) => {
    const wilaya = nearestWilayaTo(coordinates, wilayas.data);
    if (!wilaya) {
      toast("Wilayas are still loading. Try your location again.", "error");
      return;
    }
    setPickup((current) => ({
      ...current,
      wilayaCode: wilaya.code,
      longitude: String(coordinates[0]),
      latitude: String(coordinates[1]),
      source: "gps",
    }));
    toast(`${wilaya.nameFr} selected from your pickup location.`);
  };
  const packageReady = Boolean(
    packageDraft.category &&
      packageDraft.productDescription.trim().length >= 3 &&
      Number(packageDraft.weightKg) > 0 &&
      Number(packageDraft.lengthCm) > 0 &&
      Number(packageDraft.widthCm) > 0 &&
      Number(packageDraft.heightCm) > 0,
  );
  const routeReady = Boolean(
    pickup.wilayaCode &&
      destination.wilayaCode &&
      pickup.address.trim().length >= 2 &&
      destination.address.trim().length >= 2 &&
      pickup.longitude &&
      pickup.latitude &&
      destination.longitude &&
      destination.latitude,
  );
  const draftStopLabel = (stop: StopDraft, fallback: string) => {
    const wilaya = wilayas.data.find((item) => item.code === stop.wilayaCode);
    return (
      [wilaya?.nameFr, stop.address.trim()].filter(Boolean).join(", ") ||
      fallback
    );
  };
  async function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const res = await api.upload(file, "product_image");
      setImageFileId(res.data.file.id);
      toast("Product photo added.");
    } catch (cause) {
      toast(cause instanceof ApiError ? cause.message : "Upload failed.", "error");
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const selectedDate = new Date(
      publicationMode === "now" ? localDateTimeValue() : preferredDate,
    );
    const currentMinute = new Date();
    currentMinute.setSeconds(0, 0);
    if (
      Number.isNaN(selectedDate.getTime()) ||
      selectedDate.getTime() < currentMinute.getTime()
    ) {
      setFieldErrors({
        preferredDate: "Choose the current time or a future pickup time.",
      });
      return;
    }
    setBusy(true);
    setError("");
    setFieldErrors({});
    try {
      await api.post("/delivery-requests", {
        pickup: {
          wilayaCode: pickup.wilayaCode,
          address: pickup.address,
          location: {
            type: "Point",
            coordinates: [Number(pickup.longitude), Number(pickup.latitude)],
          },
        },
        destination: {
          wilayaCode: destination.wilayaCode,
          address: destination.address,
          location: {
            type: "Point",
            coordinates: [
              Number(destination.longitude),
              Number(destination.latitude),
            ],
          },
        },
        productDescription: packageDraft.productDescription.trim(),
        category: packageDraft.category,
        weightKg: Number(packageDraft.weightKg),
        dimensions: {
          lengthCm: Number(packageDraft.lengthCm),
          widthCm: Number(packageDraft.widthCm),
          heightCm: Number(packageDraft.heightCm),
        },
        requiresRefrigeration: packageDraft.requiresRefrigeration,
        ...(imageFileId ? { imageFileId } : {}),
        publicationMode,
        preferredDate: selectedDate.toISOString(),
      });
      toast("Delivery request published.");
      close();
      requests.reload();
    } catch (cause) {
      const nextFieldErrors = apiFieldErrors(cause, {
        "dimensions.lengthCm": "lengthCm",
        "dimensions.widthCm": "widthCm",
        "dimensions.heightCm": "heightCm",
        "pickup.location": "pickup.address",
        "pickup.location.coordinates": "pickup.address",
        "destination.location": "destination.address",
        "destination.location.coordinates": "destination.address",
      });
      setFieldErrors(nextFieldErrors);
      const firstField = Object.keys(nextFieldErrors)[0];
      if (firstField?.startsWith("pickup.") || firstField?.startsWith("destination."))
        setStep(1);
      else if (
        firstField &&
        ["category", "weightKg", "productDescription", "lengthCm", "widthCm", "heightCm"].includes(
          firstField,
        )
      )
        setStep(2);
      else if (!firstField)
        setError(cause instanceof ApiError ? cause.message : "Unable to publish request.");
    } finally {
      setBusy(false);
    }
  }
  async function cancel(id: string) {
    if (!window.confirm("Cancel this delivery request?")) return;
    try {
      await api.delete(`/delivery-requests/${id}`);
      toast("Request cancelled.");
      requests.reload();
    } catch (cause) {
      toast(
        cause instanceof ApiError ? cause.message : "Unable to cancel.",
        "error",
      );
    }
  }
  return (
    <Page>
      <div className="page-head">
        <div>
          <span className="eyebrow">Shipments</span>
          <h1>Delivery requests</h1>
          <p>Create requests, review status and open negotiations.</p>
        </div>
        <Button
          icon={<PackagePlus />}
          onClick={() => setParams({ new: "true" })}
        >
          New request
        </Button>
      </div>
      {requests.loading ? (
        <Skeleton rows={4} />
      ) : items.length ? (
        <div className="resource-grid">
          {items.map((request) => (
            <Card key={idOf(request)} className="resource-card" interactive>
              <div className="resource-card__top">
                <span className="resource-icon">
                  <Box />
                </span>
                <Status
                  value={
                    request.matchingStatus === "no_drivers" &&
                    request.status === "pending"
                      ? "no_drivers"
                      : request.status
                  }
                />
              </div>
              <small>
                {request.category} · {request.weightKg} kg
              </small>
              <h3>{request.productDescription}</h3>
              <div className="mini-route">
                <span>
                  <i />
                  <b>{stopLabel(request.pickup, "Pickup")}</b>
                </span>
                <em />
                <span>
                  <i />
                  <b>{stopLabel(request.destination, "Destination")}</b>
                </span>
              </div>
              {request.matchingStatus === "no_drivers" &&
                request.status === "pending" && (
                  <div className="request-alert" role="status">
                    <strong>No drivers nearby</strong>
                    <span>Try publishing this route again for a later pickup time.</span>
                  </div>
                )}
              <div className="resource-card__foot">
                <span>{shortDate(request.preferredDate)}</span>
                <div className="resource-card__actions">
                  {["pending", "negotiating"].includes(request.status) && (
                    <button
                      onClick={() =>
                        openNegotiation({
                          requestId: idOf(request),
                          request,
                          title: `Offers: ${stopLabel(request.pickup, "pickup")} → ${stopLabel(request.destination, "destination")}`,
                        })
                      }
                    >
                      <MessageCircleMore /> Negotiate
                    </button>
                  )}
                  {["pending", "negotiating"].includes(request.status) && (
                    <button onClick={() => cancel(idOf(request))}>
                      <Trash2 /> Cancel
                    </button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Box />}
          title="No requests yet"
          text="Add shipment details to start receiving driver offers."
          action={
            <Button onClick={() => setParams({ new: "true" })}>
              Create first request
            </Button>
          }
        />
      )}
      <Modal open={open} onClose={close} title="Create a delivery request">
        <form onSubmit={submit} className="wizard">
          <div className="stepper">
            <span className={step >= 1 ? "active" : ""}>
              1 <small>Route</small>
            </span>
            <i />
            <span className={step >= 2 ? "active" : ""}>
              2 <small>Package</small>
            </span>
            <i />
            <span className={step >= 3 ? "active" : ""}>
              3 <small>Timing</small>
            </span>
          </div>
          {step === 1 && (
            <div className="wizard-panel">
              <h3>Where is it going?</h3>
              <p>Set the pickup and destination.</p>
              {(["pickup", "destination"] as const).map((kind) => {
                const state = kind === "pickup" ? pickup : destination;
                const setter = kind === "pickup" ? setPickup : setDestination;
                return (
                  <Card className="stop-editor" key={kind}>
                    <strong>
                      <MapPin /> {kind === "pickup" ? "Pickup" : "Destination"}
                    </strong>
                    <Field
                      label="Wilaya"
                      error={fieldErrors[`${kind}.wilayaCode`]}
                    >
                      <select
                        name={`${kind}.wilayaCode`}
                        value={state.wilayaCode}
                        onChange={(e) => {
                          chooseWilaya(kind, e.target.value);
                          setFieldErrors((current) =>
                            clearFieldError(current, `${kind}.wilayaCode`),
                          );
                        }}
                        aria-invalid={Boolean(fieldErrors[`${kind}.wilayaCode`])}
                        required
                      >
                        <option value="">Choose wilaya</option>
                        {wilayas.data.map((w) => (
                          <option value={w.code} key={w.code}>
                            {w.code} · {w.nameFr} — {w.nameAr}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field
                      label="Street / landmark"
                      error={fieldErrors[`${kind}.address`]}
                    >
                      <input
                        name={`${kind}.address`}
                        value={state.address}
                        onChange={(e) => {
                          setter((s) => ({ ...s, address: e.target.value }));
                          setFieldErrors((current) =>
                            clearFieldError(current, `${kind}.address`),
                          );
                        }}
                        aria-invalid={Boolean(fieldErrors[`${kind}.address`])}
                        placeholder="Exact address or useful landmark"
                        required
                      />
                    </Field>
                    {kind === "pickup" && (
                      <CurrentLocationButton
                        coordinates={
                          pickup.source === "gps" &&
                          pickup.longitude &&
                          pickup.latitude
                            ? [
                                Number(pickup.longitude),
                                Number(pickup.latitude),
                              ]
                            : null
                        }
                        onLocation={({ coordinates }) =>
                          selectCurrentPickup(coordinates)
                        }
                      />
                    )}
                    <p className="stop-location-note">
                      {kind === "pickup" && pickup.source === "gps"
                        ? "Exact GPS pickup pin saved. Add a landmark so the driver can find you quickly."
                        : "Your landmark will be shown with the wilaya throughout the delivery."}
                    </p>
                  </Card>
                );
              })}
              <Button
                type="button"
                onClick={() => setStep(2)}
                disabled={!routeReady}
              >
                Package details <ArrowRight />
              </Button>
            </div>
          )}
          {step === 2 && (
            <div className="wizard-panel">
              <h3>What are we moving?</h3>
              <div className="inline-fields">
                <Field label="Category" error={fieldErrors.category}>
                  <select
                    name="category"
                    value={packageDraft.category}
                    onChange={(event) =>
                      {
                        setPackageDraft((current) => ({
                          ...current,
                          category: event.target.value,
                        }));
                        clearRequestError("category");
                      }
                    }
                    required
                  >
                    <option value="">Choose category</option>
                    <option>Furniture</option>
                    <option>Electronics</option>
                    <option>Food</option>
                    <option>Construction</option>
                    <option>Textiles</option>
                    <option>Other</option>
                  </select>
                </Field>
                <Field label="Weight (kg)" error={fieldErrors.weightKg}>
                  <input
                    name="weightKg"
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={packageDraft.weightKg}
                    onChange={(event) =>
                      {
                        setPackageDraft((current) => ({
                          ...current,
                          weightKg: event.target.value,
                        }));
                        clearRequestError("weightKg");
                      }
                    }
                    required
                  />
                </Field>
              </div>
              <Field label="Description" error={fieldErrors.productDescription}>
                <textarea
                  name="productDescription"
                  rows={3}
                  placeholder="e.g. Six sealed cartons of ceramic tiles"
                  minLength={3}
                  value={packageDraft.productDescription}
                  onChange={(event) =>
                    {
                      setPackageDraft((current) => ({
                        ...current,
                        productDescription: event.target.value,
                      }));
                      clearRequestError("productDescription");
                    }
                  }
                  required
                />
              </Field>
              <div className="inline-fields inline-fields--three">
                <Field label="Length (cm)" error={fieldErrors.lengthCm}>
                  <input
                    name="lengthCm"
                    type="number"
                    min="1"
                    value={packageDraft.lengthCm}
                    onChange={(event) =>
                      {
                        setPackageDraft((current) => ({
                          ...current,
                          lengthCm: event.target.value,
                        }));
                        clearRequestError("lengthCm");
                      }
                    }
                    required
                  />
                </Field>
                <Field label="Width (cm)" error={fieldErrors.widthCm}>
                  <input
                    name="widthCm"
                    type="number"
                    min="1"
                    value={packageDraft.widthCm}
                    onChange={(event) =>
                      {
                        setPackageDraft((current) => ({
                          ...current,
                          widthCm: event.target.value,
                        }));
                        clearRequestError("widthCm");
                      }
                    }
                    required
                  />
                </Field>
                <Field label="Height (cm)" error={fieldErrors.heightCm}>
                  <input
                    name="heightCm"
                    type="number"
                    min="1"
                    value={packageDraft.heightCm}
                    onChange={(event) =>
                      {
                        setPackageDraft((current) => ({
                          ...current,
                          heightCm: event.target.value,
                        }));
                        clearRequestError("heightCm");
                      }
                    }
                    required
                  />
                </Field>
              </div>
              <label className="check-row">
                <input
                  type="checkbox"
                  name="requiresRefrigeration"
                  checked={packageDraft.requiresRefrigeration}
                  onChange={(event) =>
                    setPackageDraft((current) => ({
                      ...current,
                      requiresRefrigeration: event.target.checked,
                    }))
                  }
                />
                <span>
                  <Snowflake />
                  <b>Needs refrigeration</b>
                  <small>Only show equipped vehicles</small>
                </span>
              </label>
              <label className="upload-tile">
                <Camera />
                <span>
                  {imageFileId ? "Photo ready" : "Add a product photo"}
                  <small>JPG, PNG or WebP · up to 5 MB</small>
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={upload}
                />
              </label>
              <div className="wizard-actions">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setStep(1)}
                >
                  Back
                </Button>
                <Button
                  type="button"
                  onClick={() => setStep(3)}
                  disabled={!packageReady}
                >
                  Choose timing <ArrowRight />
                </Button>
              </div>
            </div>
          )}
          {step === 3 && (
            <div className="wizard-panel">
              <h3>When should it move?</h3>
              <div className="timing-now">
                <Clock3 />
                <div>
                  <strong>Publish for nearby drivers</strong>
                  <small>Go live immediately and wait up to 30 minutes.</small>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setPublicationMode("now");
                    setPreferredDate(localDateTimeValue());
                  }}
                >
                  Publish now
                </Button>
              </div>
              <Field
                label="Preferred pickup date & time"
                hint="Future requests are visible to drivers from the moment you publish them."
                error={fieldErrors.preferredDate}
              >
                <input
                  type="datetime-local"
                  name="preferredDate"
                  min={minimumPickupTime}
                  value={preferredDate}
                  onChange={(event) => {
                    setPublicationMode("scheduled");
                    setPreferredDate(event.target.value);
                    clearRequestError("preferredDate");
                  }}
                  required
                />
              </Field>
              <Card className="summary-card">
                <span>
                  <MapPin />
                </span>
                <div>
                  <small>Route</small>
                  <strong>
                    {draftStopLabel(pickup, "Pickup")} →{" "}
                    {draftStopLabel(destination, "Destination")}
                  </strong>
                  <p>
                    {publicationMode === "now"
                      ? "Published now. If no driver responds within 30 minutes, we’ll tell you no drivers are nearby."
                      : "Published now for advance matching. Drivers can see it before the pickup time."}
                  </p>
                </div>
              </Card>
              {error && <div className="form-error">{error}</div>}
              <div className="wizard-actions">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setStep(2)}
                >
                  Back
                </Button>
                <Button type="submit" busy={busy}>
                  Publish request <ArrowRight />
                </Button>
              </div>
            </div>
          )}
        </form>
      </Modal>
      {selected && null}
    </Page>
  );
}
