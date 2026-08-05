import { useEffect, useState } from "react";
import { ArrowRight, Box, Check, Clock3, Handshake, MapPin, Navigation, PackageCheck, RefreshCw, Route, Satellite, Star, Truck, X } from "lucide-react";
import { apiFetch } from "../lib/api";
import { date, idOf, items, money } from "../lib/format";
import { Badge, Button, Empty, Field, Loading, MiniRouteMap, RatingInput, RouteLine, Sheet, Stepper } from "../components/UI";

const deliverySteps = [{ value: "accepted", label: "Accepted" }, { value: "picked_up", label: "Picked up" }, { value: "in_transit", label: "In transit" }, { value: "arrived", label: "Arrived" }, { value: "delivered", label: "Delivered" }];
const nextStatus = { accepted: "picked_up", picked_up: "in_transit", arrived: "delivered" };

export default function ActivityScreen({ account, notify }) {
  const [tab, setTab] = useState("deliveries");
  const [deliveries, setDeliveries] = useState([]);
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [counter, setCounter] = useState({ id: "", amountDA: "" });
  const [location, setLocation] = useState(null);
  const [trackingStatus, setTrackingStatus] = useState({ status: "idle", message: "" });
  const [review, setReview] = useState({ deliveryId: "", rating: 5, comment: "" });

  async function load() {
    setLoading(true); setError("");
    try { const [deliveryPayload, offerPayload] = await Promise.all([apiFetch("/deliveries/me?limit=100"), apiFetch("/offers/me?limit=100")]); setDeliveries(items(deliveryPayload)); setOffers(items(offerPayload)); }
    catch (requestError) { setError(requestError.message); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!selected || !["in_transit", "arrived"].includes(selected.status)) return undefined;
    let cancelled = false;
    const refreshTracking = async () => {
      try {
        const payload = await apiFetch(`/deliveries/${idOf(selected)}/location-updates/latest`);
        if (!cancelled) setLocation(payload.data);
      } catch { /* the driver may not have published a location yet */ }
    };
    refreshTracking();
    const interval = window.setInterval(refreshTracking, 15000);
    return () => { cancelled = true; window.clearInterval(interval); };
  }, [selected?._id, selected?.id, selected?.status]);

  useEffect(() => {
    if (!selected) return undefined;
    const deliveryId = idOf(selected);
    const belongsToSelected = (detail) => !detail?.deliveryId || String(detail.deliveryId) === String(deliveryId);
    const handleLocalLocation = (event) => {
      if (belongsToSelected(event.detail)) setLocation(event.detail);
    };
    const handleSocketLocation = (event) => {
      if (!belongsToSelected(event.detail)) return;
      setLocation((current) => ({ ...current, ...event.detail, arrivalEligibility: event.detail?.arrivalEligibility || current?.arrivalEligibility }));
    };
    const handleArrivalEligibility = (event) => {
      if (!belongsToSelected(event.detail)) return;
      const arrivalEligibility = event.detail?.arrivalEligibility || event.detail;
      setLocation((current) => ({ ...current, arrivalEligibility }));
    };
    const handleTrackingStatus = (event) => {
      if (belongsToSelected(event.detail)) setTrackingStatus(event.detail);
    };
    window.addEventListener("yasgo:delivery-location", handleLocalLocation);
    window.addEventListener("yasgo:delivery.location.updated", handleSocketLocation);
    window.addEventListener("yasgo:delivery.arrival-eligibility.updated", handleArrivalEligibility);
    window.addEventListener("yasgo:tracking-status", handleTrackingStatus);
    return () => {
      window.removeEventListener("yasgo:delivery-location", handleLocalLocation);
      window.removeEventListener("yasgo:delivery.location.updated", handleSocketLocation);
      window.removeEventListener("yasgo:delivery.arrival-eligibility.updated", handleArrivalEligibility);
      window.removeEventListener("yasgo:tracking-status", handleTrackingStatus);
    };
  }, [selected?._id, selected?.id]);

  async function openDelivery(delivery) {
    setSelected(delivery); setLocation(null); setTrackingStatus({ status: "starting", message: "Starting automatic GPS tracking…" });
    if (["in_transit", "arrived"].includes(delivery.status)) {
      try { const payload = await apiFetch(`/deliveries/${idOf(delivery)}/location-updates/latest`); setLocation(payload.data); }
      catch { /* no location yet */ }
    }
  }

  async function decide(id, status) {
    setBusy(true);
    try { await apiFetch(`/offers/${id}`, { method: "PATCH", body: { status, ...(status === "declined" ? { closedReason: "participant_declined" } : {}) } }); notify(status === "accepted" ? "Offer accepted — delivery created" : "Offer declined"); await load(); }
    catch (requestError) { notify(requestError.message); }
    finally { setBusy(false); }
  }

  async function sendCounter(event) {
    event.preventDefault(); setBusy(true);
    try { await apiFetch(`/offers/${counter.id}/counteroffers`, { method: "POST", body: { amountDA: Number(counter.amountDA) } }); notify("Counteroffer sent"); setCounter({ id: "", amountDA: "" }); await load(); }
    catch (requestError) { notify(requestError.message); }
    finally { setBusy(false); }
  }

  async function advance(delivery, status) {
    setBusy(true);
    try { await apiFetch(`/deliveries/${idOf(delivery)}`, { method: "PATCH", body: { status } }); notify(`Delivery marked ${status.replaceAll("_", " ")}`); setSelected(null); await load(); }
    catch (requestError) { notify(requestError.message); }
    finally { setBusy(false); }
  }

  async function sendReview(event) {
    event.preventDefault(); setBusy(true);
    try { await apiFetch(`/deliveries/${review.deliveryId}/reviews`, { method: "POST", body: { rating: review.rating, ...(review.comment ? { comment: review.comment } : {}) } }); notify("Thanks for sharing your review"); setReview({ deliveryId: "", rating: 5, comment: "" }); }
    catch (requestError) { notify(requestError.message); }
    finally { setBusy(false); }
  }

  return <div className="screen">
    <header className="screen-heading"><div><span className="kicker">Everything in motion</span><h1>Activity</h1><p>Negotiate offers, follow journeys, and complete handoffs.</p></div><Button variant="soft" onClick={load}><RefreshCw size={17}/> Refresh</Button></header>
    <div className="activity-tabs"><button className={tab === "deliveries" ? "active" : ""} onClick={() => setTab("deliveries")}><PackageCheck size={19}/><span>Deliveries</span><b>{deliveries.length}</b></button><button className={tab === "offers" ? "active" : ""} onClick={() => setTab("offers")}><Handshake size={19}/><span>Offers</span><b>{offers.length}</b></button></div>
    {error ? <div className="alert alert--error">{error}</div> : null}
    {loading ? <Loading rows={4}/> : tab === "deliveries" ? deliveries.length === 0 ? <Empty icon={PackageCheck} title="No deliveries yet" text="Once an offer is accepted, the journey appears here."/> : <div className="delivery-list">{deliveries.map((delivery, index) => <article className="delivery-card" style={{ "--delay": `${index * 60}ms` }} key={idOf(delivery)}><div className="delivery-card__map"><MiniRouteMap from={delivery.request?.pickup} to={delivery.request?.destination}/><Badge value={delivery.status}/></div><button type="button" className="delivery-card__body" onClick={() => openDelivery(delivery)}><header><span className="parcel-art"><Box size={23}/><i/></span><p><strong>{delivery.request?.productDescription || "Merchandise delivery"}</strong><small>{money(delivery.acceptedOffer?.amountDA)} · {account.role === "driver" ? delivery.sender?.fullName : delivery.driver?.fullName}</small></p><ArrowRight size={18}/></header><RouteLine from={delivery.request?.pickup} to={delivery.request?.destination} compact/><footer><span><Clock3 size={15}/> {date(delivery.updatedAt || delivery.createdAt, true)}</span><span>Open journey</span></footer></button></article>)}</div> : offers.length === 0 ? <Empty icon={Handshake} title="No offers yet" text="Active negotiations will appear here."/> : <div className="negotiation-list">{offers.map((offer) => { const incoming = idOf(offer.createdBy) !== account.id && offer.createdById !== account.id; return <article key={idOf(offer)}><header><span className="avatar-mini">{offer.driver?.fullName?.[0] || offer.sender?.fullName?.[0] || "Y"}</span><div><strong>{incoming ? "Offer received" : "Offer sent"}</strong><small>{date(offer.createdAt, true)}</small></div><Badge value={offer.status}/></header><div className="negotiation-price"><span><small>Proposed amount</small><strong>{money(offer.amountDA)}</strong></span><i/><span><small>Driver receives</small><strong>{money(offer.driverTakeDA)}</strong></span></div>{offer.status === "pending" && incoming ? <footer><Button variant="ghost" size="sm" onClick={() => setCounter({ id: idOf(offer), amountDA: offer.amountDA })}>Counter</Button><Button variant="soft" size="sm" onClick={() => decide(idOf(offer), "declined")}><X size={15}/> Decline</Button><Button size="sm" loading={busy} onClick={() => decide(idOf(offer), "accepted")}><Check size={15}/> Accept</Button></footer> : <footer><span className="waiting-note"><Clock3 size={15}/>{offer.status === "pending" ? "Waiting for the other party" : `Negotiation ${offer.status}`}</span></footer>}</article>; })}</div>}

    {selected ? <Sheet wide title="Delivery journey" subtitle={selected.request?.productDescription || "Merchandise transport"} onClose={() => setSelected(null)}>
      <div className="tracking-map"><MiniRouteMap active interactive from={selected.request?.pickup} to={selected.request?.destination} liveLocation={location?.location} accuracyMeters={location?.accuracyMeters} arrivalRadiusMeters={location?.arrivalEligibility?.radiusMeters || selected.arrivalRadiusMeters || 500}/><div className="tracking-float"><Navigation size={17}/><span><strong>{selected.status === "in_transit" ? "Driver is on the way" : selected.status.replaceAll("_", " ")}</strong><small>{location?.recordedAt ? `Updated ${date(location.recordedAt, true)}` : "Waiting for the driver's first location"}</small></span></div></div>
      <Stepper current={selected.status} steps={deliverySteps}/>
      <section className="tracking-details"><RouteLine from={selected.request?.pickup} to={selected.request?.destination}/><div className="handoff-people"><div><span className="avatar-mini">{selected.sender?.fullName?.[0] || "S"}</span><p><small>Sender</small><strong>{selected.sender?.fullName || "Sender"}</strong></p></div><ArrowRight size={18}/><div><span className="avatar-mini avatar-mini--driver"><Truck size={16}/></span><p><small>Driver</small><strong>{selected.driver?.fullName || "Driver"}</strong></p></div></div></section>
      {account.role === "driver" && selected.status === "in_transit" ? <div className="driver-live-controls"><div className={`live-tracking-state live-tracking-state--${trackingStatus.status}`}><span className="live-tracking-state__signal"><Satellite size={18}/><i/></span><p><strong>{trackingStatus.status === "live" ? "Live tracking active" : trackingStatus.status === "permission_denied" ? "Location permission needed" : trackingStatus.status === "error" ? "Reconnecting to GPS" : "Connecting to GPS"}</strong><small>{trackingStatus.message || (trackingStatus.status === "live" ? "Your position updates automatically while you drive." : "Keep location access enabled for this journey.")}</small></p></div><Button disabled={!location?.arrivalEligibility?.canMarkArrived} onClick={() => advance(selected, "arrived")}><MapPin size={17}/> Mark arrived</Button>{location?.arrivalEligibility ? <p>{location.arrivalEligibility.canMarkArrived ? "You’re inside the arrival area — arrival is unlocked." : `${Math.round(location.arrivalEligibility.distanceMeters || 0)} m from destination · arrival unlocks inside ${location.arrivalEligibility.radiusMeters || 500} m`}</p> : <p>Arrival eligibility will update automatically with your GPS position.</p>}</div> : null}
      {account.role === "driver" && nextStatus[selected.status] ? <Button size="lg" className="full-width" loading={busy} onClick={() => advance(selected, nextStatus[selected.status])}>{selected.status === "accepted" ? "Confirm merchandise pickup" : selected.status === "picked_up" ? "Start the journey" : "Confirm handoff"}<ArrowRight size={18}/></Button> : null}
      {selected.status === "delivered" ? <Button variant="soft" size="lg" className="full-width" onClick={() => setReview({ deliveryId: idOf(selected), rating: 5, comment: "" })}><Star size={18}/> Rate this experience</Button> : null}
    </Sheet> : null}

    {counter.id ? <Sheet title="Make a counteroffer" subtitle="Keep the negotiation moving." onClose={() => setCounter({ id: "", amountDA: "" })}><form className="sheet-form" onSubmit={sendCounter}><Field label="Counteroffer (DZD)"><input autoFocus required type="number" min="1" value={counter.amountDA} onChange={(e) => setCounter({ ...counter, amountDA: e.target.value })}/></Field><Button size="lg" loading={busy}>Send counteroffer <ArrowRight size={18}/></Button></form></Sheet> : null}
    {review.deliveryId ? <Sheet title="How did it go?" subtitle="Your feedback builds trust on every route." onClose={() => setReview({ deliveryId: "", rating: 5, comment: "" })}><form className="sheet-form review-form" onSubmit={sendReview}><RatingInput value={review.rating} onChange={(rating) => setReview({ ...review, rating })}/><Field label="Share a note" hint="Optional"><textarea rows="4" maxLength="1000" placeholder="The merchandise arrived safely and on time…" value={review.comment} onChange={(e) => setReview({ ...review, comment: e.target.value })}/></Field><Button size="lg" loading={busy}>Submit review <Star size={18}/></Button></form></Sheet> : null}
  </div>;
}
