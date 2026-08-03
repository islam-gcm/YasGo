import {
  ArrowRight,
  BadgeCheck,
  Box,
  Check,
  MapPin,
  MessageCircleMore,
  Navigation,
  ShieldCheck,
  Snowflake,
  Star,
  Truck,
} from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import { Card, Page } from "../components/ui";
import { RouteArt } from "../components/RouteArt";

const features = [
  {
    icon: MessageCircleMore,
    title: "Negotiate on your terms",
    text: "Compare driver offers, counter and confirm from the same screen.",
  },
  {
    icon: Navigation,
    title: "Live from pickup to arrival",
    text: "See the latest status and driver location throughout the delivery.",
  },
  {
    icon: ShieldCheck,
    title: "Approved drivers",
    text: "Every driver and vehicle is reviewed before taking a delivery.",
  },
];

export default function LandingPage() {
  const reduceMotion = useReducedMotion();
  return (
    <Page className="landing landing--app">
      <header className="landing-nav glass-panel">
        <Link to="/" className="brand brand--truck">
          <img src="/yasgo-truck-logo.png" alt="YasGo" />
        </Link>
        <nav>
          <a href="#how">How it works</a>
          <a href="#safety">Safety</a>
        </nav>
        <div>
          <Link to="/login" className="nav-login">
            Log in
          </Link>
          <Link to="/register" className="button button--primary">
            Get started <ArrowRight size={17} />
          </Link>
        </div>
      </header>

      <section className="app-hero">
        <div className="app-hero__copy">
          <motion.span
            className="eyebrow"
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <i /> Freight, on demand
          </motion.span>
          <motion.h1
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              delay: 0.08,
              duration: 0.55,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            Ship across Algeria.
            <br />
            <em>Stay in control.</em>
          </motion.h1>
          <motion.p
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.14, duration: 0.55 }}
          >
            Book an approved driver, agree on the price and track every delivery
            live.
          </motion.p>
          <motion.div
            className="app-hero__actions"
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.5 }}
          >
            <Link
              to="/register"
              className="button button--primary button--large"
            >
              Send a package <ArrowRight />
            </Link>
            <Link
              to="/register?role=driver"
              className="button button--secondary button--large"
            >
              <Truck /> Drive with YasGo
            </Link>
          </motion.div>
          <div className="app-hero__trust">
            <span>
              <BadgeCheck /> Approved drivers
            </span>
            <span>
              <Navigation /> Live tracking
            </span>
            <span>
              <Star /> In-app offers
            </span>
          </div>
        </div>

        <motion.div
          className="phone-stage"
          initial={reduceMotion ? false : { opacity: 0, scale: 0.94, y: 24 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{
            delay: 0.12,
            type: "spring",
            stiffness: 90,
            damping: 18,
          }}
        >
          <RouteArt compact />
          <div className="phone-shell">
            <div className="phone-island" />
            <div className="phone-top">
              <div>
                <small>Hello, Amine</small>
                <strong>What are we moving?</strong>
              </div>
              <span>AM</span>
            </div>
            <div className="phone-promo">
              <div>
                <small>YasGo</small>
                <h2>
                  Ship. Track.
                  <br />
                  Delivered.
                </h2>
              </div>
              <motion.img
                src="/yasgo-truck-logo.png"
                alt=""
                animate={reduceMotion ? undefined : { x: [0, 5, 0] }}
                transition={{
                  duration: 4,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              />
            </div>
            <div className="phone-services">
              <div>
                <span>
                  <Box />
                </span>
                <b>Send</b>
                <small>New request</small>
              </div>
              <div>
                <span>
                  <MessageCircleMore />
                </span>
                <b>Offers</b>
                <small>Compare</small>
              </div>
              <div>
                <span>
                  <Navigation />
                </span>
                <b>Track</b>
                <small>Live route</small>
              </div>
              <div>
                <span>
                  <ShieldCheck />
                </span>
                <b>Profile</b>
                <small>Verified</small>
              </div>
            </div>
            <div className="phone-activity">
              <span className="eyebrow">Active delivery</span>
              <div>
                <i />
                <section>
                  <small>Alger</small>
                  <b>Electronics · 18 kg</b>
                  <small>Driver is in transit</small>
                </section>
                <strong>62%</strong>
              </div>
            </div>
            <div className="phone-nav">
              <Box />
              <MessageCircleMore />
              <Navigation />
              <span>AM</span>
            </div>
          </div>
          <motion.div
            className="stage-chip stage-chip--one glass-panel"
            animate={reduceMotion ? undefined : { y: [0, -7, 0] }}
            transition={{ duration: 4.4, repeat: Infinity }}
          >
            <MapPin />
            <span>
              <small>Live now</small>
              <b>Alger → Oran</b>
            </span>
          </motion.div>
          <motion.div
            className="stage-chip stage-chip--two glass-panel"
            animate={reduceMotion ? undefined : { y: [0, 6, 0] }}
            transition={{ duration: 5.1, repeat: Infinity }}
          >
            <ShieldCheck />
            <span>
              <small>Driver</small>
              <b>Verified</b>
            </span>
          </motion.div>
        </motion.div>
      </section>

      <section className="app-proof">
        <div>
          <strong>69</strong>
          <span>
            Wilayas
            <br />
            connected
          </span>
        </div>
        <div>
          <strong>Live</strong>
          <span>
            Location
            <br />
            updates
          </span>
        </div>
        <div>
          <strong>One app</strong>
          <span>
            Request
            <br />
            to arrival
          </span>
        </div>
      </section>

      <section className="app-how" id="how">
        <div className="section-heading">
          <span className="eyebrow">One place to move goods</span>
          <h2>
            From request
            <br />
            to arrival.
          </h2>
          <p>
            Create a shipment, compare offers and track the delivery without
            chasing calls or updates.
          </p>
        </div>
        <div className="feature-grid">
          {features.map(({ icon: Icon, title, text }, index) => (
            <Card key={title} className="feature-card" interactive>
              <span className="feature-card__number">0{index + 1}</span>
              <span className="feature-card__icon">
                <Icon />
              </span>
              <h3>{title}</h3>
              <p>{text}</p>
              <ArrowRight />
            </Card>
          ))}
        </div>
      </section>

      <section className="app-safety" id="safety">
        <div className="app-safety__visual">
          <RouteArt compact />
          <div className="safety-orbit">
            <ShieldCheck />
          </div>
          <span className="safety-pill safety-pill--one">
            <Snowflake /> Cold-chain ready
          </span>
          <span className="safety-pill safety-pill--two">
            <MapPin /> Geofence arrival
          </span>
        </div>
        <div className="app-safety__copy">
          <span className="eyebrow">Accountable delivery</span>
          <h2>Know who’s driving. Know where it is.</h2>
          <p>
            Approved drivers, vehicle checks and location-verified arrival keep
            every shipment accountable.
          </p>
          <ul>
            <li>
              <Check /> Reviewed driver documents
            </li>
            <li>
              <Check /> Protected offers and counteroffers
            </li>
            <li>
              <Check /> Real-time delivery updates
            </li>
          </ul>
          <Link to="/register" className="button button--primary">
            Start moving <ArrowRight />
          </Link>
        </div>
      </section>

      <section className="app-cta">
        <div>
          <span>Ready to ship?</span>
          <h2>Move your next delivery with YasGo.</h2>
          <Link to="/register" className="button button--light">
            Create an account <ArrowRight />
          </Link>
        </div>
        <img src="/yasgo-truck-logo.png" alt="" />
      </section>
      <footer>
        <img src="/yasgo-truck-logo.png" alt="YasGo" />
        <p>Delivery, tracked from request to arrival.</p>
        <span>© 2026 YasGo</span>
      </footer>
    </Page>
  );
}
