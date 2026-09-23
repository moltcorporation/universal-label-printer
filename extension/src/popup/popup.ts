// Universal Label Printer — popup UI.
//
// Shows the current tier (Free: Amazon only / Pro: all platforms), lets the
// user link the email they used at Stripe checkout, and links to the Pro
// upgrade payment page.

interface Plan {
  pro: boolean;
  platforms: string[];
  email: string | null;
}

document.addEventListener("DOMContentLoaded", () => {
  const statusEl = document.getElementById("plan-status")!;
  const emailInput = document.getElementById("email") as HTMLInputElement;
  const saveBtn = document.getElementById("save-email")!;
  const msgEl = document.getElementById("email-msg")!;
  const upgradeEl = document.getElementById("upgrade") as HTMLAnchorElement;

  async function refresh(force = false) {
    statusEl.textContent = "Checking plan…";
    const plan: Plan = await chrome.runtime.sendMessage({
      type: "ULP_GET_PLAN",
      forceRefresh: force,
    });
    if (plan.email) emailInput.value = plan.email;
    if (plan.pro) {
      statusEl.textContent = `Pro — all ${plan.platforms.length} platforms enabled`;
      upgradeEl.style.display = "none";
    } else {
      statusEl.textContent = plan.email
        ? "Free — Amazon only. No active Pro subscription found for this email."
        : "Free — Amazon only.";
      upgradeEl.style.display = "";
    }
  }

  saveBtn.addEventListener("click", async () => {
    msgEl.textContent = "";
    const res = await chrome.runtime.sendMessage({
      type: "ULP_SET_EMAIL",
      email: emailInput.value,
    });
    if (!res?.ok) {
      msgEl.textContent = res?.error ?? "Could not save email.";
      return;
    }
    const plan: Plan = res.plan;
    msgEl.textContent = plan.pro
      ? "Pro subscription found — all platforms unlocked."
      : "Email saved. No active Pro subscription found for it yet.";
    await refresh();
  });

  chrome.runtime
    .sendMessage({ type: "ULP_GET_UPGRADE_URL" })
    .then((res) => {
      if (res?.url) upgradeEl.href = res.url;
    })
    .catch(() => {});

  refresh();
});
