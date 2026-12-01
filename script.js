document.documentElement.classList.add("js");

const menuToggle = document.querySelector(".menu-toggle");
const mobileMenu = document.querySelector(".mobile-menu");

function closeMenu() {
  if (!menuToggle || !mobileMenu) return;
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.setAttribute("aria-label", "Open menu");
  mobileMenu.classList.remove("open");
  document.body.classList.remove("menu-open");
}

if (menuToggle && mobileMenu) {
  menuToggle.addEventListener("click", () => {
    const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isOpen));
    menuToggle.setAttribute("aria-label", isOpen ? "Open menu" : "Close menu");
    mobileMenu.classList.toggle("open", !isOpen);
    document.body.classList.toggle("menu-open", !isOpen);
  });

  mobileMenu.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", closeMenu);
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 850) closeMenu();
  });
}

const revealElements = document.querySelectorAll(".reveal");

if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const revealObserver = new IntersectionObserver(
    (entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );

  revealElements.forEach((element, index) => {
    element.style.transitionDelay = `${Math.min(index % 4, 3) * 70}ms`;
    revealObserver.observe(element);
  });
} else {
  revealElements.forEach((element) => element.classList.add("is-visible"));
}

const contactForm = document.querySelector("#contact-form");

if (contactForm) {
  contactForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const emailInput = contactForm.querySelector('input[type="email"]');
    const successMessage = contactForm.querySelector(".form-success");

    if (!emailInput || !emailInput.checkValidity()) {
      emailInput?.focus();
      return;
    }

    contactForm.querySelector(".form-note").style.display = "none";
    successMessage?.classList.add("visible");
    emailInput.value = "";

    setTimeout(() => {
      contactForm.querySelector(".form-note").style.display = "block";
      successMessage?.classList.remove("visible");
    }, 5000);
  });
}

/* ------------------------------------------------------------------
   AllLink Bypass — multi-provider URL resolver (front-end controller)
   Resolution order:
   1) A same-origin server-side resolver at /api/resolve is used
      automatically when the deployment provides one
      (functions/api/resolve.js — Cloudflare Pages / Netlify).
   2) Otherwise the browser resolves the link directly, following
      ordinary HTTP redirects and reading publicly exposed destinations.
   No API keys or secrets are ever embedded in the page.
------------------------------------------------------------------ */

const bypassConfig = {
  // Override with a custom endpoint if your host exposes one, e.g.
  // window.ALLLINK_RESOLVER_ENDPOINT = "https://your-api.example.com/resolve";
  endpoint: window.ALLLINK_RESOLVER_ENDPOINT || "/api/resolve",
  timeoutMs: 15000,
  maxHops: 8
};

const bypassForm = document.querySelector("#bypass-form");
const bypassInput = document.querySelector("#bypass-url");
const bypassError = document.querySelector("#bypass-error");
const bypassLoading = document.querySelector("#bypass-loading");
const bypassLoadingText = document.querySelector("#bypass-loading-text");
const bypassSubmit = document.querySelector("#bypass-submit");
const bypassSubmitLabel = document.querySelector("#bypass-submit-label");
const bypassResult = document.querySelector("#bypass-result");
const bypassResultTitle = document.querySelector("#bypass-result-title");
const bypassResultUrl = document.querySelector("#bypass-result-url");
const bypassMeta = document.querySelector("#bypass-meta");
const bypassNote = document.querySelector("#bypass-note");
const bypassOpen = document.querySelector("#bypass-open");
const bypassCopy = document.querySelector("#bypass-copy");
const bypassCopyStatus = document.querySelector("#bypass-copy-status");
const bypassChainWrap = document.querySelector("#bypass-chain-wrap");
const bypassChain = document.querySelector("#bypass-chain");
const bypassProviderPill = document.querySelector("#bypass-provider-pill");

let bypassDestination = "";
let bypassRunning = false;

/* ---------- Provider registry (mirrors the server resolver) ---------- */

const PROVIDER_REGISTRY = [
  { id: "lootlabs", name: "LootLabs", test: (host) => /lootlabs/i.test(host) },
  { id: "linkvertise", name: "Linkvertise", test: (host) => /linkvertise/i.test(host) },
  { id: "linkdirect", name: "LinkDirect", test: (host) => /linkdirect/i.test(host) },
  { id: "workink", name: "Work.ink", test: (host) => /(^|\.)work\.ink$/i.test(host) },
  { id: "shrinkme", name: "ShrinkMe", test: (host) => /shrinkme/i.test(host) },
  { id: "ouo", name: "Ouo.io", test: (host) => /(^|\.)ouo\.io$/i.test(host) }
];

const GENERIC_SHORTENER_HOSTS = [
  "bit.ly",
  "bitly.com",
  "tinyurl.com",
  "shorturl.at",
  "tiny.cc",
  "rb.gy",
  "t.co",
  "ow.ly",
  "is.gd",
  "buff.ly",
  "rebrand.ly",
  "cutt.ly",
  "adf.ly",
  "bc.vc",
  "lnkd.in",
  "t.ly",
  "s.id",
  "shorturl.gg",
  "goo.gl",
  "youtu.be",
  "amzn.to",
  "eepurl.com",
  "soo.gd",
  "u.to",
  "gestyy.com",
  "exe.io",
  "za.gl",
  "0rz.tw",
  "dwz.cn",
  "clicky.me",
  "v.gd",
  "ity.im",
  "q.gs",
  "shorturl.com",
  "urlz.fr",
  "spoo.me"
];

const DESTINATION_PARAM_KEYS = [
  "url",
  "u",
  "target",
  "target_url",
  "targeturl",
  "dest",
  "destination",
  "redirect",
  "redirect_url",
  "redirecturl",
  "redirect_uri",
  "r",
  "to",
  "out",
  "forward",
  "go",
  "link",
  "link_to",
  "visit",
  "next",
  "landing",
  "final",
  "href",
  "original",
  "original_url",
  "campaign_url",
  "jump",
  "jumpurl"
];

const HUMAN_CHECK_RULES = [
  { pattern: /captcha|recaptcha|hcaptcha|turnstile|verify you are (a )?human/i, label: "a CAPTCHA or human check" },
  { pattern: /skip (the )?ads?|disable your ad ?blocker|ads? (can|should) be (hidden|disabled)/i, label: "an ad-skip page" },
  { pattern: /click (here )?to (continue|download|get|link)|continue to (the )?(link|destination|download)/i, label: "a click-to-continue page" },
  { pattern: /countdown|please wait \d+ seconds|get the link after/i, label: "a timed countdown page" },
  { pattern: /enable javascript|javascript is (disabled|required)|cookies? (are )?(required|disabled)/i, label: "a JavaScript or cookie requirement" },
  { pattern: /just a moment|checking your browser|attention required/i, label: "an anti-bot challenge" },
  { pattern: /sign in to continue|log ?in to continue|please (sign|log) in/i, label: "a sign-in page" },
  { pattern: /add credit card|credit card details|complete your purchase|checkout/i, label: "a payment step" },
  { pattern: /join (this|the) (server|community|group)|invite you to join|create (an )?account/i, label: "a community or account sign-up" }
];

/* ---------- URL validation (blocks SSRF-style internal targets) ---------- */

const BLOCKED_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "[::1]",
  "metadata.google.internal",
  "instance-data",
  "metadata"
]);

function isPrivateIPv4(host) {
  const parts = host.split(".");
  if (parts.length !== 4) return false;

  const octets = parts.map((part) => Number(part));
  if (octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) return true;

  const [a, b, c] = octets;

  if (a === 0) return true; // "this" network
  if (a === 10) return true; // private
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // private
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // protocol assignments / documentation
  if (a === 192 && b === 168) return true; // private
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
  if (a >= 224) return true; // multicast / reserved

  return false;
}

function isBlockedHost(hostname) {
  const host = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");

  if (!host) return true;
  if (BLOCKED_HOSTS.has(host)) return true;
  if (host.endsWith(".localhost")) return true;
  if (host.endsWith(".local")) return true;
  if (host.endsWith(".internal")) return true;
  if (host.endsWith(".home.arpa")) return true;
  if (host.endsWith(".lan")) return true;

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) && isPrivateIPv4(host)) return true;

  if (host.includes(":")) {
    if (host === "::" || host === "::1") return true;
    if (/^f[cd][0-9a-f]{2}:/.test(host)) return true; // unique local
    if (host.startsWith("fe80")) return true; // link-local
    if (host.startsWith("ff")) return true; // multicast
  }

  return false;
}

function validateBypassUrl(rawValue) {
  let parsed;

  try {
    parsed = new URL(rawValue);
  } catch (error) {
    return { ok: false, message: "Enter a complete link, including https:// at the beginning." };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, message: "Only secure HTTP and HTTPS links are supported." };
  }

  if (!parsed.hostname) {
    return { ok: false, message: "Enter a valid web address." };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, message: "Links that embed usernames or passwords are not supported." };
  }

  if (isBlockedHost(parsed.hostname)) {
    return {
      ok: false,
      message: "That address points to a private, loopback or internal network and cannot be resolved."
    };
  }

  return { ok: true, url: parsed.href, hostname: parsed.hostname };
}

/* ---------- Provider detection ---------- */

function detectProvider(hostname) {
  const host = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");

  for (const provider of PROVIDER_REGISTRY) {
    if (provider.test(host)) {
      return { id: provider.id, name: provider.name, kind: "provider", host };
    }
  }

  const generic = GENERIC_SHORTENER_HOSTS.find(
    (candidate) => host === candidate || host.endsWith(`.${candidate}`)
  );

  if (generic) {
    return { id: "generic", name: "Generic URL shortener", kind: "shortener", host };
  }

  return { id: "direct", name: "Direct URL", kind: "direct", host };
}

/* ---------- Human-verification detection ---------- */

function detectHumanCheck(text) {
  if (!text) return { hit: false, label: "" };

  for (const rule of HUMAN_CHECK_RULES) {
    if (rule.pattern.test(text)) return { hit: true, label: rule.label };
  }

  return { hit: false, label: "" };
}

/* ---------- Public destination extraction (browser fallback) ---------- */

function safeHttpUrl(value, base) {
  if (typeof value !== "string") return null;

  let candidate = value.trim().replace(/^["'`]|["'`]$/g, "");
  if (!candidate) return null;

  try {
    const resolved = new URL(candidate, base);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return null;
    if (isBlockedHost(resolved.hostname)) return null;
    return resolved.href;
  } catch (error) {
    return null;
  }
}

function decodeBase64Url(value) {
  if (typeof value !== "string" || value.length < 12) return null;

  const normalized = value.replace(/-/g, "+").replace(/_/g, "/").replace(/\s/g, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)) return null;

  try {
    const decoded = atob(normalized);
    if (!/^https?:\/\//i.test(decoded)) return null;
    return decoded;
  } catch (error) {
    return null;
  }
}

function extractDestinationFromParams(url) {
  let parsed;

  try {
    parsed = new URL(url);
  } catch (error) {
    return null;
  }

  const keys = DESTINATION_PARAM_KEYS.slice().sort((a, b) => a.length - b.length);

  for (const key of keys) {
    if (!parsed.searchParams.has(key)) continue;

    const raw = parsed.searchParams.get(key);
    if (!raw) continue;

    const direct = safeHttpUrl(raw, url);
    if (direct) return { url: direct, source: `public link parameter "${key}"` };

    const decoded = decodeBase64Url(raw);
    if (decoded) {
      const decodedUrl = safeHttpUrl(decoded, url);
      if (decodedUrl) return { url: decodedUrl, source: `base64 value in link parameter "${key}"` };
    }
  }

  return null;
}

function extractDestinationFromPath(url) {
  let parsed;

  try {
    parsed = new URL(url);
  } catch (error) {
    return null;
  }

  const segments = parsed.pathname.split("/").filter(Boolean).slice(-2);

  for (const segment of segments) {
    const decoded = decodeBase64Url(segment);
    if (!decoded) continue;

    const decodedUrl = safeHttpUrl(decoded, url);
    if (decodedUrl) return { url: decodedUrl, source: "base64-encoded link segment" };
  }

  return null;
}

function extractDestinationFromHtml(html, pageUrl) {
  if (!html) return null;

  const patterns = [
    /<meta[^>]+http-equiv=["']?refresh["']?[^>]*content=["']\s*\d+\s*;\s*url=([^"';]+)/i,
    /<meta[^>]+content=["']\s*\d+\s*;\s*url=([^"';]+)["'][^>]*http-equiv=["']?refresh/i,
    /(?:window\.)?location(?:\.href)?\s*=\s*["'](https?:\/\/[^"']+)["']/i,
    /location\.(?:replace|assign)\(\s*["'](https?:\/\/[^"']+)["']\s*\)/i,
    /(?:url|link|destination|dest|target|redirect|final_url|realurl)\s*[:=]\s*["'](https?:\/\/[^"']+)["']/i,
    /<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>(?:[^<]*?)(?:continue|get link|download|click here|here|open|go to|view)/i,
    /data-(?:href|url|link|redirect|destination)\s*=\s*["'](https?:\/\/[^"']+)["']/i,
    /open\(\s*["'](https?:\/\/[^"']+)["']\s*\)/i
  ];

  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (!match || !match[1]) continue;

    const resolved = safeHttpUrl(match[1], pageUrl);
    if (!resolved) continue;

    try {
      if (new URL(resolved).hostname === new URL(pageUrl).hostname) continue;
    } catch (error) {
      continue;
    }

    return { url: resolved, source: "destination published in the landing page" };
  }

  return null;
}

/* ---------- Resolvers ---------- */

function buildChain(originalUrl, finalUrl, extraSteps) {
  const chain = [];

  if (Array.isArray(extraSteps)) {
    extraSteps.forEach((step) => {
      if (step && !chain.includes(step)) chain.push(step);
    });
  }

  if (!chain.length) chain.push(originalUrl);
  if (finalUrl && !chain.includes(finalUrl)) chain.push(finalUrl);

  return chain;
}

async function resolveViaServer(url) {
  if (!bypassConfig.endpoint) throw new Error("no-endpoint");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), bypassConfig.timeoutMs);

  try {
    const response = await fetch(bypassConfig.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
      credentials: "omit",
      signal: controller.signal
    });

    const contentType = response.headers.get("content-type") || "";

    if (!response.ok) {
      let message = "That link could not be resolved.";

      if (contentType.includes("application/json")) {
        const payload = await response.json().catch(() => null);
        if (payload && typeof payload.error === "string") message = payload.error;
      }

      const serverError = new Error(message);
      serverError.code = payload?.code || "server-error";
      throw serverError;
    }

    if (!contentType.includes("application/json")) throw new Error("endpoint-error");

    const data = await response.json();
    if (!data || data.ok === false) throw new Error(data?.error || "endpoint-error");

    return {
      provider: data.provider || null,
      finalUrl: typeof data.finalUrl === "string" ? data.finalUrl : "",
      destinationType: typeof data.destinationType === "string" ? data.destinationType : "unverified",
      destinationSource: typeof data.destinationSource === "string" ? data.destinationSource : "",
      chain: Array.isArray(data.chain) ? data.chain.filter((step) => typeof step === "string") : [],
      status: typeof data.status === "number" ? data.status : null,
      hops: typeof data.hops === "number" ? data.hops : 0,
      needsHuman: Boolean(data.needsHuman),
      humanLabel: typeof data.humanLabel === "string" ? data.humanLabel : "",
      notes: Array.isArray(data.notes) ? data.notes.filter((note) => typeof note === "string") : [],
      body: typeof data.body === "string" ? data.body : "",
      source: "server"
    };
  } finally {
    clearTimeout(timer);
  }
}

async function resolveInBrowser(url, provider) {
  let corsUnavailable = false;
  let response = null;

  try {
    response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      mode: "cors",
      credentials: "omit",
      referrerPolicy: "no-referrer"
    });

    if (!response || response.type === "opaque" || response.type === "opaqueredirect" || response.status === 0) {
      corsUnavailable = true;
    }
  } catch (error) {
    corsUnavailable = true;
  }

  if (!corsUnavailable && response) {
    let text = "";
    try {
      text = await response.text();
    } catch (error) {
      text = "";
    }

    const finalUrl = response.url || url;
    const htmlDestination = extractDestinationFromHtml(text, finalUrl);
    const paramDestination = extractDestinationFromParams(url);
    const pathDestination = extractDestinationFromPath(url);
    const humanCheck = detectHumanCheck(text);

    let destinationType = "direct";
    let destination = finalUrl;
    let destinationSource = "the address responded directly";

    if (finalUrl !== url) {
      destinationType = "confirmed-redirect";
      destination = finalUrl;
      destinationSource = "HTTP redirect chain";
    } else if (htmlDestination) {
      destinationType = "declared";
      destination = htmlDestination.url;
      destinationSource = htmlDestination.source;
    } else if (paramDestination) {
      destinationType = "declared";
      destination = paramDestination.url;
      destinationSource = paramDestination.source;
    } else if (pathDestination) {
      destinationType = "declared";
      destination = pathDestination.url;
      destinationSource = pathDestination.source;
    }

    const notes = [];
    if (destinationType === "declared") {
      notes.push(
        "This destination is published in the provider's public link or landing page. It was not confirmed by a redirect response, so verify it before use."
      );
    }
    if (humanCheck.hit) {
      notes.push(
        `${provider.name} returned a landing page that requires ${humanCheck.label}. CAPTCHAs, logins, payments, ads and other human checks are never bypassed, so the destination cannot be confirmed automatically.`
      );
    }

    return {
      provider,
      finalUrl: destination,
      destinationType,
      destinationSource,
      chain: buildChain(url, destination),
      status: response.status,
      hops: 0,
      needsHuman: humanCheck.hit,
      humanLabel: humanCheck.label,
      notes,
      body: text.slice(0, 200000),
      source: "browser"
    };
  }

  // Cross-origin fallback: the browser still performs the request and
  // follows ordinary redirects, and exposes the final URL on the response.
  try {
    const opaqueResponse = await fetch(url, {
      method: "GET",
      redirect: "follow",
      mode: "no-cors",
      credentials: "omit",
      referrerPolicy: "no-referrer"
    });

    const finalUrl = opaqueResponse.url || url;
    const paramDestination = extractDestinationFromParams(url);
    const pathDestination = extractDestinationFromPath(url);

    let destinationType = finalUrl !== url ? "confirmed-redirect" : "direct";
    let destination = finalUrl;
    let destinationSource = finalUrl !== url ? "HTTP redirect chain" : "the address responded directly";

    if (destinationType === "direct") {
      if (paramDestination) {
        destinationType = "declared";
        destination = paramDestination.url;
        destinationSource = paramDestination.source;
      } else if (pathDestination) {
        destinationType = "declared";
        destination = pathDestination.url;
        destinationSource = pathDestination.source;
      }
    }

    const notes = [];
    if (destinationType === "declared") {
      notes.push(
        "This destination is published in the provider's public link. It was not confirmed by a redirect response, so verify it before use."
      );
    }

    return {
      provider,
      finalUrl: destination,
      destinationType,
      destinationSource,
      chain: buildChain(url, destination),
      status: null,
      hops: 0,
      needsHuman: false,
      humanLabel: "",
      notes,
      body: "",
      source: "browser"
    };
  } catch (error) {
    const message = String(error && error.message ? error.message : error).toLowerCase();

    if (message.includes("redirect")) {
      const loopError = new Error("This link loops through redirects and could not be resolved.");
      loopError.code = "redirect-loop";
      throw loopError;
    }

    const networkError = new Error(
      "We could not reach that link. Check the address and your connection, then try again."
    );
    networkError.code = "network";
    throw networkError;
  }
}

/* ---------- UI state helpers ---------- */

function showBypassError(message) {
  bypassError.textContent = message;
  bypassError.classList.add("visible");
  bypassInput.classList.add("invalid");
  bypassInput.setAttribute("aria-invalid", "true");
}

function clearBypassState() {
  bypassError.textContent = "";
  bypassError.classList.remove("visible");
  bypassInput.classList.remove("invalid");
  bypassInput.removeAttribute("aria-invalid");
  bypassCopyStatus.classList.remove("visible");
}

function setBypassLoading(isLoading, message) {
  bypassRunning = isLoading;
  bypassLoading.classList.toggle("visible", isLoading);
  bypassSubmit.classList.toggle("loading", isLoading);
  bypassSubmit.disabled = isLoading;
  bypassSubmitLabel.textContent = isLoading ? "Resolving…" : "Bypass link";
  if (message) bypassLoadingText.textContent = message;
}

function addBadge(text, strong) {
  const badge = document.createElement("span");
  badge.textContent = text;
  if (strong) badge.classList.add("bypass-badge-strong");
  bypassMeta.appendChild(badge);
}

function renderChain(chain) {
  bypassChain.innerHTML = "";

  if (!chain || chain.length < 2) {
    bypassChainWrap.hidden = true;
    return;
  }

  chain.forEach((step, index) => {
    const item = document.createElement("li");
    const number = document.createElement("span");
    const link = document.createElement("a");

    number.textContent = String(index + 1);
    link.href = step;
    link.textContent = step;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.style.wordBreak = "break-all";

    item.appendChild(number);
    item.appendChild(link);
    bypassChain.appendChild(item);
  });

  bypassChainWrap.hidden = false;
}

const DESTINATION_TYPE_BADGE = {
  "confirmed-redirect": "Verified by redirect",
  declared: "Declared by provider",
  direct: "Direct destination",
  unverified: "Not verified"
};

function renderOutcome(outcome) {
  const provider = outcome.provider || { name: "Link", kind: "direct" };
  const finalUrl = outcome.finalUrl;
  const type = outcome.destinationType || "unverified";
  const redirected = outcome.chain.length > 1;

  bypassDestination = finalUrl;
  bypassResultUrl.href = finalUrl;
  bypassResultUrl.textContent = finalUrl;
  bypassOpen.href = finalUrl;

  bypassMeta.innerHTML = "";

  if (bypassProviderPill) {
    bypassProviderPill.hidden = false;
    bypassProviderPill.textContent = `Provider: ${provider.name}`;
  }

  if (outcome.needsHuman) {
    bypassResultTitle.textContent = "Needs manual action";
    bypassResult.classList.add("is-warning");
    addBadge(`Requires ${outcome.humanLabel || "human verification"}`, true);
    addBadge(DESTINATION_TYPE_BADGE[type] || "Not verified");
    bypassNote.textContent = `${provider.name} shows a landing page that requires ${outcome.humanLabel || "human interaction"}. CAPTCHAs, logins, payments, advertisements and other mandatory checks are never bypassed, so the destination below is not confirmed.`;
  } else if (type === "confirmed-redirect") {
    bypassResultTitle.textContent = "Destination confirmed";
    bypassResult.classList.remove("is-warning");
    addBadge(outcome.status ? `HTTP ${outcome.status}` : "Resolved");
    addBadge(`${outcome.chain.length - 1} redirect${outcome.chain.length - 1 === 1 ? "" : "s"} followed`);
    addBadge(DESTINATION_TYPE_BADGE[type]);
    bypassNote.textContent = `${provider.name} redirected to the address below after ${
      outcome.chain.length - 1
    } hop${outcome.chain.length - 1 === 1 ? "" : "s"}. The destination was confirmed by the server's own response.`;
  } else if (type === "declared") {
    bypassResultTitle.textContent = "Destination declared by provider";
    bypassResult.classList.add("is-warning");
    addBadge(DESTINATION_TYPE_BADGE[type], true);
    addBadge(provider.name);
    bypassNote.textContent = `${provider.name} publishes this destination in ${
      outcome.destinationSource || "its public link"
    }. It was not confirmed by a redirect response, so check it before you use it.`;
  } else if (type === "direct") {
    bypassResultTitle.textContent = "Direct destination";
    bypassResult.classList.remove("is-warning");
    addBadge(outcome.status ? `HTTP ${outcome.status}` : "Direct response");
    addBadge(provider.name);
    bypassNote.textContent = `This address responded directly — ${provider.name} did not redirect anywhere else, so the destination is the link you entered.`;
  } else {
    bypassResultTitle.textContent = "Destination not verified";
    bypassResult.classList.add("is-warning");
    addBadge("No destination found", true);
    addBadge(provider.name);
    bypassNote.textContent = `${provider.name} returned a page without a publicly readable destination. Nothing is shown as a result because nothing could be verified — open the link to continue manually.`;
  }

  if (Array.isArray(outcome.notes) && outcome.notes.length) {
    bypassNote.textContent = `${bypassNote.textContent} ${outcome.notes.join(" ")}`;
  }

  renderChain(outcome.chain);
  bypassResult.classList.add("visible");
  bypassResult.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

async function runBypass(rawValue) {
  const validation = validateBypassUrl(rawValue);

  if (!validation.ok) {
    showBypassError(validation.message);
    bypassInput.focus();
    return;
  }

  const provider = detectProvider(validation.hostname);

  clearBypassState();
  bypassResult.classList.remove("visible", "is-warning");
  setBypassLoading(true, `Resolving ${provider.name} link — following redirects…`);

  try {
    let outcome = null;

    try {
      outcome = await resolveViaServer(validation.url);
    } catch (endpointError) {
      if (endpointError && endpointError.code && endpointError.code !== "server-error") {
        // A real server-side rejection (invalid URL, blocked host, loop,
        // timeout) — surface it instead of silently retrying in the browser.
        if (
          endpointError.code === "invalid_url" ||
          endpointError.code === "blocked_host" ||
          endpointError.code === "redirect_loop" ||
          endpointError.code === "timeout"
        ) {
          showBypassError(endpointError.message);
          return;
        }
      }

      outcome = await resolveInBrowser(validation.url, provider);
    }

    if (!outcome || !outcome.finalUrl || outcome.finalUrl === "about:blank") {
      throw new Error("empty-result");
    }

    if (outcome.finalUrl !== validation.url && outcome.destinationType !== "direct") {
      const finalValidation = validateBypassUrl(outcome.finalUrl);
      if (!finalValidation.ok) {
        showBypassError(finalValidation.message);
        return;
      }
    }

    if (!outcome.provider) outcome.provider = provider;

    renderOutcome(outcome);
  } catch (error) {
    if (error && error.name === "AbortError") {
      showBypassError("That link took too long to respond. Try again in a moment.");
    } else if (error && error.code === "redirect-loop") {
      showBypassError(error.message);
    } else if (error && error.code === "network") {
      showBypassError(error.message);
    } else if (error && error.message === "empty-result") {
      showBypassError("That link did not return a destination we could read. Try another link.");
    } else {
      showBypassError("Something went wrong while resolving that link. Please try again.");
    }
  } finally {
    setBypassLoading(false);
  }
}

if (bypassForm && bypassInput) {
  bypassInput.addEventListener("input", clearBypassState);

  bypassForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (bypassRunning) return;

    const rawValue = bypassInput.value.trim();

    if (!rawValue) {
      showBypassError("Paste a link first, then press Bypass link.");
      bypassInput.focus();
      return;
    }

    runBypass(rawValue);
  });
}

if (bypassCopy) {
  bypassCopy.addEventListener("click", async () => {
    if (!bypassDestination) return;

    try {
      await navigator.clipboard.writeText(bypassDestination);
    } catch (error) {
      const temporaryInput = document.createElement("textarea");
      temporaryInput.value = bypassDestination;
      temporaryInput.setAttribute("readonly", "");
      temporaryInput.style.position = "fixed";
      temporaryInput.style.opacity = "0";
      document.body.appendChild(temporaryInput);
      temporaryInput.select();
      document.execCommand("copy");
      temporaryInput.remove();
    }

    bypassCopyStatus.classList.add("visible");
    setTimeout(() => bypassCopyStatus.classList.remove("visible"), 2500);
  });
}
