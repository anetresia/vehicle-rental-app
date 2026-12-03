import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";

const base = "/vehicle-rental-app";
const live = process.argv.includes("--live-read-only");
const capture = !process.argv.includes("--no-screenshots");
const assetTypes = {
  ".css": "text/css", ".js": "text/javascript", ".html": "text/html",
  ".woff2": "font/woff2", ".jpg": "image/jpeg", ".svg": "image/svg+xml",
};
const pages = { dashboard: "/admin", fleet: "/admin/vehicles", bookings: "/admin/bookings", customers: "/admin/customers" };
const screenshots = "../../artifacts/phase3d";
const widths = [320, 375, 390, 768, 1024, 1440];
const at = (width) => width < 769 ? "mobile" : "desktop";
const requests = [];
let fleet = Array.from({ length: 13 }, (_, i) => ({
  id: 13 - i, name: ["Mercedes-Benz E-Class", "Audi A6", "BMW 5 Series", "Volvo XC60"][i % 4] + (i === 12 ? " Reserve" : ""),
  brand: "DriveEase", model: "Touring", category: "Sedan", color: "Ivory",
  registration_number: "CAB " + (1040 + i), manufacturing_year: 2024, seats: 5,
  price_per_day: (14500 + i * 500).toFixed(2), transmission: "automatic", fuel_type: "hybrid",
  status: i === 2 ? "maintenance" : "available", is_available: i !== 1 && i !== 2,
}));
const customers = [
  { id: 31, full_name: "Anjali Perera", email: "anjali@example.test", phone: "+94 77 555 0101", role: "customer", is_active: true },
  { id: 32, full_name: "Nimal Silva", email: "nimal@example.test", phone: "+94 77 555 0102", role: "customer", is_active: false },
  { id: 33, full_name: "Maya Fernando", email: "maya@example.test", role: "customer", is_active: true },
];
const bookings = ["pending", "pending", "confirmed", "active", "completed", "cancelled"].map((status, i) => ({
  id: 82 - i, customer_id: customers[i % 3].id, vehicle_id: fleet[i].id,
  customer: customers[i % 3], vehicle: fleet[i], status, confirmation_expired: i === 1,
  start_date: i === 1 ? "2000-04-12T09:00:00" : "2099-04-12T09:00:00",
  end_date: "2099-04-15T09:00:00", created_at: "2099-04-01T10:00:00",
  price_per_day: "14500.00", total_amount: "43500.00", number_of_days: 3,
}));
const token = (role, offset = 1200) => "a." + Buffer.from(JSON.stringify({
  exp: Math.floor(Date.now() / 1000) + offset, role,
})).toString("base64") + ".b";
const admin = token("admin");
const revokedAdmin = token("admin", 1800);
const customer = token("customer");
let rejectVehicle = true;
const paginate = (items, params) => {
  const page = Number(params.get("page") ?? 1);
  const size = Number(params.get("page_size") ?? 12);
  return { items: items.slice((page - 1) * size, page * size), total: items.length, page, page_size: size, total_pages: Math.ceil(items.length / size) };
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const { pathname: path, searchParams: params } = url;
  if (!path.startsWith("/api/")) {
    const asset = path.startsWith(base + "/assets/") || path === base + "/driveease-favicon.svg";
    const key = asset ? path.slice(base.length + 1) : "index.html";
    try {
      const data = readFileSync(join("dist", key));
      // Redirect the fixed production API origin only in the test server's response.
      const body = !live && key.endsWith(".js") ? data.toString().replaceAll("http://127.0.0.1:8000/api", "/api") : data;
      res.writeHead(200, { "Content-Type": assetTypes[extname(key)] ?? "application/octet-stream" }).end(body);
    } catch {
      res.writeHead(404).end();
    }
    return;
  }

  if (live) return res.writeHead(404).end();
  const reply = (status, data) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(data));
  const method = req.method;
  requests.push({ method, path, params: Object.fromEntries(params) });
  const staffOnly = path.includes("/admin") || path.startsWith("/api/dashboard/") || path.startsWith("/api/users/customers") ||
    (path.startsWith("/api/vehicles") && method !== "GET");
  if (staffOnly && req.headers.authorization !== "Bearer " + admin) {
    reply(!req.headers.authorization || req.headers.authorization === "Bearer " + revokedAdmin ? 401 : 403,
      { detail: "Admin access required" });
    return;
  }
  if (path === "/api/dashboard/stats") return reply(200, {
    total_vehicles: fleet.length, available_vehicles: fleet.filter(v => v.is_available).length,
    total_bookings: bookings.length, total_customers: customers.length, pending_bookings: 2,
    confirmed_bookings: 1, active_bookings: 1, completed_bookings: 1, cancelled_bookings: 1,
    completed_rental_value: "43500.00", total_revenue: "999.00",
  });
  if (method === "GET" && (path === "/api/vehicles/admin" || path === "/api/vehicles")) {
    const query = (params.get("search") ?? "").toLowerCase();
    const status = params.get("vehicle_status");
    const items = fleet.filter(v => (!status || v.status === status) &&
      [v.name, v.registration_number].some(value => value.toLowerCase().includes(query)));
    if (params.get("sort") === "price_asc") items.sort((a, b) => a.price_per_day - b.price_per_day);
    return reply(200, params.has("page") || params.has("page_size") ? paginate(items, params) : items);
  }
  if (method === "GET" && path === "/api/bookings/admin/all") {
    return reply(200, paginate(bookings.filter(b => !params.get("booking_status") || b.status === params.get("booking_status")), params));
  }
  if (method === "GET" && path === "/api/users/customers") {
    return reply(200, paginate(customers.filter(c => !params.get("active") || String(c.is_active) === params.get("active")), params));
  }
  const id = Number(path.match(/\/(\d+)(?:\/|$)/)?.[1]);
  const vehicle = fleet.find(v => v.id === id);
  const booking = bookings.find(b => b.id === id);
  const account = customers.find(c => c.id === id);
  if (method === "GET" && path.startsWith("/api/bookings/admin/") && booking) return reply(200, booking);
  if (method === "GET" && path.startsWith("/api/users/customers/") && account) return reply(200, account);
  if (method === "GET" && path.startsWith("/api/vehicles/") && vehicle) return reply(200, vehicle);
  if (method === "POST" && path === "/api/vehicles") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const record = JSON.parse(body);
    if (rejectVehicle) {
      rejectVehicle = false;
      return reply(422, { detail: [
        { loc: ["body", "registration_number"], msg: "Fixture registration needs review" },
        { loc: ["body", "color"], msg: "Fixture colour needs review" },
      ] });
    }
    fleet.unshift({ ...record, id: 25 });
    return reply(201, fleet[0]);
  }
  if (vehicle && method === "PATCH" && path.startsWith("/api/vehicles/")) {
    if (path.endsWith("/deactivate")) {
      if (vehicle.id === 13) return reply(409, { detail: "This vehicle has an upcoming confirmed reservation or an active rental." });
      Object.assign(vehicle, { status: "inactive", is_available: false });
    } else {
      let body = "";
      for await (const chunk of req) body += chunk;
      Object.assign(vehicle, JSON.parse(body));
    }
    return reply(200, vehicle);
  }
  if (vehicle && method === "DELETE") {
    if (vehicle.id === 13) return reply(409, { detail: "Vehicle has booking history. Deactivate it instead." });
    fleet = fleet.filter(v => v.id !== id);
    return reply(204);
  }
  if (booking && method === "PATCH" && path.endsWith("/status")) {
    if (booking.confirmation_expired && params.get("booking_status") === "confirmed") return reply(409, { detail: "Pickup has already passed." });
    booking.status = params.get("booking_status");
    return reply(200, booking);
  }
  if (account && method === "PATCH") {
    account.is_active = !path.endsWith("/deactivate");
    return reply(200, account);
  }
  return reply(404, { detail: "Fixture endpoint not found" });
});

const profile = mkdtempSync(join(tmpdir(), "driveease-phase3d-edge-"));
let edge;
let socket;
let stage = "server start";
try {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(live ? 5173 : 0, "127.0.0.1", resolve);
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  stage = "headless Edge";
  edge = spawn(process.env.RENTAL_TEST_EDGE ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    ["--headless=new", "--disable-gpu", "--disable-background-networking", "--no-first-run", "--remote-debugging-port=0",
      "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
  const debuggerUrl = await new Promise((resolve, reject) => {
    let diagnostic = "";
    const timer = setTimeout(() => complete(Error("Edge DevTools unavailable. " + diagnostic.trim())), 35000);
    const poll = setInterval(() => {
      try {
        const [port, endpoint] = readFileSync(join(profile, "DevToolsActivePort"), "utf8").trim().split(/\r?\n/);
        if (port && endpoint) complete(null, "ws://127.0.0.1:" + port + endpoint);
      } catch (error) {
        if (error.code !== "ENOENT") complete(error);
      }
    }, 200);
    function complete(error, url) {
      clearTimeout(timer);
      clearInterval(poll);
      if (error) reject(error);
      else resolve(url);
    }
    edge.once("error", complete);
    edge.once("exit", (code) => complete(Error("Edge exited: " + code)));
    edge.stderr.on("data", (buffer) => {
      diagnostic = (diagnostic + String(buffer)).slice(-1000);
      const match = diagnostic.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) complete(null, match[1]);
    });
  });
  const targets = await (await fetch(`http://127.0.0.1:${new URL(debuggerUrl).port}/json/list`)).json();
  socket = new WebSocket(targets.find(target => target.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let sequence = 0;
  const pending = new Map();
  const runtimeErrors = [];
  const responses = [];
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === "Network.responseReceived") responses.push(message.params.response);
    if (message.method === "Runtime.exceptionThrown") runtimeErrors.push(message.params.exceptionDetails.exception?.description);
    if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
      runtimeErrors.push(message.params.args.map(arg => arg.value ?? arg.description).join(" "));
    }
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.error) request.reject(Error(message.error.message));
    else request.resolve(message.result);
  });
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  await call("Runtime.enable");
  await call("Page.enable");
  await call("Network.enable");
  if (live) await call("Network.setBlockedURLs", { urls: ["*/api/auth/login", "*/api/auth/register"] });
  const read = async expression => {
    const result = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description ?? expression);
    return result.result.value;
  };
  const wait = async expression => {
    const deadline = Date.now() + 7000;
    while (Date.now() < deadline) {
      try {
        if (await read(expression)) return;
      } catch (error) {
        if (!error.message.includes("context")) throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 65));
    }
    throw Error("Timed out: " + expression);
  };
  const seen = text => `document.body?.innerText.includes(${JSON.stringify(text)})`;
  const go = async (path, text, expectedPath = path) => {
    await call("Page.navigate", { url: origin + base + path });
    if (text) await wait(`location.pathname === ${JSON.stringify(base + expectedPath)} && ${seen(text)}`);
  };
  const resize = width => call("Emulation.setDeviceMetricsOverride", {
    width, height: width < 769 ? 844 : 1000, deviceScaleFactor: 1, mobile: false,
  });
  const click = selector => read(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const button = (label, scope = "body") => read(`[...document.querySelectorAll(${JSON.stringify(scope + " button")})].find(e => e.textContent.trim() === ${JSON.stringify(label)}).click()`);
  const input = (selector, value, select = false) => read(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    Object.getOwnPropertyDescriptor(${select ? "HTMLSelectElement" : "HTMLInputElement"}.prototype, "value").set.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event(${JSON.stringify(select ? "change" : "input")}, {bubbles: true}));
  })()`);
  const key = async (name, code) => {
    await call("Input.dispatchKeyEvent", { type: "keyDown", key: name, code: name, windowsVirtualKeyCode: code, ...(name === "Enter" ? { text: "\r" } : {}) });
    await call("Input.dispatchKeyEvent", { type: "keyUp", key: name, code: name, windowsVirtualKeyCode: code });
  };
  const screenshot = async (name, full = false) => {
    if (!capture) return;
    await read("document.fonts.ready.then(() => Promise.allSettled(document.getAnimations().map(a => a.finished))).then(() => true)");
    const metrics = full ? await call("Page.getLayoutMetrics") : null;
    const size = metrics?.cssContentSize;
    const { data } = await call("Page.captureScreenshot", {
      format: "png", ...(size ? { captureBeyondViewport: true, clip: { x: 0, y: 0, width: size.width, height: size.height, scale: 1 } } : {}),
    });
    writeFileSync(join(screenshots, name + ".png"), Buffer.from(data, "base64"));
  };
  const setSession = (role, value) => read(`localStorage.setItem("token", ${JSON.stringify(value)});
    localStorage.setItem("role", ${JSON.stringify(role)}); localStorage.setItem("userName", "Alex Morgan");`);

  if (process.argv.includes("--logout-only")) {
    stage = "shared sign-out dialog";
    const modal = "#signout-dialog";
    const signOut = 'button[aria-controls="signout-dialog"]';
    const isOpen = 'document.querySelector("#signout-dialog").open';
    const verifyOpen = async () => {
      await wait(isOpen);
      assert.equal(await read("document.activeElement.textContent"), "Cancel");
      assert.ok(await read(seen("Are you sure you want to sign out of your DriveEase account?")));
    };
    const verifyCancel = async (path, value) => {
      await wait("!(" + isOpen + ")");
      assert.equal(await read("location.pathname"), base + path);
      assert.equal(await read('localStorage.getItem("token")'), value);
      assert.equal(await read('document.activeElement.getAttribute("aria-controls")'), "signout-dialog");
    };
    const verifySignedOut = async () => {
      await wait(`location.pathname === "${base}/login" && ${seen("Welcome back")}`);
      assert.ok(await read('["token", "role", "userName"].every(key => localStorage.getItem(key) === null)'));
      assert.equal(await read(isOpen), false);
    };
    await resize(1440);
    await go("/login", "Welcome back");
    await setSession("admin", admin);
    await go("/admin", "Completed Rental Value");
    await click("aside " + signOut);
    await verifyOpen();
    await key("Tab", 9);
    assert.equal(await read("document.activeElement.textContent"), "Sign out");
    await key("Escape", 27);
    await verifyCancel("/admin", admin);
    await click("aside " + signOut);
    await read(`(() => {
      const confirm = document.querySelector("#signout-dialog button:last-child");
      confirm.click();
      confirm.click();
    })()`);
    await verifySignedOut();

    await resize(390);
    await setSession("admin", admin);
    await go("/admin", "Completed Rental Value");
    await click(".da-mobile-menu");
    await click(".da-drawer " + signOut);
    await verifyOpen();
    await button("Cancel", modal);
    await verifyCancel("/admin", admin);
    assert.ok(await read('document.querySelector(".da-drawer").open'));
    await click(".da-drawer " + signOut);
    await button("Sign out", modal);
    await verifySignedOut();

    await setSession("customer", customer);
    await go("/", "Explore the fleet");
    await click(".de-nav-account " + signOut);
    await verifyOpen();
    await button("Cancel", modal);
    await verifyCancel("/", customer);
    await resize(320);
    await call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await go("/vehicles", "Find your next drive");
    await click(".dc-nav-links " + signOut);
    await verifyOpen();
    assert.ok(await read(`(() => {
      const d = document.querySelector("#signout-dialog");
      const box = d.getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth &&
        getComputedStyle(d).animationName === "none" &&
        getComputedStyle(d, "::backdrop").animationName === "none";
    })()`));
    await button("Cancel", modal);
    await verifyCancel("/vehicles", customer);
    await click(".dc-nav-links " + signOut);
    await button("Sign out", modal);
    await verifySignedOut();

    await setSession("admin", token("admin", -120));
    await go("/admin", "Welcome back", "/login");
    await verifySignedOut();
    await setSession("admin", revokedAdmin);
    await go("/admin", "Welcome back", "/login");
    await verifySignedOut();
    assert.deepEqual(runtimeErrors, []);
    console.log("Shared sign-out passed for desktop and mobile admin, landing and mobile customer, cancellation, session clearing, focus, Escape, reduced motion, and automatic expiration.");
  } else if (live) {
    stage = "live read-only public and authentication screens";
    await call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    for (const width of [320, 390, 1440]) {
      await resize(width);
      await go("/", "Explore the fleet");
      await wait('document.querySelector(".de-hero-image img")?.naturalWidth > 0');
      assert.ok(await read('document.getElementById("how-it-works") !== null'));
      assert.equal(await read("getComputedStyle(document.documentElement).scrollBehavior"), "auto");
      assert.ok(await read("document.documentElement.scrollWidth <= innerWidth + 1"));
      await click('.de-hero a[href$="/vehicles"]');
      await wait(seen("Find your next drive"));
      await wait(`!document.querySelector(".dc-results")?.textContent.includes("Loading vehicles") && !!document.querySelector(".dc-results")`);
      assert.ok(await read("document.querySelector('.dc-results').textContent.includes('found')"));
      assert.ok(await read("document.documentElement.scrollWidth <= innerWidth + 1"));
      await go("/login", "Welcome back");
      assert.ok(await read("document.documentElement.scrollWidth <= innerWidth + 1"));
      await key("Tab", 9);
      assert.ok(await read('document.activeElement.matches(":focus-visible")'));
      await go("/register", "Create an account");
      assert.ok(await read("document.documentElement.scrollWidth <= innerWidth + 1"));
    }
    await go("/my-bookings", "Welcome back", "/login");
    await go("/profile", "Welcome back", "/login");
    await go("/admin", "Welcome back", "/login");
    assert.ok(responses.some(({ url, status }) => url.startsWith("http://127.0.0.1:8000/api/vehicles") && status === 200));
    assert.deepEqual(responses.filter(({ url, status }) => url.startsWith(origin) && status >= 400), []);
    assert.deepEqual(runtimeErrors, []);
    console.log("Live read-only Edge check passed: landing, responsive catalog, login and registration, guest redirects, focus, reduced motion, API 200 and local assets.");
  } else {
    stage = "route permissions";
    await go("/admin", "Sign in", "/login");
    assert.equal(await read("location.pathname"), base + "/login");
    await setSession("customer", customer);
    await go("/admin/vehicles");
    await wait(`location.pathname === "${base}/home"`);
    assert.equal(requests.filter(r => r.path === "/api/vehicles/admin").length, 0);
    await setSession("admin", token("admin", -120));
    await go("/admin", "Sign in", "/login");
    assert.equal(await read("location.pathname"), base + "/login");
    await setSession("admin", admin);

    stage = "responsive screens and screenshots";
    if (capture) mkdirSync(screenshots, { recursive: true });
    const headings = { dashboard: "Completed Rental Value", fleet: "Mercedes-Benz E-Class", bookings: "Anjali Perera", customers: "Nimal Silva" };
    for (const width of widths) {
      await resize(width);
      for (const [name, path] of Object.entries(pages)) {
        await go(path, headings[name]);
        assert.equal(await read("innerWidth"), width);
        assert.ok(await read("document.documentElement.scrollWidth <= innerWidth + 1"), name + " document overflow at " + width);
        assert.equal(await read("getComputedStyle(document.querySelector('aside.da-sidebar')).display === 'none'"), width < 769);
        if (name !== "dashboard") {
          assert.ok(await read("document.querySelector('.da-table-region').tabIndex === 0"));
          if (width < 769) assert.ok(await read(`(() => {
            const table = document.querySelector(".da-table-region");
            table.scrollLeft = 60;
            const scrolls = table.scrollLeft > 0;
            table.scrollLeft = 0;
            return scrolls;
          })()`), name + " table scrolling at " + width);
        }
        if (width === 390 || width === 1440) await screenshot(name + "-" + width, width === 390 && name === "dashboard");
      }
    }
    await go(pages.dashboard, "LKR 43,500.00");
    assert.equal(await read(seen("LKR 999.00")), false);
    assert.ok(await read("document.querySelector('h1') && getComputedStyle(document.querySelector('h1')).fontFamily.includes('DriveEase Barlow')"));
    console.log("Four admin screens verified at", widths.join(", "), "px");

    stage = "mobile drawer keyboard and reduced motion";
    await resize(390);
    await go(pages.dashboard, "Completed Rental Value");
    await key("Tab", 9);
    assert.equal(await read("document.activeElement.className"), "da-skip");
    await key("Tab", 9);
    assert.equal(await read("document.activeElement.className"), "da-mobile-menu");
    await key("Enter", 13);
    await wait(`document.querySelector(".da-drawer").open && document.activeElement.className === "da-mobile-close"`);
    await key("Tab", 9);
    assert.ok(await read(`document.querySelector(".da-drawer").contains(document.activeElement)`));
    await read(`document.querySelector(".da-heading a").focus()`);
    assert.ok(await read(`document.querySelector(".da-drawer").contains(document.activeElement)`));
    await screenshot("navigation-390");
    await key("Escape", 27);
    await wait(`document.activeElement.className === "da-mobile-menu" && document.activeElement.getAttribute("aria-expanded") === "false"`);
    await key("Enter", 13);
    await click('.da-drawer a[href$="/admin/bookings"]');
    await wait(seen("Anjali Perera"));
    assert.equal(await read(`document.querySelector(".da-drawer").open`), false);
    await click(".da-mobile-menu");
    await resize(1024);
    await wait(`!document.querySelector(".da-drawer").open && document.activeElement.id === "admin-main"`);
    await call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await go(pages.dashboard, "Completed Rental Value");
    assert.deepEqual(await read(`[getComputedStyle(document.querySelector(".da-heading")).animationName,
      getComputedStyle(document.querySelector(".da-metric")).transitionDuration]`), ["none", "0s"]);
    await call("Emulation.setEmulatedMedia", { features: [] });

    stage = "fleet filters, actions, and pagination recovery";
    await resize(1440);
    await go(pages.fleet, "Mercedes-Benz E-Class");
    await input('select[aria-label="Fleet status"]', "available", true);
    await wait(seen("12 found"));
    assert.ok(await read(seen("Not bookable")));
    assert.equal(requests.at(-1).params.vehicle_status, "available");
    await input('select[aria-label="Sort order"]', "price_asc", true);
    await wait(`!document.querySelector(".da-empty") && !!document.querySelector(".da-table")`);
    assert.equal(requests.at(-1).params.sort, "price_asc");
    await input('input[aria-label="Search"]', "Audi");
    await wait(seen("3 found"));
    assert.equal(requests.at(-1).params.search, "Audi");
    await input('input[aria-label="Search"]', "");
    await input('select[aria-label="Fleet status"]', "", true);
    await wait(seen("Page 1 of 2"));
    await button("Next page");
    await wait(seen("Page 2 of 2"));
    await click(".fleet-action-delete");
    await wait(`document.querySelector(".da-dialog").open && document.activeElement.textContent === "Go back"`);
    assert.ok(await read(seen("Reserve")));
    await screenshot("confirmation-1440");
    await key("Escape", 27);
    await wait(`!document.querySelector(".da-dialog").open && document.activeElement.classList.contains("fleet-action-delete")`);
    assert.equal(requests.filter(r => r.method === "DELETE").length, 0);
    await click(".fleet-action-delete");
    await button("Confirm", ".da-dialog");
    await wait(`!document.querySelector(".da-empty") && ${seen("12 found")}`);
    assert.equal(requests.at(-1).params.page, "1");
    await click(".fleet-action-delete");
    await button("Confirm", ".da-dialog");
    await wait(seen("Vehicle has booking history."));
    await click(".fleet-action-deactivate");
    await button("Confirm", ".da-dialog");
    await wait(seen("upcoming confirmed reservation"));

    stage = "vehicle create, field validation, server error, and edit";
    await button("Add vehicle");
    await wait(`!!document.querySelector(".da-fleet-form")`);
    const values = {
      name: "Lexus ES 300h", brand: "Lexus", model: "ES 300h", registration_number: "FIX 0123",
      manufacturing_year: "2025", category: "Sedan", seats: "5", price_per_day: "16900.50",
    };
    for (const [name, value] of Object.entries(values)) await input(`[name="${name}"]`, value);
    const submit = () => read(`document.querySelector(".da-fleet-form").requestSubmit()`);
    await submit();
    assert.equal(await read(`document.querySelector('[name="color"]').validity.valueMissing`), true);
    assert.equal(requests.filter(r => r.method === "POST").length, 0);
    await input('[name="color"]', "Champagne");
    await screenshot("fleet-editor-1440");
    await submit();
    await wait(seen("Colour: Fixture colour needs review"));
    assert.ok(await read(seen("registration number: Fixture registration needs review")));
    await submit();
    await wait(seen("New vehicle has been added to the fleet."));
    await input('input[aria-label="Search"]', "Lexus");
    await wait(`!!document.querySelector(".fleet-action-edit") && ${seen("1 found")}`);
    await click(".fleet-action-edit");
    await wait(`document.querySelector('[name="color"]')?.value === "Champagne"`);
    await resize(390);
    await read("window.scrollTo(0, 0)");
    await screenshot("fleet-editor-390", true);
    await input('[name="color"]', "Graphite");
    await submit();
    await wait(seen("Fleet vehicle details updated successfully."));
    assert.equal(fleet.find(v => v.id === 25).color, "Graphite");

    stage = "booking actions and expired pickup";
    await go(pages.bookings, "Pickup passed");
    assert.deepEqual(await read(`[...document.querySelector('select[aria-label="Change status for booking 81"]').options].map(o => o.value)`), ["pending", "cancelled"]);
    await button("View", "tbody");
    await wait(`!!document.querySelector('section[aria-label="Booking details"] select')`);
    assert.ok(await read(`document.querySelector('section[aria-label="Booking details"] dl').textContent.includes("Billed days")`));
    await input('section[aria-label="Booking details"] select', "confirmed", true);
    await wait(`document.querySelector(".da-dialog").open`);
    await button("Go back", ".da-dialog");
    await wait(`!document.querySelector(".da-dialog").open && document.activeElement.getAttribute("aria-label") === "Change status for booking 82"`);
    assert.equal(bookings[0].status, "pending");
    await input('section[aria-label="Booking details"] select', "confirmed", true);
    await button("Confirm", ".da-dialog");
    await wait(seen("Booking #82 updated to confirmed."));
    await wait(`document.querySelector('section[aria-label="Booking details"] select')?.value === "confirmed"`);
    assert.deepEqual(await read(`[...document.querySelector('section[aria-label="Booking details"] select').options].map(o => o.value)`), ["confirmed", "active", "cancelled"]);

    stage = "customer activation and deactivation";
    await go(pages.customers, "Nimal Silva");
    await input('select[aria-label="Status"]', "false", true);
    await wait(seen("1 found"));
    await button("View", "tbody");
    await wait(`!!document.querySelector('section[aria-label="Customer details"] .customer-activate-btn')`);
    await click('section[aria-label="Customer details"] .customer-activate-btn');
    await button("Confirm", ".da-dialog");
    await wait(seen("Customer account activated successfully."));
    await wait(seen("0 found"));
    assert.equal(customers[1].is_active, true);
    await input('select[aria-label="Status"]', "", true);
    await wait(seen("3 found"));
    await click("tbody tr:nth-child(2) .customer-deactivate-btn");
    await button("Confirm", ".da-dialog");
    await wait(seen("Customer account deactivated successfully."));
    assert.equal(customers[1].is_active, false);

    stage = "customer photo and badge isolation";
    await setSession("customer", customer);
    for (const width of [390, 1440]) {
      await resize(width);
      await go("/vehicles", "Lexus ES 300h");
      await wait(`document.querySelector(".dc-photo")?.naturalWidth > 0`);
      const [photoWidth, color, border] = await read(`(() => {
        const photo = document.querySelector(".dc-photo");
        const badge = document.querySelector(".dc-status-available");
        return [photo.clientWidth, getComputedStyle(badge).color, getComputedStyle(badge).borderTopWidth];
      })()`);
      assert.ok(photoWidth > 140);
      assert.equal(color, "rgb(36, 77, 53)");
      assert.equal(border, "0px");
    }
    assert.deepEqual(runtimeErrors, []);
    console.log("Admin workflow, permissions, keyboard, reduced motion, validation, and customer CSS checks passed.");
  }
} catch (error) {
  console.error(stage, error);
  process.exitCode = 1;
} finally {
  socket?.close();
  if (edge?.pid && edge.exitCode === null) {
    const exited = new Promise(resolve => edge.once("exit", resolve));
    edge.kill();
    await exited;
  }
  server.closeAllConnections();
  server.close();
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }); } catch { /* Edge can release profile locks asynchronously. */ }
}
