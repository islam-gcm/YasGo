import { useEffect, useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Box,
  Clock3,
  MapPin,
  PackageCheck,
  Plus,
  Route,
  ShieldCheck,
  Sparkles,
  Truck,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { date, items, stop, title } from "../lib/format";
import {
  Badge,
  Button,
  Loading,
  MiniRouteMap,
  RouteLine,
} from "../components/UI";
import DriverAvailabilityCard from "../components/DriverAvailabilityCard";

export default function HomeScreen({
  account,
  onNavigate,
  onAccountChange,
  notify,
}) {
  const [data, setData] = useState({ deliveries: [], requests: [], trips: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const requests =
      account.role === "user"
        ? apiFetch("/delivery-requests/me")
        : Promise.resolve(null);
    const trips =
      account.role === "driver" && account.driverApprovalStatus === "approved"
        ? apiFetch("/driver-trips/me")
        : Promise.resolve(null);
    const deliveries =
      account.role === "admin"
        ? apiFetch("/admin/deliveries?limit=10")
        : apiFetch("/deliveries/me?limit=10");
    Promise.allSettled([requests, trips, deliveries])
      .then(([requestResult, tripResult, deliveryResult]) =>
        setData({
          requests:
            requestResult.status === "fulfilled"
              ? items(requestResult.value)
              : [],
          trips:
            tripResult.status === "fulfilled"
              ? items(tripResult.value, "trips")
              : [],
          deliveries:
            deliveryResult.status === "fulfilled"
              ? items(deliveryResult.value)
              : [],
        }),
      )
      .finally(() => setLoading(false));
  }, [account.id, account.role, account.driverApprovalStatus]);

  const firstName = account.fullName?.split(" ")[0] || "there";
  const currentDelivery = data.deliveries.find(
    (delivery) => !["delivered", "cancelled"].includes(delivery.status),
  );
  const nextPage =
    account.role === "user"
      ? "send"
      : account.role === "driver"
        ? "drive"
        : "admin";
  const nextText =
    account.role === "user"
      ? "Send merchandise"
      : account.role === "driver"
        ? account.driverApprovalStatus === "approved"
          ? "Publish a trip"
          : "Complete driver setup"
        : "Open control centre";

  return (
    <div className="screen home-screen">
      <header className="screen-heading screen-heading--home">
        <div>
          <span className="kicker">{title(account.role)} space</span>
          <h1>
            Hello, {firstName}
            <span>👋</span>
          </h1>
          <p>
            {account.role === "user"
              ? "Where should we move your merchandise today?"
              : account.role === "driver"
                ? "Your next profitable route could start here."
                : "Here’s what is moving through YasGo."}
          </p>
        </div>
        <div className="desktop-actions">
          <Button variant="soft" onClick={() => onNavigate("activity")}>
            <Clock3 size={17} /> Recent activity
          </Button>
        </div>
      </header>

      {account.role === "driver" ? (
        <DriverAvailabilityCard
          account={account}
          onAccountChange={onAccountChange}
          notify={notify}
        />
      ) : null}

      <section className="home-hero reveal">
        <div className="home-hero__copy">
          <span className="kicker kicker--light">
            <Sparkles size={15} /> Smarter merchandise transport
          </span>
          <h2>
            {account.role === "user"
              ? "Send it farther.\nStress less."
              : account.role === "driver"
                ? "Your route can\nearn more."
                : "Every route.\nOne clear view."}
          </h2>
          <p>
            {account.role === "user"
              ? "Match with verified drivers already travelling toward your destination."
              : account.role === "driver"
                ? "Share the space in your vehicle and make every kilometre count."
                : "Approve drivers, protect users, and keep deliveries moving."}
          </p>
          <Button
            variant="light"
            size="lg"
            onClick={() => onNavigate(nextPage)}
          >
            {nextText}
            <ArrowRight size={19} />
          </Button>
        </div>
        <MiniRouteMap from="Alger" to="Oran" active />
        <div className="hero-stat hero-stat--top">
          <ShieldCheck size={18} />
          <span>
            <strong>Verified</strong>
            <small>trusted drivers</small>
          </span>
        </div>
        <div className="hero-stat hero-stat--bottom">
          <Route size={18} />
          <span>
            <strong>69 wilayas</strong>
            <small>across Algeria</small>
          </span>
        </div>
      </section>

      <section className="quick-grid">
        <button onClick={() => onNavigate(nextPage)}>
          <span className="quick-grid__icon quick-grid__icon--purple">
            {account.role === "user" ? <Box size={22} /> : <Truck size={22} />}
          </span>
          <p>
            <strong>{nextText}</strong>
            <small>Start a new flow</small>
          </p>
          <ArrowRight size={18} />
        </button>
        <button onClick={() => onNavigate("activity")}>
          <span className="quick-grid__icon quick-grid__icon--pink">
            <PackageCheck size={22} />
          </span>
          <p>
            <strong>Track & negotiate</strong>
            <small>Offers and deliveries</small>
          </p>
          <ArrowRight size={18} />
        </button>
        <button onClick={() => onNavigate("profile")}>
          <span className="quick-grid__icon quick-grid__icon--ink">
            <BadgeCheck size={22} />
          </span>
          <p>
            <strong>Your profile</strong>
            <small>
              {account.averageRating
                ? `${account.averageRating.toFixed?.(1) || account.averageRating} rating`
                : "Manage your details"}
            </small>
          </p>
          <ArrowRight size={18} />
        </button>
      </section>

      <section className="section-block">
        <header className="section-title">
          <div>
            <span className="kicker">Live journey</span>
            <h2>
              {currentDelivery ? "On the move" : "Nothing in transit yet"}
            </h2>
          </div>
          <button onClick={() => onNavigate("activity")}>
            View all <ArrowRight size={16} />
          </button>
        </header>
        {loading ? (
          <Loading rows={1} />
        ) : currentDelivery ? (
          <article className="journey-card">
            <div className="journey-card__map">
              <MiniRouteMap
                from={currentDelivery.request?.pickup}
                to={currentDelivery.request?.destination}
              />
              <Badge value={currentDelivery.status} />
            </div>
            <div className="journey-card__body">
              <div>
                <span className="package-cube">
                  <Box size={24} />
                </span>
                <p>
                  <small>Merchandise</small>
                  <strong>
                    {currentDelivery.request?.productDescription || "Delivery"}
                  </strong>
                </p>
              </div>
              <RouteLine
                from={currentDelivery.request?.pickup}
                to={currentDelivery.request?.destination}
              />
              <footer>
                <span>
                  <Clock3 size={16} /> Updated{" "}
                  {date(
                    currentDelivery.updatedAt || currentDelivery.createdAt,
                    true,
                  )}
                </span>
                <Button variant="soft" onClick={() => onNavigate("activity")}>
                  Open tracking <ArrowRight size={16} />
                </Button>
              </footer>
            </div>
          </article>
        ) : (
          <div className="soft-empty">
            <span>
              <MapPin size={24} />
            </span>
            <div>
              <strong>Your first route will appear here.</strong>
              <p>
                {account.role === "user"
                  ? "Create a request and accept a driver’s offer to begin."
                  : "Publish a trip and find a matching shipment."}
              </p>
            </div>
            <Button onClick={() => onNavigate(nextPage)}>
              <Plus size={17} />
              {nextText}
            </Button>
          </div>
        )}
      </section>

      <section className="impact-banner">
        <div>
          <span>♻</span>
          <p>
            <strong>Better use of every journey.</strong>
            <small>
              YasGo matches merchandise with drivers already travelling that
              route, reducing wasted capacity.
            </small>
          </p>
        </div>
        <span className="impact-banner__line" />
      </section>
    </div>
  );
}
