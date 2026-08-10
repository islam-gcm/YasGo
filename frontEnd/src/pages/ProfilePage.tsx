import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Camera,
  CarFront,
  Check,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  FileText,
  KeyRound,
  LogOut,
  ShieldCheck,
  Star,
  UserRound,
} from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Button,
  Card,
  Field,
  FileUpload,
  Modal,
  Page,
  Status,
  useToast,
} from "../components/ui";
import { AvatarContent, AvatarEditor } from "../components/Avatar";
import { useApiData } from "../hooks/useApiData";
import {
  api,
  ApiError,
  apiErrorMessage,
  apiFieldErrors,
  clearFieldError,
  type FieldErrors,
} from "../lib/api";
import { idOf } from "../lib/format";
import { useAuth } from "../state/AuthContext";
import type {
  Account,
  DriverApplication,
  DriverDocument,
  Vehicle,
} from "../types";
import DriverAvailabilityCard from "../components/DriverAvailabilityCard";

type ApplicationDraft = {
  vehicleId: string;
  licenceNumber: string;
  licenceIssuedAt: string;
  licenseFile?: File;
  casierJudiciaireNumber: string;
  recordFile?: File;
  registrationFile?: File;
};

const documentLabels: Record<DriverDocument, string> = {
  driver_license: "Driver licence",
  criminal_record: "Criminal record",
  vehicle_registration: "Vehicle registration",
};

export default function ProfilePage() {
  const { account, updateAccount, refreshAccount, logout } = useAuth();
  const [params, setParams] = useSearchParams();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [vehicleModal, setVehicleModal] = useState(false);
  const [appModal, setAppModal] = useState(false);
  const [guidedSetup, setGuidedSetup] = useState(false);
  const [vehicleErrors, setVehicleErrors] = useState<Record<string, string>>({});
  const [profileErrors, setProfileErrors] = useState<FieldErrors>({});
  const [passwordErrors, setPasswordErrors] = useState<FieldErrors>({});
  const [applicationStep, setApplicationStep] = useState<"details" | "review">(
    "details",
  );
  const [applicationDraft, setApplicationDraft] =
    useState<ApplicationDraft | null>(null);
  const [passwordModal, setPasswordModal] = useState(false);
  const vehicles = useApiData<{ vehicles: Vehicle[] }>(
    account?.role === "driver" ? "/vehicles/me" : null,
    { vehicles: [] },
  );
  const application = useApiData<{ application: DriverApplication }>(
    account?.role === "driver" &&
      account.driverApprovalStatus &&
      account.driverApprovalStatus !== "not_submitted"
      ? "/driver-applications/me"
      : null,
    { application: null as unknown as DriverApplication },
  );
  const requestedDocuments =
    application.data.application?.requestedDocuments || [];
  const needsReplacement = (document: DriverDocument) =>
    requestedDocuments.includes(document);
  const openApplication = () => {
    setApplicationDraft(null);
    setApplicationStep("details");
    setAppModal(true);
  };
  const closeApplication = () => {
    setAppModal(false);
    setApplicationDraft(null);
    setApplicationStep("details");
  };
  useEffect(() => {
    if (
      params.get("driverSetup") !== "true" ||
      account?.role !== "driver" ||
      vehicles.loading
    )
      return;
    setGuidedSetup(true);
    if (vehicles.data.vehicles.length) openApplication();
    else setVehicleModal(true);
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("driverSetup");
        return next;
      },
      { replace: true },
    );
  }, [
    account?.role,
    params,
    setParams,
    vehicles.data.vehicles.length,
    vehicles.loading,
  ]);
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setPasswordErrors({});
    const data = new FormData(event.currentTarget);
    try {
      await api.patch("/auth/me/password", {
        currentPassword: String(data.get("currentPassword")),
        newPassword: String(data.get("newPassword")),
      });
      toast("Password changed. Please sign in again.");
      await logout();
    } catch (cause) {
      const nextErrors = apiFieldErrors(cause);
      setPasswordErrors(nextErrors);
      if (!Object.keys(nextErrors).length)
        toast(apiErrorMessage(cause, "Unable to change password."), "error");
    } finally {
      setBusy(false);
    }
  }
  async function enableNotifications() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window))
      return toast("Push notifications are not supported here.", "error");
    setBusy(true);
    try {
      const key = await api.get<{ vapidPublicKey: string }>(
        "/push/vapid-public-key",
      );
      const permission = await Notification.requestPermission();
      if (permission !== "granted")
        return toast("Notification permission was not granted.", "error");
      const registration = await navigator.serviceWorker.register("/sw.js");
      const raw = key.data.vapidPublicKey.replace(/-/g, "+").replace(/_/g, "/");
      const padded = raw.padEnd(raw.length + ((4 - (raw.length % 4)) % 4), "=");
      const applicationServerKey = Uint8Array.from(atob(padded), (c) =>
        c.charCodeAt(0),
      );
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });
      const serialized = subscription.toJSON();
      await api.post("/push/subscribe", {
        endpoint: serialized.endpoint,
        keys: serialized.keys,
      });
      toast("Journey notifications are enabled.");
    } catch (cause) {
      toast(
        cause instanceof ApiError
          ? cause.message
          : "Unable to enable notifications.",
        "error",
      );
    } finally {
      setBusy(false);
    }
  }
  function chooseAvatar(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) setAvatarFile(file);
  }
  function chooseAnotherAvatar() {
    avatarInputRef.current?.click();
  }
  async function saveAvatar(file: File) {
    if (!account) return;
    setBusy(true);
    try {
      const uploaded = await api.upload(file, "avatar");
      const res = await api.patch<{ account: Account }>("/auth/me", {
        avatarFileId: uploaded.data.file.id,
      });
      updateAccount(res.data.account);
      setAvatarFile(null);
      toast("Profile photo updated.");
    } catch (cause) {
      toast(
        cause instanceof ApiError ? cause.message : "Upload failed.",
        "error",
      );
    } finally {
      setBusy(false);
    }
  }
  async function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setProfileErrors({});
    const data = new FormData(event.currentTarget);
    try {
      const res = await api.patch<{ account: Account }>("/auth/me", {
        fullName: String(data.get("fullName")),
        phone: String(data.get("phone")),
      });
      updateAccount(res.data.account);
      toast("Profile updated.");
    } catch (cause) {
      const nextErrors = apiFieldErrors(cause);
      setProfileErrors(nextErrors);
      if (!Object.keys(nextErrors).length)
        toast(apiErrorMessage(cause, "Unable to update profile."), "error");
    } finally {
      setBusy(false);
    }
  }
  function clearVehicleError(field: string) {
    setVehicleErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function addVehicle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setVehicleErrors({});
    const data = new FormData(event.currentTarget);
    try {
      const file = data.get("registrationFile");
      if (!(file instanceof File) || !file.size) {
        setVehicleErrors({ registrationFile: "Choose the vehicle registration file." });
        toast("Choose the vehicle registration file.", "error");
        return;
      }
      const createVehicle = (vehicleRegistrationFileId: string) =>
        api.post<{ vehicle: Vehicle }>("/vehicles", {
          make: String(data.get("make")).trim(),
          model: String(data.get("model")).trim(),
          year: Number(data.get("year")),
          registrationNumber: String(data.get("registrationNumber"))
            .trim()
            .toUpperCase(),
          capacityKg: Number(data.get("capacityKg")),
          ...(data.get("capacityVolumeM3")
            ? { capacityVolumeM3: Number(data.get("capacityVolumeM3")) }
            : {}),
          hasRefrigeration: data.get("hasRefrigeration") === "on",
          carteGriseNumber: String(data.get("carteGriseNumber"))
            .trim()
            .toUpperCase(),
          vehicleRegistrationFileId,
        });
      let uploaded = await api.upload(file, "vehicle_registration");
      let response;
      try {
        response = await createVehicle(uploaded.data.file.id);
      } catch (cause) {
        const fileReferenceFailed =
          cause instanceof ApiError &&
          (cause.code === "INVALID_FILE" ||
            cause.details?.some(
              (detail) => detail.field === "vehicleRegistrationFileId",
            ));
        if (!fileReferenceFailed) throw cause;
        uploaded = await api.upload(file, "vehicle_registration");
        response = await createVehicle(uploaded.data.file.id);
      }
      toast("Vehicle added.");
      setVehicleErrors({});
      setVehicleModal(false);
      vehicles.setData((current) => ({
        vehicles: [response.data.vehicle, ...current.vehicles],
      }));
      if (guidedSetup) openApplication();
    } catch (cause) {
      if (cause instanceof ApiError && Array.isArray(cause.details)) {
        const fieldMap: Record<string, string> = {
          vehicleRegistrationFileId: "registrationFile",
        };
        setVehicleErrors(
          Object.fromEntries(
            cause.details.map((detail) => [
              fieldMap[detail.field] || detail.field,
              detail.message,
            ]),
          ),
        );
      }
      toast(apiErrorMessage(cause, "Unable to add vehicle."), "error");
    } finally {
      setBusy(false);
    }
  }
  function reviewApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const selectedFile = (name: string) => {
      const value = data.get(name);
      return value instanceof File && value.size ? value : undefined;
    };
    setApplicationDraft({
      vehicleId: String(data.get("vehicleId")),
      licenceNumber: String(data.get("licenceNumber")),
      licenceIssuedAt: String(data.get("licenceIssuedAt")),
      licenseFile: selectedFile("licenseFile"),
      casierJudiciaireNumber: String(data.get("casierJudiciaireNumber")),
      recordFile: selectedFile("recordFile"),
      registrationFile: selectedFile("registrationFile"),
    });
    setApplicationStep("review");
  }
  async function submitApplication() {
    if (!applicationDraft) return;
    setBusy(true);
    try {
      const existing = application.data.application;
      const [license, record, registration] = await Promise.all([
        applicationDraft.licenseFile
          ? api.upload(applicationDraft.licenseFile, "driver_license")
          : null,
        applicationDraft.recordFile
          ? api.upload(applicationDraft.recordFile, "criminal_record")
          : null,
        applicationDraft.registrationFile
          ? api.upload(
              applicationDraft.registrationFile,
              "vehicle_registration",
            )
          : null,
      ]);
      if (registration) {
        await api.patch(`/vehicles/${applicationDraft.vehicleId}`, {
          vehicleRegistrationFileId: registration.data.file.id,
        });
      }
      const body = {
        vehicleId: applicationDraft.vehicleId,
        licenceNumber: applicationDraft.licenceNumber,
        licenceIssuedAt: new Date(
          applicationDraft.licenceIssuedAt,
        ).toISOString(),
        driverLicenseFileId:
          license?.data.file.id || existing?.driverLicenseFileId,
        casierJudiciaireNumber: applicationDraft.casierJudiciaireNumber,
        criminalRecordFileId:
          record?.data.file.id || existing?.criminalRecordFileId,
      };
      if (
        account?.driverApprovalStatus === "rejected" ||
        account?.driverApprovalStatus === "changes_requested"
      )
        await api.patch("/driver-applications/me", body);
      else await api.post("/driver-applications", body);
      toast("Application submitted for review.");
      closeApplication();
      await Promise.all([refreshAccount(), application.reload()]);
    } catch (cause) {
      toast(
        cause instanceof ApiError
          ? cause.message
          : "Unable to submit application.",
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
          <span className="eyebrow">Your YasGo identity</span>
          <h1>Profile & settings</h1>
          <p>Keep your account details and driver tools current.</p>
        </div>
      </div>
      <div className="profile-layout">
        <aside>
          <Card className="profile-card">
            <label className="profile-avatar">
              <span>
                <AvatarContent
                  name={account?.fullName}
                  avatarUrl={account?.avatarUrl}
                />
              </span>
              <i>
                <Camera />
              </i>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label="Change profile photo"
                ref={avatarInputRef}
                onChange={chooseAvatar}
              />
            </label>
            <h2>{account?.fullName}</h2>
            <p>{account?.email}</p>
            <Status value={account?.role || "user"} />
            <div className="profile-stats">
              <span>
                <b>{account?.averageRating?.toFixed(1) || "—"}</b>
                <small>
                  <Star /> Rating
                </small>
              </span>
              <span>
                <b>{account?.completedDeliveries || 0}</b>
                <small>Completed</small>
              </span>
            </div>
          </Card>
          {account?.role === "driver" && <DriverAvailabilityCard />}
        </aside>
        <section>
          <Card className="settings-card">
            <div className="settings-title">
              <span>
                <UserRound />
              </span>
              <div>
                <h2>Personal details</h2>
                <p>Used for account and delivery communication.</p>
              </div>
            </div>
            <form onSubmit={update}>
              <Field label="Full name" error={profileErrors.fullName}>
                <input
                  name="fullName"
                  defaultValue={account?.fullName}
                  required
                  aria-invalid={Boolean(profileErrors.fullName)}
                  onChange={() =>
                    setProfileErrors((current) =>
                      clearFieldError(current, "fullName"),
                    )
                  }
                />
              </Field>
              <Field label="Algerian mobile" error={profileErrors.phone}>
                <input
                  name="phone"
                  defaultValue={account?.phone}
                  pattern="\+213[5-7][0-9]{8}"
                  required
                  aria-invalid={Boolean(profileErrors.phone)}
                  onChange={() =>
                    setProfileErrors((current) =>
                      clearFieldError(current, "phone"),
                    )
                  }
                />
              </Field>
              <Field label="Email">
                <input value={account?.email} disabled />
              </Field>
              <Button type="submit" busy={busy}>
                Save changes
              </Button>
            </form>
          </Card>
          {account?.role === "driver" && (
            <Card className="settings-card driver-tools">
              <div className="settings-title">
                <span>
                  <CarFront />
                </span>
                <div>
                  <h2>Driver setup</h2>
                  <p>Vehicles and approval documents.</p>
                </div>
                <Status
                  value={account.driverApprovalStatus || "not submitted"}
                />
              </div>
              {account.driverApprovalStatus === "changes_requested" && (
                <div className="application-notice" role="status">
                  <AlertTriangle />
                  <div>
                    <strong>Clearer documents requested</strong>
                    <p>
                      {application.data.application?.decisionNote ||
                        "Replace the requested uploads and resubmit your application."}
                    </p>
                    <div>
                      {requestedDocuments.map((document) => (
                        <span key={document}>{documentLabels[document]}</span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              <div className="tool-list">
                <button
                  onClick={() => {
                    setGuidedSetup(false);
                    setVehicleModal(true);
                  }}
                >
                  <span>
                    <CarFront />
                  </span>
                  <div>
                    <strong>Add a vehicle</strong>
                    <small>
                      {vehicles.data.vehicles.length} vehicle(s) on your account
                    </small>
                  </div>
                  <ChevronRight />
                </button>
                <button
                  onClick={openApplication}
                  disabled={
                    !vehicles.data.vehicles.length ||
                    account.driverApprovalStatus === "pending" ||
                    account.driverApprovalStatus === "approved"
                  }
                >
                  <span>
                    <FileCheck2 />
                  </span>
                  <div>
                    <strong>
                      {account.driverApprovalStatus === "changes_requested"
                        ? "Upload clearer documents"
                        : account.driverApprovalStatus === "rejected"
                          ? "Correct application"
                          : "Submit driver application"}
                    </strong>
                    <small>
                      {account.driverApprovalStatus === "pending"
                        ? "Currently under review"
                        : account.driverApprovalStatus === "approved"
                          ? "Approved by YasGo"
                          : account.driverApprovalStatus === "changes_requested"
                            ? "Review the admin request and resubmit"
                            : "Licence and criminal record required"}
                    </small>
                  </div>
                  <ChevronRight />
                </button>
              </div>
            </Card>
          )}
          <Card className="settings-card security-card">
            <button
              onClick={() => {
                setPasswordErrors({});
                setPasswordModal(true);
              }}
            >
              <span>
                <KeyRound />
              </span>
              <div>
                <strong>Change password</strong>
                <small>Secure your YasGo account</small>
              </div>
              <ChevronRight />
            </button>
            <button onClick={enableNotifications} disabled={busy}>
              <span>
                <Bell />
              </span>
              <div>
                <strong>Journey notifications</strong>
                <small>Offers, counters and delivery updates</small>
              </div>
              <ChevronRight />
            </button>
            <button onClick={logout}>
              <span>
                <LogOut />
              </span>
              <div>
                <strong>Log out</strong>
                <small>End this device session</small>
              </div>
              <ChevronRight />
            </button>
          </Card>
        </section>
      </div>
      <AvatarEditor
        file={avatarFile}
        busy={busy}
        onCancel={() => setAvatarFile(null)}
        onChooseAnother={chooseAnotherAvatar}
        onSave={saveAvatar}
      />
      <Modal
        open={vehicleModal}
        title="Add a vehicle"
        onClose={() => {
          setVehicleModal(false);
          setGuidedSetup(false);
        }}
      >
        <form className="simple-form" onSubmit={addVehicle}>
          <div className="inline-fields">
            <Field label="Make" error={vehicleErrors.make}>
              <input name="make" placeholder="Renault" required onChange={() => clearVehicleError("make")} />
            </Field>
            <Field label="Model" error={vehicleErrors.model}>
              <input name="model" placeholder="Master" required onChange={() => clearVehicleError("model")} />
            </Field>
          </div>
          <div className="inline-fields">
            <Field label="Year" error={vehicleErrors.year}>
              <input
                name="year"
                type="number"
                min="1980"
                max={new Date().getFullYear() + 1}
                required
              />
            </Field>
            <Field label="Registration" error={vehicleErrors.registrationNumber}>
              <input name="registrationNumber" minLength={3} required onChange={() => clearVehicleError("registrationNumber")} />
            </Field>
          </div>
          <div className="inline-fields">
            <Field label="Capacity (kg)" error={vehicleErrors.capacityKg}>
              <input name="capacityKg" type="number" min="1" required onChange={() => clearVehicleError("capacityKg")} />
            </Field>
            <Field label="Volume (m³)">
              <input
                name="capacityVolumeM3"
                type="number"
                step="0.1"
                min="0.1"
              />
            </Field>
          </div>
          <Field label="Carte grise number" error={vehicleErrors.carteGriseNumber}>
            <input name="carteGriseNumber" minLength={2} required onChange={() => clearVehicleError("carteGriseNumber")} />
          </Field>
          <Field label="Vehicle registration file" error={vehicleErrors.registrationFile}>
            <FileUpload
              name="registrationFile"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              prompt="Upload vehicle registration"
              required
            />
          </Field>
          <label className="check-row">
            <input name="hasRefrigeration" type="checkbox" />
            <span>
              <b>Refrigerated vehicle</b>
              <small>Can transport cold goods</small>
            </span>
          </label>
          <Button type="submit" busy={busy}>
            {guidedSetup ? "Save vehicle & continue" : "Add vehicle"}
          </Button>
        </form>
      </Modal>
      <Modal
        open={appModal}
        title={
          applicationStep === "review"
            ? "Confirm your application"
            : account?.driverApprovalStatus === "changes_requested"
              ? "Replace requested documents"
              : "Driver application"
        }
        onClose={closeApplication}
      >
        <div className="application-flow">
          <div
            className="stepper application-stepper"
            aria-label="Application progress"
          >
            <span className="active">
              {applicationStep === "review" ? <Check /> : "1"}
              <small>Details</small>
            </span>
            <i />
            <span className={applicationStep === "review" ? "active" : ""}>
              2 <small>Confirm</small>
            </span>
          </div>
          {account?.driverApprovalStatus !== "not_submitted" &&
          application.loading ? (
            <div className="setup-loading">Loading your application…</div>
          ) : (
            <div hidden={applicationStep === "review"}>
              <form
                key={application.data.application?.id || "new-application"}
                className="simple-form"
                onSubmit={reviewApplication}
              >
                {account?.driverApprovalStatus === "changes_requested" && (
                  <div className="application-review-note">
                    <AlertTriangle />
                    <div>
                      <strong>Admin review</strong>
                      <p>{application.data.application?.decisionNote}</p>
                    </div>
                  </div>
                )}
                <Field label="Vehicle">
                  <select
                    name="vehicleId"
                    defaultValue={
                      application.data.application?.vehicleId ||
                      idOf(vehicles.data.vehicles[0])
                    }
                    required
                  >
                    {vehicles.data.vehicles
                      .filter((v) => v.isActive)
                      .map((v) => (
                        <option key={idOf(v)} value={idOf(v)}>
                          {v.make} {v.model} · {v.registrationNumber}
                        </option>
                      ))}
                  </select>
                </Field>
                <div className="inline-fields">
                  <Field label="Licence number">
                    <input
                      name="licenceNumber"
                      defaultValue={application.data.application?.licenceNumber}
                      required
                    />
                  </Field>
                  <Field label="Issued on">
                    <input
                      name="licenceIssuedAt"
                      type="date"
                      defaultValue={application.data.application?.licenceIssuedAt?.slice(
                        0,
                        10,
                      )}
                      required
                    />
                  </Field>
                </div>
                <Field
                  label="Driver licence file"
                  hint={
                    needsReplacement("driver_license")
                      ? "A clearer upload was requested"
                      : application.data.application?.driverLicenseFileId
                        ? "Current upload will be kept unless you replace it"
                        : undefined
                  }
                >
                  <FileUpload
                    name="licenseFile"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    prompt={
                      needsReplacement("driver_license")
                        ? "Upload a clearer driver licence"
                        : "Upload driver licence"
                    }
                    existing={
                      Boolean(
                        application.data.application?.driverLicenseFileId,
                      ) && !needsReplacement("driver_license")
                    }
                    required={
                      !application.data.application?.driverLicenseFileId ||
                      needsReplacement("driver_license")
                    }
                  />
                </Field>
                <Field label="Casier judiciaire number">
                  <input
                    name="casierJudiciaireNumber"
                    defaultValue={
                      application.data.application?.casierJudiciaireNumber
                    }
                    required
                  />
                </Field>
                <Field
                  label="Criminal record file"
                  hint={
                    needsReplacement("criminal_record")
                      ? "A clearer upload was requested"
                      : application.data.application?.criminalRecordFileId
                        ? "Current upload will be kept unless you replace it"
                        : undefined
                  }
                >
                  <FileUpload
                    name="recordFile"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    prompt={
                      needsReplacement("criminal_record")
                        ? "Upload a clearer criminal record"
                        : "Upload criminal record"
                    }
                    existing={
                      Boolean(
                        application.data.application?.criminalRecordFileId,
                      ) && !needsReplacement("criminal_record")
                    }
                    required={
                      !application.data.application?.criminalRecordFileId ||
                      needsReplacement("criminal_record")
                    }
                  />
                </Field>
                {needsReplacement("vehicle_registration") && (
                  <Field
                    label="Vehicle registration file"
                    hint="A clearer upload was requested"
                  >
                    <FileUpload
                      name="registrationFile"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      prompt="Upload a clearer vehicle registration"
                      required
                    />
                  </Field>
                )}
                <Button type="submit" icon={<ClipboardCheck />}>
                  Review application
                </Button>
              </form>
            </div>
          )}
          {applicationStep === "review" && applicationDraft && (
              <section className="application-summary">
                <div className="summary-intro">
                  <ClipboardCheck />
                  <div>
                    <h3>Check before submitting</h3>
                    <p>Confirm the details and selected documents.</p>
                  </div>
                </div>
                <dl>
                  <div>
                    <dt>Vehicle</dt>
                    <dd>
                      {(() => {
                        const selected = vehicles.data.vehicles.find(
                          (vehicle) =>
                            idOf(vehicle) === applicationDraft.vehicleId,
                        );
                        return selected
                          ? `${selected.make} ${selected.model} · ${selected.registrationNumber}`
                          : "Selected vehicle";
                      })()}
                    </dd>
                  </div>
                  <div>
                    <dt>Driver licence</dt>
                    <dd>
                      {applicationDraft.licenceNumber} · issued{" "}
                      {applicationDraft.licenceIssuedAt}
                    </dd>
                    <dd className="application-summary__file">
                      <FileText />
                      {applicationDraft.licenseFile?.name ||
                        "Current file on record"}
                    </dd>
                  </div>
                  <div>
                    <dt>Criminal record</dt>
                    <dd>{applicationDraft.casierJudiciaireNumber}</dd>
                    <dd className="application-summary__file">
                      <FileText />
                      {applicationDraft.recordFile?.name ||
                        "Current file on record"}
                    </dd>
                  </div>
                  {applicationDraft.registrationFile && (
                    <div>
                      <dt>Vehicle registration</dt>
                      <dd>{applicationDraft.registrationFile.name}</dd>
                    </div>
                  )}
                </dl>
                <div className="application-summary__actions">
                  <Button
                    variant="ghost"
                    icon={<ArrowLeft />}
                    onClick={() => setApplicationStep("details")}
                  >
                    Edit details
                  </Button>
                  <Button
                    icon={<Check />}
                    onClick={submitApplication}
                    busy={busy}
                  >
                    Confirm & submit
                  </Button>
                </div>
              </section>
          )}
        </div>
      </Modal>
      <Modal
        open={passwordModal}
        title="Change password"
        onClose={() => {
          setPasswordModal(false);
          setPasswordErrors({});
        }}
      >
        <form className="simple-form" onSubmit={changePassword}>
          <p>You will be signed out of every device after this change.</p>
          <Field label="Current password" error={passwordErrors.currentPassword}>
            <input
              name="currentPassword"
              type="password"
              required
              autoFocus
              aria-invalid={Boolean(passwordErrors.currentPassword)}
              onChange={() =>
                setPasswordErrors((current) =>
                  clearFieldError(current, "currentPassword"),
                )
              }
            />
          </Field>
          <Field
            label="New password"
            hint="At least 8 characters"
            error={passwordErrors.newPassword}
          >
            <input
              name="newPassword"
              type="password"
              minLength={8}
              required
              aria-invalid={Boolean(passwordErrors.newPassword)}
              onChange={() =>
                setPasswordErrors((current) =>
                  clearFieldError(current, "newPassword"),
                )
              }
            />
          </Field>
          <Button type="submit" busy={busy} icon={<ShieldCheck />}>
            Update password
          </Button>
        </form>
      </Modal>
    </Page>
  );
}
