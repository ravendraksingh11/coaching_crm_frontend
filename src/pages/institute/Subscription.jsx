import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  GraduationCap,
  RefreshCw,
  UsersRound,
  WalletCards,
} from "lucide-react";
import { getMySubscription } from "../../api/subscription.api";

const normalizeSubscriptions = (result) => {
  const data = result.data || [];
  return Array.isArray(data) ? data : [data];
};

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
};

export default function Subscription() {
  const [subscriptions, setSubscriptions] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const result = await getMySubscription();
      setSubscriptions(normalizeSubscriptions(result));
    } catch (e) {
      setError(e.response?.data?.message || "Could not load subscription");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    getMySubscription()
      .then((result) => {
        if (active) setSubscriptions(normalizeSubscriptions(result));
      })
      .catch((e) => {
        if (active) setError(e.response?.data?.message || "Could not load subscription");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="page subscription-page institute-subscription-page">
      <header className="subscription-hero">
        <div>
          <span className="subscription-eyebrow">PLAN &amp; ACCESS</span>
          <h1>Subscription</h1>
          <p>Review your institute plan, included capacity, and subscription dates.</p>
        </div>
        <button className="subscription-refresh" type="button" onClick={load} disabled={loading}>
          <RefreshCw size={16} className={loading ? "subscription-refresh-spinning" : ""} />
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </header>

      {error && <div className="subscription-feedback error" role="alert">{error}</div>}
      {loading ? (
        <div className="subscription-loading" role="status">
          <span className="subscription-loading-icon"><WalletCards size={22} /></span>
          <strong>Loading your plan details</strong>
          <span>Please wait while we retrieve your institute subscription.</span>
        </div>
      ) : error && subscriptions.length === 0 ? (
        <div className="dashboard-card subscription-empty">
          <span className="subscription-empty-icon"><WalletCards size={23} /></span>
          <h2>Subscription unavailable</h2>
          <p>We couldn’t retrieve your plan details. Please try again.</p>
          <button type="button" onClick={load}>Try again</button>
        </div>
      ) : subscriptions.length === 0 ? (
        <div className="dashboard-card subscription-empty">
          <span className="subscription-empty-icon"><WalletCards size={23} /></span>
          <span className="subscription-eyebrow">NO ACTIVE PLAN</span>
          <h2>No subscription found</h2>
          <p>Contact your platform administrator to assign a plan to your institute.</p>
        </div>
      ) : (
        <div className="subscription-plan-grid">
          {subscriptions.map((subscription, index) => {
            const status = String(subscription.status || "UNKNOWN");
            const statusClass = status.toLowerCase().replaceAll(/[^a-z0-9_-]/g, "-");
            const price = subscription.plan_price ?? subscription.amount;
            return (
              <article
                className="subscription-plan-card"
                key={subscription.subscription_id || subscription.id || `${subscription.plan_name || "plan"}-${index}`}
              >
                <div className="subscription-plan-topline">
                  <span className="subscription-plan-icon"><WalletCards size={21} /></span>
                  <span className={`subscription-status ${statusClass}`}>
                    <span />
                    {status.replaceAll("_", " ")}
                  </span>
                </div>
                <span className="subscription-plan-kicker">ASSIGNED PLAN</span>
                <h2>{subscription.plan_name || "Institute plan"}</h2>
                {subscription.plan_description && (
                  <p className="subscription-plan-description">{subscription.plan_description}</p>
                )}

                <div className="subscription-plan-price">
                  <span>Plan price</span>
                  <strong>{price === null || price === undefined ? "—" : `₹${price}`}</strong>
                </div>

                <div className="subscription-plan-limits">
                  <div>
                    <span className="subscription-detail-icon students"><UsersRound size={17} /></span>
                    <span><small>Student limit</small><strong>{subscription.student_limit ?? subscription.max_students ?? "—"}</strong></span>
                    <ArrowUpRight size={15} />
                  </div>
                  <div>
                    <span className="subscription-detail-icon teachers"><GraduationCap size={17} /></span>
                    <span><small>Teacher limit</small><strong>{subscription.teacher_limit ?? subscription.max_teachers ?? "—"}</strong></span>
                    <ArrowUpRight size={15} />
                  </div>
                </div>

                <div className="subscription-plan-dates">
                  <div>
                    <CalendarDays size={16} />
                    <span><small>Starts</small><strong>{formatDate(subscription.start_date)}</strong></span>
                  </div>
                  <div>
                    <CheckCircle2 size={16} />
                    <span><small>Ends</small><strong>{formatDate(subscription.end_date)}</strong></span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
