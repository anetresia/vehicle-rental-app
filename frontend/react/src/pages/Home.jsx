import { Link } from "react-router-dom";
import { BrandNav, BrandFooter } from "../components/BrandShell";
import BrandIcon from "../components/BrandIcon";
import useApiRead from "../services/useApiRead";
import hero from "../assets/brand/hero-desktop.jpg";
import mobileHero from "../assets/brand/hero-mobile.jpg";
import { VehiclePhoto } from "../components/CustomerShell";
import confidenceDetail from "../assets/brand/confidence-detail.jpg";

const inventoryParams = { available_only: true, sort: "newest" };
const benefits = [
  ["calendar", "Availability by date", "Search for vehicles for your pickup and return dates."],
  ["quote", "Clear pricing in LKR", "See the daily rate, billed days, and total together."],
  ["history", "Bookings in one place", "Find your references, rental details, and request status."],
];
const steps = [
  ["car", "Choose your vehicle", "Browse the fleet and filter by your pickup and return dates."],
  ["quote", "Review your quote", "See the daily rate, billed days, and total in LKR."],
  ["send", "Send a request", "Track your request in My Bookings while it awaits confirmation."],
];

export default function Home() {
  const { data, loading, error, reload } = useApiRead("/vehicles", "The fleet could not be loaded.", inventoryParams);
  const vehicles = data ?? [];
  const categories = [...new Set(vehicles.map(({ category }) => category).filter(Boolean))];

  return <div className="de-scope">
    <BrandNav />
    <main>
      <section className="de-hero">
        <div className="de-container de-hero-grid">
          <div className="de-hero-copy">
            <span className="de-kicker">VEHICLE RENTALS</span>
            <h1>Your journey.<br /><em>Your way.</em></h1>
            <p>Find a vehicle for your plans. Choose your dates, see your quote in LKR, and request your rental online.</p>
            <div className="de-actions">
              <Link className="de-button" to="/vehicles">Explore vehicles <BrandIcon name="upRight" /></Link>
              <a className="de-button de-secondary" href="#how-it-works">How it works <BrandIcon name="down" /></a>
            </div>
          </div>
          <picture className="de-hero-image">
            <source media="(max-width: 640px)" srcSet={mobileHero} />
            <img src={hero} alt="" width="1600" height="1000" fetchPriority="high" />
          </picture>
        </div>
      </section>
      <section className="de-container de-section" aria-labelledby="featured">
        <div className="de-section-head"><h2 id="featured">Explore the fleet</h2><Link to="/vehicles">View all vehicles <BrandIcon name="arrow" /></Link></div>
        {loading && <div className="de-cards" role="status" aria-label="Loading vehicles">{[0, 1, 2].map((key) => <div className="de-skeleton" key={key} />)}</div>}
        {error && <div className="de-notice de-error" role="alert">{error} <button onClick={reload}>Retry</button></div>}
        {!loading && !error && !vehicles.length && <p className="de-notice">There are no vehicles listed for booking right now.</p>}
        {!!vehicles.length && <div className="de-cards">{vehicles.slice(0, 3).map((vehicle) => (
          <article className="de-card" key={vehicle.id}>
            <Link to={`/vehicles/${vehicle.id}`}>
              <VehiclePhoto vehicle={vehicle} decorative />
              <div className="de-card-copy"><small>{vehicle.category}</small><h3>{vehicle.name}</h3>
                <p><strong>LKR {vehicle.price_per_day}</strong> / day</p></div>
            </Link>
          </article>
        ))}</div>}
        {!!categories.length && <div className="de-categories" aria-label="Vehicle categories">{categories.map((category) =>
          <Link key={category} to={`/vehicles?category=${encodeURIComponent(category)}`}>{category}</Link>
        )}</div>}
      </section>
      <section className="de-process" id="how-it-works"><div className="de-container de-section">
        <h2>How it works</h2>
        <ol className="de-steps">{steps.map(([icon, title, detail]) => <li key={title}><div className="de-step-icon"><BrandIcon name={icon} /></div><h3>{title}</h3><p>{detail}</p></li>)}</ol>
      </div></section>
      <section className="de-container de-section de-benefits">
        <div className="de-benefit-intro">
          <h2>Plan with confidence</h2>
          <img src={confidenceDetail} alt="" width="960" height="448" loading="lazy" />
        </div>
        <ul className="de-benefit-list">{benefits.map(([icon, title, detail]) => (
          <li key={title}><BrandIcon name={icon} /><div><h3>{title}</h3><p>{detail}</p></div></li>
        ))}</ul>
      </section>
      <section className="de-final"><div className="de-container de-final-row">
        <h2>Find a vehicle for your next trip.</h2><Link className="de-button" to="/vehicles">Explore vehicles <BrandIcon name="upRight" /></Link>
      </div></section>
    </main>
    <BrandFooter />
  </div>;
}
