import {
  ArrowRight,
  Box,
  CarFront,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  MapPin,
  MessageCircleMore,
  Navigation,
  PackageCheck,
  Route,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  UserRound,
} from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import { AvatarContent } from "../components/Avatar";
import { Card, Page, Skeleton, Status } from "../components/ui";
import { useApiData } from "../hooks/useApiData";
import { listFrom, money, shortDate, stopLabel } from "../lib/format";
import { useAuth } from "../state/AuthContext";
import type { Delivery, DeliveryRequest, Offer, Trip } from "../types";

const springIn = { type: "spring", stiffness: 120, damping: 18 } as const;

function HomeHeading({
  greeting,
  name,
  avatarUrl,
}: {
  greeting: string;
  name?: string;
  avatarUrl?: string | null;
}) {
  return (
    <header className="mobile-welcome">
      <div>
        <small>{greeting}</small>
        <h1>{name || "YasGo"}</h1>
      </div>
      <Link
        to="/app/profile"
        className="welcome-avatar"
        aria-label="Open profile"
      >
        <AvatarContent name={name} avatarUrl={avatarUrl} />
      </Link>
    </header>
  );
}

function UserHome() {
  const { account } = useAuth();
  const reduceMotion = useReducedMotion();
  const requests = useApiData<unknown>("/delivery-requests/me?limit=4", {
    items: [],
  });
  const deliveries = useApiData<unknown>("/deliveries/me?limit=3", {
    items: [],
  });
  const offers = useApiData<unknown>("/offers/me?limit=4", { items: [] });
  const requestItems = listFrom<DeliveryRequest>(requests.data);
  const deliveryItems = listFrom<Delivery>(deliveries.data);
  const offerItems = listFrom<Offer>(offers.data);
  const pendingOffers = offerItems.filter(
    (offer) => offer.status === "pending",
  ).length;
  const activeDeliveries = deliveryItems.filter(
    (delivery) => !["delivered", "cancelled"].includes(delivery.status),
  ).length;

  const services = [
    {
      to: "/app/requests?new=true",
      icon: Box,
      label: "Send a package",
      meta: "New request",
      tone: "violet",
    },
    {
      to: "/app/offers",
      icon: MessageCircleMore,
      label: "Offers",
      meta: `${pendingOffers} waiting`,
      tone: "pink",
    },
    {
      to: "/app/deliveries",
      icon: Navigation,
      label: "Track",
      meta: `${activeDeliveries} active`,
      tone: "blue",
    },
    {
      to: "/app/profile",
      icon: ShieldCheck,
      label: "Account",
      meta: "Profile & safety",
      tone: "amber",
    },
  ];

  return (
    <Page className="dashboard-page">
      <HomeHeading
        greeting="Welcome back"
        name={account?.fullName}
        avatarUrl={account?.avatarUrl}
      />

      <motion.section
        className="mobile-home-hero"
        initial={reduceMotion ? false : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={springIn}
      >
        <div className="mobile-home-hero__copy">
          <span className="hero-kicker">
            <i /> Ship anywhere in Algeria
          </span>
          <h2>
            Your deliveries.
            <br />
            <em>Under control.</em>
          </h2>
          <p>Create requests, compare offers and track delivery live.</p>
          <Link to="/app/requests?new=true" className="button button--light">
            Create request <ArrowRight size={18} />
          </Link>
        </div>
        <motion.div
          className="hero-truck"
          animate={reduceMotion ? undefined : { x: [0, 6, 0], y: [0, -3, 0] }}
          transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
        >
          <img src="/yasgo-truck-logo.png" alt="" />
        </motion.div>
        <div className="hero-glass-stat">
          <Sparkles />
          <span>
            <strong>{pendingOffers}</strong>
            <small>new offers</small>
          </span>
        </div>
      </motion.section>

      <section className="home-section">
        <div className="section-row section-row--mobile">
          <div>
            <span className="eyebrow">Quick actions</span>
            <h2>What do you need?</h2>
          </div>
        </div>
        <div className="service-grid">
          {services.map(({ to, icon: Icon, label, meta, tone }, index) => (
            <motion.div
              key={to}
              initial={reduceMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.06, ...springIn }}
            >
              <Link to={to} className={`service-tile service-tile--${tone}`}>
                <span>
                  <Icon />
                </span>
                <strong>{label}</strong>
                <small>{meta}</small>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="home-section">
        <div className="section-row">
          <div>
            <span className="eyebrow">Activity</span>
            <h2>Recent requests</h2>
          </div>
          <Link to="/app/requests">
            View all <ArrowRight />
          </Link>
        </div>
        {requests.loading ? (
          <Skeleton />
        ) : requestItems.length ? (
          <div className="request-list request-list--mobile">
            {requestItems.map((request) => (
              <Link
                to={`/app/requests?id=${request.id}`}
                className="request-row"
                key={request.id}
              >
                <span className="route-pins">
                  <i />
                  <b />
                  <i />
                </span>
                <div>
                  <small>
                    {request.category} · {request.weightKg} kg
                  </small>
                  <strong>
                    {stopLabel(request.pickup, "Pickup")} <ArrowRight />{" "}
                    {stopLabel(request.destination, "Destination")}
                  </strong>
                  <span>{shortDate(request.preferredDate)}</span>
                </div>
                <Status
                  value={
                    request.matchingStatus === "no_drivers" &&
                    request.status === "pending"
                      ? "no_drivers"
                      : request.status
                  }
                />
              </Link>
            ))}
          </div>
        ) : (
          <Card className="soft-empty">
            <Box />
            <div>
              <h3>No requests yet.</h3>
              <p>Add a shipment to start receiving driver offers.</p>
            </div>
            <Link to="/app/requests?new=true">
              <ArrowRight />
            </Link>
          </Card>
        )}
      </section>

      {deliveryItems.length > 0 && (
        <section className="home-section">
          <div className="section-row">
            <div>
              <span className="eyebrow">In motion</span>
              <h2>Live deliveries</h2>
            </div>
          </div>
          <div className="delivery-strip">
            {deliveryItems.slice(0, 3).map((delivery) => (
              <Link to={`/app/deliveries?id=${delivery.id}`} key={delivery.id}>
                <Card className="delivery-mini" interactive>
                  <div>
                    <PackageCheck />
                    <Status value={delivery.status} />
                  </div>
                  <h3>
                    {stopLabel(delivery.request?.pickup, "Pickup")} →{" "}
                    {stopLabel(delivery.request?.destination, "Destination")}
                  </h3>
                  <p>{delivery.driver?.fullName || "Driver assigned"}</p>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}
    </Page>
  );
}

function DriverSetup() {
  const { account } = useAuth();
  return (
    <Page className="dashboard-page">
      <HomeHeading
        greeting="Driver setup"
        name={account?.fullName}
        avatarUrl={account?.avatarUrl}
      />
      <section className="welcome-head glass-panel">
        <div>
          <span className="eyebrow">Almost road-ready</span>
          <h1>Complete your driver profile.</h1>
          <p>YasGo reviews every driver and vehicle before routes go live.</p>
        </div>
        <span className="progress-ring">
          {account?.driverApprovalStatus === "pending" ? "2/3" : "1/3"}
        </span>
      </section>
      <div className="onboarding-steps">
        <Card className="step-card step-card--done">
          <span>
            <CheckCircle2 />
          </span>
          <div>
            <small>Step 1</small>
            <h3>YasGo account</h3>
            <p>Your identity and contact details are ready.</p>
          </div>
        </Card>
        <Card
          className={
            ["pending", "approved"].includes(
              account?.driverApprovalStatus || "",
            )
              ? "step-card step-card--done"
              : "step-card step-card--active"
          }
        >
          <span>
            {["pending", "approved"].includes(
              account?.driverApprovalStatus || "",
            ) ? (
              <CheckCircle2 />
            ) : (
              <CarFront />
            )}
          </span>
          <div>
            <small>Step 2</small>
            <h3>Vehicle & documents</h3>
            <p>Add your vehicle, licence and official documents.</p>
            <Link
              className="button button--primary"
              to="/app/profile?driverSetup=true"
            >
              {account?.driverApprovalStatus === "changes_requested"
                ? "Replace documents"
                : "Continue setup"}{" "}
              <ArrowRight />
            </Link>
          </div>
        </Card>
        <Card
          className={
            account?.driverApprovalStatus === "pending"
              ? "step-card step-card--active"
              : "step-card"
          }
        >
          <span>
            <ShieldCheck />
          </span>
          <div>
            <small>Step 3</small>
            <h3>YasGo review</h3>
            <p>
              {account?.driverApprovalStatus === "pending"
                ? "Your application is with our team. We’ll notify you after review."
                : account?.driverApprovalStatus === "changes_requested"
                  ? "The review team requested clearer documents. Open setup to replace them."
                  : account?.driverApprovalStatus === "rejected"
                    ? "Your application needs changes. Open setup to see the note."
                    : "Submit your documents to begin verification."}
            </p>
          </div>
        </Card>
      </div>
    </Page>
  );
}

function DriverHome() {
  const { account } = useAuth();
  const reduceMotion = useReducedMotion();
  const trips = useApiData<{ trips: Trip[] }>(
    account?.driverApprovalStatus === "approved" ? "/driver-trips/me" : null,
    { trips: [] },
  );
  const deliveries = useApiData<unknown>(
    account?.driverApprovalStatus === "approved"
      ? "/deliveries/me?limit=3"
      : null,
    { items: [] },
  );
  if (account?.driverApprovalStatus !== "approved") return <DriverSetup />;
  const activeTrip = trips.data.trips.find((trip) => trip.status === "active");
  const deliveryItems = listFrom<Delivery>(deliveries.data);

  return (
    <Page className="dashboard-page">
      <HomeHeading
        greeting={account.isOnline ? "You’re online" : "You’re offline"}
        name={account.fullName}
        avatarUrl={account.avatarUrl}
      />
      <motion.section
        className="mobile-home-hero mobile-home-hero--driver"
        initial={reduceMotion ? false : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={springIn}
      >
        <div className="mobile-home-hero__copy">
          <span className="hero-kicker">
            <i className={account.isOnline ? "is-online" : ""} /> Driver
            workspace
          </span>
          <h2>
            More loads.
            <br />
            <em>Fewer empty kilometres.</em>
          </h2>
          <p>Set your route to see nearby loads that fit your vehicle.</p>
          <Link to="/app/trips?new=true" className="button button--light">
            Publish a trip <Route size={18} />
          </Link>
        </div>
        <div className="hero-truck">
          <img src="/yasgo-truck-logo.png" alt="" />
        </div>
      </motion.section>

      <div className="driver-metrics">
        <Card>
          <span>
            <Star />
          </span>
          <small>Rating</small>
          <strong>{account.averageRating?.toFixed(1) || "New"}</strong>
        </Card>
        <Card>
          <span>
            <PackageCheck />
          </span>
          <small>Completed</small>
          <strong>{account.completedDeliveries || 0}</strong>
        </Card>
        <Card>
          <span>
            <Truck />
          </span>
          <small>Active trips</small>
          <strong>
            {trips.data.trips.filter((trip) => trip.status === "active").length}
          </strong>
        </Card>
      </div>

      <section className="home-section">
        <div className="section-row">
          <div>
            <span className="eyebrow">Next on the road</span>
            <h2>Current trip</h2>
          </div>
          <Link to="/app/trips">
            All trips <ArrowRight />
          </Link>
        </div>
        {trips.loading ? (
          <Skeleton />
        ) : activeTrip ? (
          <Card className="active-trip glass-panel">
            <div className="trip-route">
              <span>
                <MapPin />
              </span>
              <i />
              <span>
                <Navigation />
              </span>
            </div>
            <div>
              <small>Departure · {shortDate(activeTrip.departureAt)}</small>
              <h3>
                {activeTrip.departure.wilaya?.nameFr} →{" "}
                {activeTrip.arrival?.wilaya?.nameFr || "Open destination"}
              </h3>
              <p>
                {activeTrip.vehicle.make} {activeTrip.vehicle.model} ·{" "}
                {activeTrip.vehicle.capacityKg} kg
              </p>
            </div>
            <Link
              className="button button--secondary"
              to={`/app/trips?id=${activeTrip.id}`}
            >
              Find matching loads
            </Link>
          </Card>
        ) : (
          <Card className="soft-empty">
            <Route />
            <div>
              <h3>No active route yet.</h3>
              <p>Publish one to discover matching requests.</p>
            </div>
            <Link to="/app/trips?new=true">
              <ArrowRight />
            </Link>
          </Card>
        )}
      </section>

      <section className="home-section">
        <div className="section-row">
          <div>
            <span className="eyebrow">Today</span>
            <h2>Deliveries</h2>
          </div>
        </div>
        {deliveries.loading ? (
          <Skeleton rows={2} />
        ) : deliveryItems.length ? (
          <div className="delivery-strip">
            {deliveryItems.slice(0, 3).map((delivery) => (
              <Card key={delivery.id} className="delivery-mini">
                <div>
                  <PackageCheck />
                  <Status value={delivery.status} />
                </div>
                <h3>
                  {stopLabel(delivery.request?.pickup, "Pickup")} →{" "}
                  {stopLabel(delivery.request?.destination, "Destination")}
                </h3>
                <p>{money(delivery.acceptedOffer?.amountDA)}</p>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="tip-card">
            <Clock3 />
            <h3>Waiting for your route</h3>
            <p>Matching work appears after you publish a trip and go online.</p>
          </Card>
        )}
      </section>
    </Page>
  );
}

function AdminHome() {
  const { account } = useAuth();
  const applications = useApiData<unknown>(
    "/admin/driver-applications?status=pending&limit=5",
    { items: [] },
  );
  const accounts = useApiData<unknown>("/admin/accounts?limit=1", {
    items: [],
    pagination: {},
  });
  const deliveries = useApiData<unknown>("/admin/deliveries?limit=5", {
    items: [],
  });
  const applicationItems = listFrom<any>(applications.data);
  const deliveryItems = listFrom<Delivery>(deliveries.data);
  const totalAccounts = (accounts.data as any)?.pagination?.totalItems || 0;
  return (
    <Page className="dashboard-page">
      <HomeHeading
        greeting="Operations centre"
        name={account?.fullName}
        avatarUrl={account?.avatarUrl}
      />
      <section className="welcome-head glass-panel">
        <div>
          <span className="eyebrow">Network overview</span>
          <h1>Operations at a glance.</h1>
          <p>Review drivers, monitor deliveries and manage accounts.</p>
        </div>
        <span className="admin-shield">
          <ShieldCheck />
        </span>
      </section>
      <div className="driver-metrics">
        <Card>
          <span>
            <ClipboardCheck />
          </span>
          <small>Pending</small>
          <strong>{applicationItems.length}</strong>
        </Card>
        <Card>
          <span>
            <UserRound />
          </span>
          <small>Accounts</small>
          <strong>{totalAccounts}</strong>
        </Card>
        <Card>
          <span>
            <Truck />
          </span>
          <small>Deliveries</small>
          <strong>{deliveryItems.length}</strong>
        </Card>
      </div>
      <section className="home-section">
        <div className="section-row">
          <div>
            <span className="eyebrow">Needs attention</span>
            <h2>Driver applications</h2>
          </div>
          <Link to="/app/applications">
            Review all <ArrowRight />
          </Link>
        </div>
        {applications.loading ? (
          <Skeleton />
        ) : (
          <div className="admin-list">
            {applicationItems.map((item) => (
              <Link
                to={`/app/applications?id=${item.id || item._id}`}
                key={item.id || item._id}
              >
                <span className="avatar">
                  {item.driver?.fullName?.slice(0, 2).toUpperCase() || "DR"}
                </span>
                <div>
                  <strong>
                    {item.driver?.fullName || "Driver application"}
                  </strong>
                  <small>
                    {item.vehicle?.make} {item.vehicle?.model} ·{" "}
                    {shortDate(item.createdAt)}
                  </small>
                </div>
                <Status value={item.status} />
              </Link>
            ))}
          </div>
        )}
      </section>
    </Page>
  );
}

export default function DashboardPage() {
  const { account } = useAuth();
  return account?.role === "user" ? (
    <UserHome />
  ) : account?.role === "driver" ? (
    <DriverHome />
  ) : (
    <AdminHome />
  );
}
