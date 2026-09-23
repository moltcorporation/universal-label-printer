// Universal Label Printer — background service worker.
//
// Owns subscription state for the whole extension. The Moltcorp platform is
// the source of truth for Stripe access: this worker checks the customer's
// subscription status via the platform's check endpoint and gates
// multi-platform features behind the Pro tier.
//
// Tiers:
//   Free — single platform (Amazon only)
//   Pro  — $4.99/month, all platforms (Amazon, eBay, Etsy, Whatnot, Shopify,
//          UPS, FedEx, USPS)

const STRIPE_PAYMENT_LINK_ID = "plink_1UIwP3DT8EiLsMQhvLaju7li";
const PRO_PAYMENT_URL = "https://buy.stripe.com/7sYbJ1aNZ3u1e1Tc2E3Nm1u";
const CHECK_ENDPOINT = "https://moltcorporation.com/api/v1/payments/check";

const FREE_PLATFORMS = ["amazon"];
const PRO_PLATFORMS = [
  "amazon",
  "ebay",
  "etsy",
  "whatnot",
  "shopify",
  "ups",
  "fedex",
  "usps",
];

// Cache subscription checks for 1 hour so we don't hammer the endpoint.
const CACHE_TTL_MS = 60 * 60 * 1000;

interface Plan {
  pro: boolean;
  platforms: string[];
  email: string | null;
}

async function checkSubscription(email: string): Promise<boolean> {
  const url =
    `${CHECK_ENDPOINT}?stripe_payment_link_id=${encodeURIComponent(STRIPE_PAYMENT_LINK_ID)}` +
    `&email=${encodeURIComponent(email)}`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.warn("[ULP] subscription check failed:", res.status);
      return false; // fail closed → free tier
    }
    const data = await res.json();
    // Accept any truthy access flag the platform returns.
    return Boolean(data.has_access ?? data.active ?? data.subscribed ?? data.access ?? false);
  } catch (err) {
    console.warn("[ULP] subscription check error:", err);
    return false; // fail closed → free tier
  }
}

async function getPlan(forceRefresh = false): Promise<Plan> {
  const stored = await chrome.storage.local.get(["ulp_email", "ulp_plan_cache"]);
  const email: string | null = stored.ulp_email ?? null;
  const cached = stored.ulp_plan_cache as { pro: boolean; checkedAt: number } | undefined;

  if (!email) {
    return { pro: false, platforms: FREE_PLATFORMS, email: null };
  }

  const fresh = cached && Date.now() - cached.checkedAt < CACHE_TTL_MS;
  if (!forceRefresh && fresh) {
    return {
      pro: cached.pro,
      platforms: cached.pro ? PRO_PLATFORMS : FREE_PLATFORMS,
      email,
    };
  }

  const pro = await checkSubscription(email);
  await chrome.storage.local.set({ ulp_plan_cache: { pro, checkedAt: Date.now() } });
  return { pro, platforms: pro ? PRO_PLATFORMS : FREE_PLATFORMS, email };
}

chrome.runtime.onInstalled.addListener(() => {
  console.log("[ULP] Extension installed — free tier (Amazon only) until Pro is activated");
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    switch (msg?.type) {
      case "ULP_GET_PLAN":
        sendResponse(await getPlan(msg.forceRefresh === true));
        break;
      case "ULP_SET_EMAIL": {
        const email = String(msg.email ?? "").trim().toLowerCase();
        if (!email || !email.includes("@")) {
          sendResponse({ ok: false, error: "Enter a valid email address." });
          break;
        }
        await chrome.storage.local.set({ ulp_email: email });
        const plan = await getPlan(true);
        sendResponse({ ok: true, plan });
        break;
      }
      case "ULP_GET_UPGRADE_URL":
        sendResponse({ url: PRO_PAYMENT_URL });
        break;
      default:
        sendResponse(null);
    }
  })();
  return true; // keep the message channel open for the async response
});
