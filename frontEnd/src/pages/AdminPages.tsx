import {
  Activity,
  AlertTriangle,
  Ban,
  Check,
  ClipboardList,
  Eye,
  FileText,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { FormEvent, useState } from "react";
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
import { api, ApiError, endpoint, tokenStore } from "../lib/api";
import { idOf, listFrom, shortDate } from "../lib/format";

export function ApplicationsPage() {
  const { toast } = useToast();
  const [filter, setFilter] = useState("pending");
  const [busy, setBusy] = useState("");
  const [reviewId, setReviewId] = useState("");
  const apps = useApiData<unknown>(
    `/admin/driver-applications?limit=100${filter ? `&status=${filter}` : ""}`,
    { items: [] },
  );
  const items = listFrom<any>(apps.data);
  const details = useApiData<{ application: any }>(
    reviewId ? `/admin/driver-applications/${reviewId}` : null,
    { application: null },
  );
  const selected = details.data.application;
  async function decide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;
    const status = submitter?.value as
      "approved" | "changes_requested" | "rejected";
    if (!status || !reviewId) return;
    const data = new FormData(event.currentTarget);
    const requestedDocuments = data.getAll("requestedDocuments").map(String);
    if (status === "changes_requested" && !requestedDocuments.length) {
      toast("Select the upload that needs to be replaced.", "error");
      return;
    }
    setBusy(reviewId);
    try {
      await api.patch(`/admin/driver-applications/${reviewId}`, {
        status,
        decisionNote: String(data.get("decisionNote")),
        ...(status === "changes_requested" ? { requestedDocuments } : {}),
      });
      toast(
        status === "changes_requested"
          ? "Clearer uploads requested."
          : `Application ${status}.`,
      );
      setReviewId("");
      await apps.reload();
    } catch (cause) {
      toast(
        cause instanceof ApiError ? cause.message : "Unable to review.",
        "error",
      );
    } finally {
      setBusy("");
    }
  }
  async function openDocument(fileId: string) {
    const preview = window.open("", "_blank");
    try {
      const response = await fetch(endpoint(`/uploads/${fileId}`), {
        headers: { Authorization: `Bearer ${tokenStore.get() || ""}` },
      });
      if (!response.ok) throw new Error("Unable to open document");
      const url = URL.createObjectURL(await response.blob());
      if (preview) preview.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      preview?.close();
      toast("Unable to open this document.", "error");
    }
  }
  return (
    <Page>
      <div className="page-head">
        <div>
          <span className="eyebrow">Trust & safety</span>
          <h1>Driver applications</h1>
          <p>Review identity, vehicle and eligibility before approval.</p>
        </div>
        <div className="filter-pills">
          {["pending", "changes_requested", "approved", "rejected", ""].map(
            (v) => (
              <button
                className={filter === v ? "active" : ""}
                onClick={() => setFilter(v)}
                key={v}
              >
                {v || "All"}
              </button>
            ),
          )}
        </div>
      </div>
      {apps.loading ? (
        <Skeleton rows={5} />
      ) : items.length ? (
        <div className="admin-table">
          {items.map((app) => (
            <Card key={idOf(app)} className="application-row">
              <span className="avatar">
                {app.driver?.fullName
                  ?.split(" ")
                  .map((p: string) => p[0])
                  .slice(0, 2)
                  .join("") || "DR"}
              </span>
              <div>
                <strong>{app.driver?.fullName || "Driver"}</strong>
                <small>
                  {app.driver?.email} · {app.driver?.phone}
                </small>
              </div>
              <div>
                <strong>
                  {app.vehicle?.make} {app.vehicle?.model}
                </strong>
                <small>
                  {app.vehicle?.year} · {app.vehicle?.capacityKg} kg
                </small>
              </div>
              <div>
                <Status value={app.status} />
                <small>{shortDate(app.createdAt || app.submittedAt)}</small>
              </div>
              <div className="row-actions">
                <Button
                  variant="secondary"
                  icon={<Eye />}
                  onClick={() => setReviewId(idOf(app))}
                >
                  {app.status === "pending" ? "Review" : "View"}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<ClipboardList />}
          title="No applications here"
          text="Try another status filter."
        />
      )}
      <Modal
        open={Boolean(reviewId)}
        title="Review driver application"
        onClose={() => setReviewId("")}
      >
        {details.loading || !selected ? (
          <Skeleton rows={4} />
        ) : (
          <form className="admin-review" onSubmit={decide}>
            <div className="admin-review__identity">
              <span className="avatar">
                {selected.driver?.fullName
                  ?.split(" ")
                  .map((part: string) => part[0])
                  .slice(0, 2)
                  .join("") || "DR"}
              </span>
              <div>
                <strong>{selected.driver?.fullName}</strong>
                <small>
                  {selected.driver?.email} · {selected.driver?.phone}
                </small>
              </div>
              <Status value={selected.status} />
            </div>
            <div className="admin-review__facts">
              <div>
                <small>Vehicle</small>
                <strong>
                  {selected.vehicle?.make} {selected.vehicle?.model}
                </strong>
                <span>
                  {selected.vehicle?.year} ·{" "}
                  {selected.vehicle?.registrationNumber}
                </span>
              </div>
              <div>
                <small>Driver licence</small>
                <strong>{selected.licenceNumber}</strong>
                <span>
                  Issued {String(selected.licenceIssuedAt).slice(0, 10)}
                </span>
              </div>
              <div>
                <small>Criminal record</small>
                <strong>{selected.casierJudiciaireNumber}</strong>
              </div>
            </div>
            <div className="admin-review__documents">
              <strong>Uploaded documents</strong>
              <Button
                type="button"
                variant="secondary"
                icon={<FileText />}
                onClick={() => openDocument(idOf(selected.driverLicenseFileId))}
              >
                Driver licence
              </Button>
              <Button
                type="button"
                variant="secondary"
                icon={<FileText />}
                onClick={() =>
                  openDocument(idOf(selected.criminalRecordFileId))
                }
              >
                Criminal record
              </Button>
              <Button
                type="button"
                variant="secondary"
                icon={<FileText />}
                onClick={() =>
                  openDocument(
                    idOf(selected.vehicle?.vehicleRegistrationFileId),
                  )
                }
              >
                Vehicle registration
              </Button>
            </div>
            {selected.status === "pending" ? (
              <>
                <fieldset className="admin-review__request">
                  <legend>
                    <AlertTriangle /> Request clearer uploads
                  </legend>
                  {[
                    ["driver_license", "Driver licence"],
                    ["criminal_record", "Criminal record"],
                    ["vehicle_registration", "Vehicle registration"],
                  ].map(([value, label]) => (
                    <label key={value}>
                      <input
                        type="checkbox"
                        name="requestedDocuments"
                        value={value}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </fieldset>
                <Field label="Review note">
                  <textarea
                    name="decisionNote"
                    rows={3}
                    placeholder="State what is unclear or confirm the checks completed."
                    minLength={2}
                    required
                  />
                </Field>
                <div className="admin-review__actions">
                  <Button
                    type="submit"
                    value="rejected"
                    variant="danger"
                    icon={<X />}
                    busy={busy === reviewId}
                  >
                    Reject
                  </Button>
                  <Button
                    type="submit"
                    value="changes_requested"
                    variant="secondary"
                    icon={<AlertTriangle />}
                    busy={busy === reviewId}
                  >
                    Request clearer upload
                  </Button>
                  <Button
                    type="submit"
                    value="approved"
                    icon={<Check />}
                    busy={busy === reviewId}
                  >
                    Approve
                  </Button>
                </div>
              </>
            ) : (
              <div className="admin-review__decision">
                <strong>Review note</strong>
                <p>{selected.decisionNote}</p>
              </div>
            )}
          </form>
        )}
      </Modal>
    </Page>
  );
}

export function AccountsPage() {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const accounts = useApiData<unknown>(
    `/admin/accounts?limit=100${search ? `&search=${encodeURIComponent(search)}` : ""}`,
    { items: [] },
  );
  const items = listFrom<any>(accounts.data);
  async function status(account: any, value: "active" | "blocked") {
    const reason = window.prompt(
      value === "blocked" ? "Reason for blocking" : "Reason for activation",
      value === "blocked" ? "Policy review required." : "Account restored.",
    );
    if (!reason) return;
    try {
      await api.patch(`/admin/accounts/${idOf(account)}`, {
        status: value,
        reason,
      });
      toast(`Account ${value}.`);
      accounts.reload();
    } catch (cause) {
      toast(
        cause instanceof ApiError ? cause.message : "Unable to update.",
        "error",
      );
    }
  }
  return (
    <Page>
      <div className="page-head">
        <div>
          <span className="eyebrow">Marketplace access</span>
          <h1>Accounts</h1>
          <p>Search users and manage access safely.</p>
        </div>
        <label className="search-box">
          <Search />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or email"
          />
        </label>
      </div>
      {accounts.loading ? (
        <Skeleton rows={6} />
      ) : items.length ? (
        <div className="admin-table">
          {items.map((item) => (
            <Card key={idOf(item)} className="account-row">
              <span className="avatar">
                {item.fullName
                  ?.split(" ")
                  .map((p: string) => p[0])
                  .slice(0, 2)
                  .join("")}
              </span>
              <div>
                <strong>{item.fullName}</strong>
                <small>
                  {item.email} · {item.phone}
                </small>
              </div>
              <Status value={item.role} />
              <Status value={item.status} />
              <div className="row-actions">
                {item.status === "blocked" ? (
                  <Button
                    variant="secondary"
                    icon={<ShieldCheck />}
                    onClick={() => status(item, "active")}
                  >
                    Restore
                  </Button>
                ) : (
                  <Button
                    variant="danger"
                    icon={<Ban />}
                    onClick={() => status(item, "blocked")}
                  >
                    Block
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Users />}
          title="No accounts found"
          text="Try a different search."
        />
      )}
    </Page>
  );
}

export function AuditLogsPage() {
  const audits = useApiData<unknown>("/admin/audit-logs?limit=100", {
    items: [],
  });
  const items = listFrom<any>(audits.data);
  return (
    <Page>
      <div className="page-head">
        <div>
          <span className="eyebrow">Accountability</span>
          <h1>Audit trail</h1>
          <p>Review account and operations history.</p>
        </div>
        <Button variant="secondary" icon={<Activity />} onClick={audits.reload}>
          Refresh
        </Button>
      </div>
      {audits.loading ? (
        <Skeleton rows={6} />
      ) : items.length ? (
        <div className="audit-list">
          {items.map((item) => (
            <Card key={idOf(item)} className="audit-row">
              <span>
                <ShieldAlert />
              </span>
              <div>
                <strong>
                  {String(item.action || "system event").replaceAll("_", " ")}
                </strong>
                <p>
                  {item.actor?.fullName || "System"} ·{" "}
                  {item.targetModel || "YasGo"}
                  {item.targetId ? ` #${String(item.targetId).slice(-6)}` : ""}
                </p>
              </div>
              <time>{shortDate(item.createdAt)}</time>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<ShieldCheck />}
          title="No audit events"
          text="Sensitive administrative activity will appear here."
        />
      )}
    </Page>
  );
}
