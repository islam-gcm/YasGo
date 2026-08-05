import { CarFront, PackageCheck, ShieldCheck, Star } from "lucide-react";
import { useApiData } from "../hooks/useApiData";
import type { PublicProfile } from "../types";
import { AvatarContent } from "./Avatar";
import { Modal, Skeleton, Status } from "./ui";

export function PublicProfileModal({
  accountId,
  onClose,
}: {
  accountId: string | null;
  onClose: () => void;
}) {
  const profile = useApiData<{ profile: PublicProfile | null }>(
    accountId ? `/profiles/${accountId}` : null,
    { profile: null },
  );
  const data = profile.data.profile;
  const ready = Boolean(data && data.id === accountId);
  const rating = data?.averageRating || 0;

  return (
    <Modal
      open={Boolean(accountId)}
      title="Public profile"
      onClose={onClose}
    >
      {profile.loading || (accountId && !ready) ? (
        <Skeleton rows={4} />
      ) : profile.error ? (
        <div className="form-error" role="alert">
          {profile.error}
        </div>
      ) : data ? (
        <div className="public-profile">
          <div className="public-profile__hero">
            <span className="public-profile__avatar avatar">
              <AvatarContent name={data.fullName} avatarUrl={data.avatarUrl} />
            </span>
            <div>
              <h3>{data.fullName}</h3>
              <div className="public-profile__role">
                <Status value={data.role === "driver" ? "Driver" : "Customer"} />
                {data.isVerifiedDriver && (
                  <span className="public-profile__verified">
                    <ShieldCheck size={15} /> Verified driver
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="public-profile__stats">
            <span>
              <strong>{rating ? rating.toFixed(1) : "New"}</strong>
              <small>
                <Star size={14} /> Rating
              </small>
            </span>
            <span>
              <strong>{data.completedDeliveries || 0}</strong>
              <small>
                <PackageCheck size={14} /> Completed
              </small>
            </span>
          </div>

          {data.role === "driver" && (
            <section className="public-profile__vehicle">
              <div className="public-profile__section-head">
                <CarFront size={18} />
                <strong>Vehicle</strong>
              </div>
              {data.vehicleSummary ? (
                <div className="public-profile__vehicle-copy">
                  <strong>
                    {data.vehicleSummary.make} {data.vehicleSummary.model}
                  </strong>
                  <span>
                    {data.vehicleSummary.year} · {data.vehicleSummary.capacityKg} kg
                    {data.vehicleSummary.hasRefrigeration
                      ? " · Refrigerated"
                      : ""}
                  </span>
                </div>
              ) : (
                <span className="public-profile__muted">
                  Vehicle details will appear after driver approval.
                </span>
              )}
            </section>
          )}
        </div>
      ) : null}
    </Modal>
  );
}
