// Universal Label Printer — content script, injected on shipping/carrier pages.
//
// Asks the background service worker which platforms are enabled for the
// current tier BEFORE activating any platform-specific label parsing.
// Free tier → Amazon only. Pro tier → all supported platforms.

interface Plan {
  pro: boolean;
  platforms: string[];
  email: string | null;
}

async function getPlan(): Promise<Plan> {
  try {
    const plan = await chrome.runtime.sendMessage({ type: "ULP_GET_PLAN" });
    if (plan && Array.isArray(plan.platforms)) return plan;
  } catch (err) {
    console.warn("[ULP] could not reach background worker:", err);
  }
  return { pro: false, platforms: ["amazon"], email: null }; // fail closed: free tier
}

function detectPlatform(url: string): string | null {
  const host = new URL(url).hostname.toLowerCase();
  if (host.includes("amazon.")) return "amazon";
  if (host.includes("ebay.")) return "ebay";
  if (host.includes("etsy.")) return "etsy";
  if (host.includes("whatnot.")) return "whatnot";
  if (host.includes("shopify.")) return "shopify";
  if (host.includes("ups.")) return "ups";
  if (host.includes("fedex.")) return "fedex";
  if (host.includes("usps.")) return "usps";
  return null;
}

(async () => {
  const plan = await getPlan();
  const platform = detectPlatform(location.href);
  if (!platform) return; // not a shipping page we handle

  if (!plan.platforms.includes(platform)) {
    console.log(
      `[ULP] ${platform} is a Pro feature — upgrade to enable multi-platform printing`
    );
    return;
  }

  console.log(`[ULP] active on ${platform} (${plan.pro ? "Pro" : "Free"} tier)`);
  // TODO: platform-specific label parsing goes here.
})();
