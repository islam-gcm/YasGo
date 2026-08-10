import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

const wilayas = [
  {
    code: "16",
    nameFr: "Alger",
    nameAr: "الجزائر",
    center: { coordinates: [3.0588, 36.7538] },
  },
  {
    code: "31",
    nameFr: "Oran",
    nameAr: "وهران",
    center: { coordinates: [-0.6417, 35.6971] },
  },
];
const stop = (wilaya: (typeof wilayas)[number], address: string) => ({
  wilaya,
  address,
  location: { type: "Point", coordinates: wilaya.center.coordinates },
});
const request = {
  id: "request000001",
  pickup: stop(wilayas[0], "Port of Algiers"),
  destination: stop(wilayas[1], "Oran centre"),
  productDescription: "Six sealed cartons",
  category: "Goods",
  weightKg: 240,
  requiresRefrigeration: false,
  preferredDate: "2026-08-05T09:00:00.000Z",
  status: "negotiating",
};
const vehicle = {
  id: "vehicle000001",
  make: "Renault",
  model: "Master",
  year: 2022,
  registrationNumber: "00116-123-16",
  capacityKg: 1400,
  hasRefrigeration: false,
  isActive: true,
};
const trip = {
  id: "trip000001",
  departure: stop(wilayas[0], "Algiers depot"),
  arrival: stop(wilayas[1], "Oran"),
  departureAt: "2026-08-05T07:00:00.000Z",
  shift: "day",
  status: "active",
  vehicle,
};
const offer = {
  id: "offer000001",
  requestId: request.id,
  tripId: trip.id,
  driverId: "driver000001",
  senderId: "user000001",
  createdById: "driver000001",
  amountDA: 1500,
  driverTakeDA: 1200,
  yasgoTakeDA: 300,
  status: "pending",
  expiresAt: "2026-08-06T09:00:00.000Z",
  createdAt: "2026-08-05T09:00:00.000Z",
};
const supersededOffer = {
  ...offer,
  status: "superseded",
  closedReason: "countered",
};
const counterOffer = {
  ...offer,
  id: "offer000002",
  createdById: "user000001",
  amountDA: 1600,
  driverTakeDA: 1280,
  yasgoTakeDA: 320,
  respondsToId: offer.id,
};
const secondDriverOffer = {
  ...offer,
  id: "offer000003",
  driverId: "driver000002",
  createdById: "driver000002",
  amountDA: 1750,
};
const driverApplication = {
  id: "application000001",
  driverId: "driver000001",
  vehicleId: vehicle.id,
  driver: {
    id: "driver000001",
    fullName: "Karim Driver",
    email: "driver@yasgo.test",
    phone: "+213555555555",
  },
  vehicle: {
    ...vehicle,
    carteGriseNumber: "CG-001",
    vehicleRegistrationFileId: "registration-file-001",
  },
  licenceNumber: "DL-001",
  licenceIssuedAt: "2020-04-15T00:00:00.000Z",
  driverLicenseFileId: "licence-file-001",
  casierJudiciaireNumber: "CJ-001",
  criminalRecordFileId: "record-file-001",
  status: "pending",
  requestedDocuments: [],
  submittedAt: "2026-08-05T08:00:00.000Z",
};

async function mockApi(
  page: Page,
  role: "user" | "driver" | "admin",
  capture: { posts: Array<{ path: string; body: any }> },
  options: {
    driverApprovalStatus?:
      | "not_submitted"
      | "pending"
      | "approved"
      | "changes_requested"
      | "rejected";
    vehicles?: Array<typeof vehicle>;
    application?: typeof driverApplication;
    vehicleValidationFailureOnce?: boolean;
    matchesEmptyOnce?: boolean;
    online?: boolean;
    offers?: Array<typeof offer>;
    deliveryStatus?: "accepted" | "picked_up" | "in_transit";
  } = {},
) {
  let vehicleCreateAttempts = 0;
  let matchFetches = 0;
  let offerItems = (options.offers || (role === "user" ? [offer] : [])).map(
    (item) => ({ ...item }),
  );
  let deliveryStatus = options.deliveryStatus || "in_transit";
  const account = {
    id: `${role}000001`,
    fullName:
      role === "user"
        ? "Amina Sender"
        : role === "driver"
          ? "Karim Driver"
          : "YasGo Admin",
    email: `${role}@yasgo.test`,
    phone: "+213555555555",
    role,
    avatarUrl: null as string | null,
    status: "active",
    driverApprovalStatus:
      role === "driver"
        ? options.driverApprovalStatus || "approved"
        : "not_submitted",
    isOnline: options.online ?? false,
    completedDeliveries: 4,
    averageRating: 4.8,
  };
  await page.route("**/api/v1/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace("/api/v1", "");
    const method = route.request().method();
    let body: any;
    if (method !== "GET") {
      if (route.request().headers()["content-type"]?.includes("json"))
        body = route.request().postDataJSON();
      capture.posts.push({ path, body });
    }
    const paged = (items: any[]) => ({
      items,
      pagination: { page: 1, limit: 100, total: items.length, pages: 1 },
    });
    if (
      path === "/vehicles" &&
      method === "POST" &&
      options.vehicleValidationFailureOnce &&
      vehicleCreateAttempts++ < 2
    ) {
      await route.fulfill({
        status: 422,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Request validation failed.",
            details: [
              {
                field: "vehicleRegistrationFileId",
                message:
                  "The uploaded registration could not be verified. Upload it again.",
              },
            ],
          },
        }),
      });
      return;
    }
    let data: any = {};
    if (path === "/auth/me" && method === "GET") data = { account };
    else if (path === "/auth/me" && method === "PATCH") {
      account.avatarUrl =
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
      data = { account };
    } else if (path === "/uploads" && method === "POST")
      data = {
        file: {
          id: "avatar-file-new",
          url: "/api/v1/uploads/avatar-file-new",
        },
      };
    else if (path === "/profiles/driver000001")
      data = {
        profile: {
          id: "driver000001",
          fullName: "Karim Driver",
          avatarUrl: null,
          role: "driver",
          averageRating: 4.9,
          completedDeliveries: 18,
          isVerifiedDriver: true,
          vehicleSummary: {
            make: "Renault",
            model: "Master",
            year: 2022,
            capacityKg: 1400,
            hasRefrigeration: false,
          },
        },
      };
    else if (path === "/profiles/user000001")
      data = {
        profile: {
          id: "user000001",
          fullName: "Amina Sender",
          avatarUrl: null,
          role: "user",
          averageRating: 4.8,
          completedDeliveries: 4,
          isVerifiedDriver: false,
          vehicleSummary: null,
        },
      };
    else if (path.startsWith("/routing/driving"))
      data = {
        route: {
          coordinates: [
            [3.0588, 36.7538],
            [2.45, 36.54],
            [1.31, 36.17],
            [0.42, 35.88],
            [-0.6417, 35.6971],
          ],
          distanceMeters: 416235,
          durationSeconds: 16883,
          provider: "osrm",
        },
      };
    else if (path.endsWith("/price-range"))
      data = {
        priceRange: {
          currency: "DA",
          minimum: 1200,
          maximum: 1800,
          factors: { distanceKm: 423 },
        },
      };
    else if (path.startsWith("/offers/me")) data = paged(offerItems);
    else if (path.startsWith("/offers/") && method === "PATCH") {
      const offerId = path.split("/")[2];
      offerItems = offerItems.map((item) =>
        item.id === offerId ? { ...item, status: body.status } : item,
      );
      data = {
        offer: offerItems.find((item) => item.id === offerId),
        ...(body.status === "accepted"
          ? { delivery: { id: "delivery000001", status: "accepted" } }
          : {}),
      };
    }
    else if (path.startsWith("/wilayas")) data = wilayas;
    else if (path.startsWith("/delivery-requests/me")) data = paged([request]);
    else if (path.startsWith(`/delivery-requests/${request.id}/offers`))
      data = { offers: offerItems };
    else if (
      path === "/driver-trips/me" ||
      path.startsWith("/driver-trips/me?")
    )
      data = { trips: [trip] };
    else if (path === "/vehicles" && method === "POST")
      data = { vehicle: { ...vehicle, ...(body || {}), id: "vehicle-created", isActive: true } };
    else if (path === "/vehicles/me")
      data = { vehicles: options.vehicles || [vehicle] };
    else if (path === "/driver-applications/me")
      data = { application: options.application || driverApplication };
    else if (path.includes("/matches")) {
      const matchingItems = [
        {
          requestId: request.id,
          pickupWilaya: "Alger",
          pickupLandmark: "Port of Algiers",
          destinationWilaya: "Oran",
          destinationLandmark: "Oran centre",
          pickupDistanceKm: 2.4,
          tripDistanceKm: 423,
          weightKg: 240,
          requiresRefrigeration: false,
          preferredDate: request.preferredDate,
        },
      ];
      data = paged(options.matchesEmptyOnce && matchFetches++ === 0 ? [] : matchingItems);
    }
    else if (path === "/price-estimates")
      data = {
        estimate: {
          currency: "DA",
          minimum: 1200,
          maximum: 1800,
          factors: { distanceKm: 423 },
        },
      };
    else if (path === "/drivers/me/availability")
      data = { account: { ...account, isOnline: true } };
    else if (path.startsWith("/deliveries/me"))
      data = paged([
        {
          id: "delivery000001",
          status: deliveryStatus,
          request,
          sender: { fullName: "Amina Sender" },
          driver: { fullName: "Karim Driver" },
          acceptedOffer: offerItems.find((item) => item.status === "accepted") || offer,
          arrivalRadiusMeters: 500,
          createdAt: request.createdAt,
        },
      ]);
    else if (path === "/deliveries/delivery000001" && method === "PATCH") {
      deliveryStatus = body.status;
      data = {
        delivery: { id: "delivery000001", status: deliveryStatus },
      };
    } else if (path === "/deliveries/delivery000001")
      data = {
        delivery: {
          id: "delivery000001",
          status: deliveryStatus,
          request,
          sender: { fullName: "Amina Sender" },
          driver: { fullName: "Karim Driver" },
          acceptedOffer: offerItems.find((item) => item.status === "accepted") || offer,
          arrivalRadiusMeters: 500,
        },
      };
    else if (path.includes("/location-updates/latest"))
      data = {
        location: { type: "Point", coordinates: [2.8, 36.5] },
        accuracyMeters: 12,
        recordedAt: "2026-08-05T10:00:00.000Z",
        isStale: false,
        arrivalEligibility: {
          canMarkArrived: false,
          distanceMeters: 38000,
          radiusMeters: 500,
          reason: "outside_arrival_radius",
        },
      };
    else if (path.startsWith("/admin/audit-logs"))
      data = paged([
        {
          id: "audit000001",
          action: "driver_application_approved",
          actor: { fullName: "YasGo Admin" },
          targetModel: "DriverApplication",
          targetId: "driver000001",
          createdAt: "2026-08-05T08:00:00.000Z",
        },
      ]);
    else if (path === `/admin/driver-applications/${driverApplication.id}`)
      data = { application: driverApplication };
    else if (path.startsWith("/admin/driver-applications"))
      data = paged([driverApplication]);
    else if (path.startsWith("/admin/")) data = paged([]);
    else if (path === "/push/vapid-public-key")
      data = { vapidPublicKey: "test" };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data }),
    });
  });
  await page.route("https://*.tile.openstreetmap.org/**", (route) =>
    route.fulfill({ status: 204, body: "" }),
  );
}

async function expectAccessible(page: Page) {
  await page.waitForTimeout(750);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const summary = results.violations
    .flatMap((violation) =>
      violation.nodes.map(
        (node) =>
          `${violation.id} ${node.target.join(" ")}: ${node.failureSummary?.split("\n")[1]?.trim() || violation.help}`,
      ),
    )
    .join("\n");
  expect(results.violations.length, `${page.url()}\n${summary}`).toBe(0);
}

async function expectNoHorizontalOverflow(page: Page) {
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth + 1,
    ),
  ).toBe(true);
}

test("authentication errors are attached to the affected fields", async ({
  page,
}) => {
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/auth/login")) {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: {
            code: "INVALID_CREDENTIALS",
            message: "Email or password is incorrect.",
            details: [
              {
                field: "password",
                message: "Email or password is incorrect.",
              },
            ],
          },
        }),
      });
      return;
    }
    await route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Sign in required." },
      }),
    });
  });

  await page.goto("/login");
  await page.getByLabel("Email address").fill("user@yasgo.com");
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Log in" }).click();

  const passwordField = page.locator(".field").filter({ hasText: "Password" });
  await expect(passwordField.locator(".field__error")).toHaveText(
    "Email or password is incorrect.",
  );
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
});

test("registration keeps the Algeria country code fixed", async ({ page }) => {
  const registrations: Array<Record<string, string>> = [];

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api/v1", "");
    if (path === "/auth/register" && request.method() === "POST") {
      registrations.push(request.postDataJSON());
      await route.fulfill({
        status: 422,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Request validation failed.",
            details: [{ field: "phone", message: "Use a valid mobile number." }],
          },
        }),
      });
      return;
    }
    await route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Sign in required." },
      }),
    });
  });

  await page.goto("/register");
  await expect(page.locator(".phone-prefix")).toHaveText("+213");

  const phone = page.getByLabel("Mobile number");
  await phone.fill("+213 555 123 456");
  await expect(phone).toHaveValue("555123456");
  await page.getByLabel("Full name").fill("Amina Sender");
  await page.getByLabel("Email address").fill("amina@example.com");
  await page.getByLabel("Password", { exact: true }).fill("secure-password");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect.poll(() => registrations[0]?.phone).toBe("+213555123456");
});

test("a refresh cookie restores the account after reopening the app", async ({
  page,
}) => {
  let refreshed = false;
  const account = {
    id: "user000001",
    fullName: "Amina Sender",
    email: "user@yasgo.com",
    phone: "+213555555555",
    role: "user",
    status: "active",
    driverApprovalStatus: "not_submitted",
    isOnline: false,
    completedDeliveries: 0,
    averageRating: 0,
  };
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    if (path === "/auth/refresh") {
      refreshed = true;
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { accessToken: "restored" } }),
      });
      return;
    }
    if (path === "/auth/me" && !refreshed) {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: { code: "ACCESS_TOKEN_REQUIRED", message: "Sign in required." },
        }),
      });
      return;
    }
    if (path === "/auth/me") {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { account } }),
      });
      return;
    }
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { items: [], pagination: { page: 1, limit: 100, total: 0, pages: 0 } },
      }),
    });
  });

  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Amina Sender" })).toBeVisible();
  expect(refreshed).toBe(true);
});

test("logged-in users opening the public root go straight to app home", async ({
  page,
}) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "user", capture);
  await page.goto("/");
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "Amina Sender" })).toBeVisible();
});

test("logged-out visitors still see the public landing page", async ({ page }) => {
  await page.route("**/api/v1/**", async (route) => {
    await route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Sign in required." },
      }),
    });
  });
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: /Get started/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Ship across Algeria/i })).toBeVisible();
});

test("customer negotiates in context without navigation", async ({
  page,
}, testInfo) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "user", capture);
  await page.goto("/app/requests");
  await expect(
    page.getByRole("heading", { name: "Delivery requests" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Negotiate/ }).click();
  await expect(page.getByRole("dialog", { name: /Offers:/ })).toBeVisible();
  await page.getByRole("button", { name: "Open Driver profile" }).click();
  const publicProfile = page.getByRole("dialog", { name: "Public profile" });
  await expect(publicProfile.getByRole("heading", { name: "Karim Driver" })).toBeVisible();
  await publicProfile.getByRole("button", { name: "Close Public profile" }).click();
  await expect(
    page.getByText(/Driver receives|You receive|You earn|YasGo service/),
  ).toHaveCount(0);
  await page.getByRole("button", { name: /Counter/ }).click();
  const counter = page.getByLabel("Offer amount");
  await expect(counter).toHaveAttribute("type", "range");
  await page.getByRole("button", { name: "Increase offer by 100 DA" }).click();
  await page.getByRole("button", { name: "Send counteroffer" }).click();
  expect(
    capture.posts.some(
      (item) =>
        item.path === `/offers/${offer.id}/counteroffers` &&
        item.body.amountDA === 1600,
    ),
  ).toBe(true);
  await expectAccessible(page);
  await expectNoHorizontalOverflow(page);
  await page.screenshot({
    path: testInfo.outputPath("customer-negotiation.png"),
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("button", { name: /Negotiate/ })).toBeFocused();
});

test("customer counters from offer history with the bounded price slider", async ({
  page,
}) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "user", capture);
  await page.goto("/app/offers");
  await expect(page.getByRole("heading", { name: "Offers" })).toBeVisible();
  await page.getByRole("button", { name: "Counter", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Make a counteroffer" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Offer amount")).toHaveAttribute(
    "type",
    "range",
  );
  await expect(
    dialog.getByText(/Driver receives|You receive|You earn|YasGo service/),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: "Increase offer by 100 DA" }).click();
  await dialog.getByRole("button", { name: "Send counteroffer" }).click();
  expect(
    capture.posts.some(
      (item) =>
        item.path === `/offers/${offer.id}/counteroffers` &&
        item.body.amountDA === 1600,
    ),
  ).toBe(true);
});

test("offer history opens the other participant's public profile", async ({
  page,
}) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "user", capture);
  await page.goto("/app/offers");
  await page.getByRole("button", { name: "Open Driver profile" }).click();
  const profile = page.getByRole("dialog", { name: "Public profile" });
  await expect(profile.getByRole("heading", { name: "Karim Driver" })).toBeVisible();
  await expect(profile.getByText("4.9")).toBeVisible();
  await expect(profile.getByText("Renault Master")).toBeVisible();
  await expect(profile.getByText("Verified driver")).toBeVisible();
  await profile.getByRole("button", { name: "Close Public profile" }).click();
  await expect(profile).toBeHidden();
});

test("driver can open the customer's public profile from an offer", async ({
  page,
}) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "driver", capture, { offers: [offer] });
  await page.goto("/app/offers");
  await page.getByRole("button", { name: "Open Customer profile" }).click();
  const profile = page.getByRole("dialog", { name: "Public profile" });
  await expect(profile.getByRole("heading", { name: "Amina Sender" })).toBeVisible();
  await expect(profile.getByText("4.8")).toBeVisible();
  await expect(profile.getByText("Completed")).toBeVisible();
});

test("multiple driver negotiations use tabs and cross out superseded prices", async ({
  page,
}) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "user", capture, {
    offers: [supersededOffer, counterOffer, secondDriverOffer],
  });
  await page.goto("/app/offers");
  const tabs = page.getByRole("tablist", { name: "Negotiation threads" });
  await expect(tabs.getByRole("tab")).toHaveCount(2);
  await expect(page.locator(".offer-price__old")).toHaveText(/1.*500/);
  await tabs.getByRole("tab", { name: /Driver 2/ }).click();
  await expect(tabs.getByRole("tab", { name: /Driver 2/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByText(/1.*750/)).toBeVisible();
});

test("contextual negotiation keeps each driver's counter chain in its own tab", async ({
  page,
}) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "user", capture, {
    offers: [supersededOffer, counterOffer, secondDriverOffer],
  });
  await page.goto("/app/requests");
  await page.getByRole("button", { name: /Negotiate/ }).click();
  const dialog = page.getByRole("dialog", { name: /Offers:/ });
  const tabs = dialog.getByRole("tablist", { name: "Negotiation threads" });
  await expect(tabs.getByRole("tab")).toHaveCount(2);
  await expect(dialog.locator(".negotiation-message__amount-old")).toHaveText(
    /1.*500/,
  );
  await tabs.getByRole("tab", { name: /Driver 2/ }).click();
  await expect(dialog.getByText(/1.*750/)).toBeVisible();
});

test("accepted offer is final for the customer across both offer surfaces", async ({
  page,
}) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "user", capture);
  await page.goto("/app/offers");
  await page.getByRole("button", { name: "Accept" }).click();
  const card = page.locator(".offer-card").first();
  await expect(card.getByText("accepted", { exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: "Counter" })).toHaveCount(0);

  await page.goto("/app/requests");
  await page.getByRole("button", { name: /Negotiate/ }).click();
  const dialog = page.getByRole("dialog", { name: /Offers:/ });
  await expect(dialog.getByText("Offer accepted", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Counter" })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Send offer" })).toHaveCount(0);
});

test("accepted offer is final for the driver", async ({ page }) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "driver", capture, {
    offers: [{ ...offer, status: "accepted" }],
  });
  await page.goto("/app/offers");
  const card = page.locator(".offer-card").first();
  await expect(card.getByText("accepted", { exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: "Counter" })).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Accept" })).toHaveCount(0);
});

test("vehicle registration recovers from a transient validation response", async ({
  page,
}) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "driver", capture, {
    driverApprovalStatus: "not_submitted",
    vehicles: [],
    vehicleValidationFailureOnce: true,
  });
  await page.goto("/app/profile?driverSetup=true");
  const dialog = page.getByRole("dialog", { name: "Add a vehicle" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Make").fill("Renault");
  await dialog.getByLabel("Model").fill("Master");
  await dialog.getByLabel("Year").fill("2022");
  await dialog.getByRole("textbox", { name: "Registration", exact: true }).fill("00116-987-16");
  await dialog.getByLabel("Capacity (kg)").fill("1400");
  await dialog.getByLabel("Carte grise number").fill("CG-987");
  await dialog.getByLabel("Vehicle registration file").setInputFiles({
    name: "registration.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("registration"),
  });
  await dialog.getByRole("button", { name: "Save vehicle & continue" }).click();
  await expect(
    dialog.getByText("The uploaded registration could not be verified. Upload it again."),
  ).toBeVisible();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Save vehicle & continue" }).click();
  await expect(page.getByRole("dialog", { name: "Driver application" })).toBeVisible();
  expect(capture.posts.filter((item) => item.path === "/vehicles")).toHaveLength(3);
});

test("matching loads recover after a missed realtime event", async ({
  page,
}) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "driver", capture, {
    online: true,
    matchesEmptyOnce: true,
  });
  await page.goto(`/app/trips?id=${trip.id}`);
  await expect(page.getByRole("heading", { name: "Matching loads" })).toBeVisible();
  await expect(page.getByText("No compatible loads yet")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("Port of Algiers")).toBeVisible();
});

test("driver sees matching loads without manually selecting a trip", async ({
  page,
}) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "driver", capture, { online: true });
  await page.goto("/app/trips");
  await expect(page.getByRole("heading", { name: "Matching loads" })).toBeVisible();
  await expect(page.getByText("Port of Algiers")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/app/trips\\?id=${trip.id}`));
});

test("driver prices a matching load and stays on the trip", async ({
  page,
}, testInfo) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "driver", capture);
  await page.goto(`/app/trips?id=${trip.id}`);
  await expect(
    page.getByRole("heading", { name: "Matching loads" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Price & offer" }).click();
  await expect(
    page.getByRole("dialog", {
      name: "Alger, Port of Algiers → Oran, Oran centre",
    }),
  ).toBeVisible();
  await expect(page.getByText("Allowed range")).toBeVisible();
  await expect(page.getByText(/Driver receives/)).toBeVisible();
  await expect(page.getByText(/YasGo service/)).toBeVisible();
  await page.getByRole("button", { name: /Send offer/ }).click();
  expect(
    capture.posts.some(
      (item) => item.path === `/delivery-requests/${request.id}/offers`,
    ),
  ).toBe(true);
  expect(page.url()).toContain("/app/trips");
  await expectAccessible(page);
  await expectNoHorizontalOverflow(page);
  await page.screenshot({
    path: testInfo.outputPath("driver-offer.png"),
    fullPage: true,
  });
});

test("driver publishes a trip using service areas without exact addresses", async ({
  page,
}) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "driver", capture);
  await page.goto("/app/trips?new=true");

  const dialog = page.getByRole("dialog", { name: "Publish a trip" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Pickup point")).toHaveCount(0);
  await expect(dialog.getByLabel("Arrival point")).toHaveCount(0);

  await dialog.getByLabel("Vehicle").selectOption(vehicle.id);
  await dialog.getByLabel("Starting area").selectOption("16");
  await dialog.getByLabel("Destination area (optional)").selectOption("31");
  await dialog.getByRole("button", { name: "Use now" }).click();
  await dialog.getByRole("button", { name: "Publish trip" }).click();

  await expect(dialog).toBeHidden();
  const created = capture.posts.find(
    (item) => item.path === "/driver-trips",
  )?.body;
  expect(created).toMatchObject({
    vehicleId: vehicle.id,
    departure: { wilayaCode: "16" },
    arrival: { wilayaCode: "31" },
    shift: "day",
  });
  expect(Object.keys(created.departure)).toEqual(["wilayaCode"]);
  expect(Object.keys(created.arrival)).toEqual(["wilayaCode"]);
  expect(new Date(created.departureAt).getTime()).toBeGreaterThanOrEqual(
    Math.floor(Date.now() / 60_000) * 60_000,
  );
  await expectAccessible(page);
  await expectNoHorizontalOverflow(page);
});

test("approved driver can enable guarded availability", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["geolocation"], {
    origin: "http://127.0.0.1:5173",
  });
  await context.setGeolocation({ latitude: 36.7538, longitude: 3.0588 });
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "driver", capture);
  await page.goto("/app/profile");
  await expect(page.getByText("Location permission ready")).toBeVisible();
  await page.getByRole("button", { name: "Go online" }).click();
  await expect(
    page.getByRole("heading", { name: "You’re online" }),
  ).toBeVisible();
  expect(
    capture.posts.some(
      (item) =>
        item.path === "/drivers/me/availability" && item.body.isOnline === true,
    ),
  ).toBe(true);
  await expectAccessible(page);
});

test("incomplete driver setup opens directly and confirms details before submit", async ({
  page,
}, testInfo) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "driver", capture, {
    driverApprovalStatus: "not_submitted",
    vehicles: [vehicle],
  });
  await page.goto("/app/profile?driverSetup=true");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveAccessibleName("Driver application");
  await dialog.getByLabel("Licence number").fill("DL-2026-44");
  await dialog.getByLabel("Issued on").fill("2020-04-15");
  await dialog.getByLabel("Driver licence file").setInputFiles({
    name: "driver-licence.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("driver licence"),
  });
  await dialog.getByLabel("Casier judiciaire number").fill("CJ-2026-11");
  await dialog.getByLabel("Criminal record file").setInputFiles({
    name: "criminal-record.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("criminal record"),
  });
  await expect(dialog.getByText("driver-licence.pdf")).toBeVisible();
  await expect(dialog.getByText("criminal-record.pdf")).toBeVisible();
  await expect(dialog.getByText("Ready to upload")).toHaveCount(2);
  await page.screenshot({
    path: testInfo.outputPath("document-uploads.png"),
    fullPage: true,
  });
  await dialog.getByRole("button", { name: "Review application" }).click();
  await expect(
    dialog.getByRole("heading", { name: "Check before submitting" }),
  ).toBeVisible();
  await expect(dialog.locator(".application-summary dd").filter({ hasText: "Renault Master" })).toBeVisible();
  await expect(dialog.locator(".application-summary dd").filter({ hasText: "driver-licence.pdf" })).toBeVisible();
  await expect(dialog.locator(".application-summary dd").filter({ hasText: "criminal-record.pdf" })).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Confirm & submit" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Edit details" }).click();
  await expect(dialog.getByLabel("Licence number")).toHaveValue("DL-2026-44");
  await expect(dialog.getByLabel("Issued on")).toHaveValue("2020-04-15");
  await expect(dialog.getByLabel("Casier judiciaire number")).toHaveValue(
    "CJ-2026-11",
  );
  await expect(dialog.getByText("Ready to upload")).toHaveCount(2);
  await expect(dialog.locator(".file-upload strong").filter({ hasText: "driver-licence.pdf" })).toBeVisible();
  await expect(dialog.locator(".file-upload strong").filter({ hasText: "criminal-record.pdf" })).toBeVisible();
  await dialog.getByRole("button", { name: "Review application" }).click();
  await expect(
    dialog.getByRole("heading", { name: "Check before submitting" }),
  ).toBeVisible();
  await expectAccessible(page);
});

test("profile photo can be adjusted and updates the account identity", async ({
  page,
}, testInfo) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "user", capture);
  await page.goto("/app/profile");
  await page.getByLabel("Change profile photo").setInputFiles({
    name: "portrait.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAASwAAADICAIAAADdvUsCAAABFElEQVR4nO3BMQEAAADCoPVPbQ0PoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgZwABxQAB9pNfWQAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  const editor = page.getByRole("dialog", { name: "Adjust profile photo" });
  await expect(editor).toBeVisible();
  await editor.getByRole("button", { name: "Choose another" }).click();
  await expect(editor).toBeVisible();
  await page.getByLabel("Change profile photo").setInputFiles({
    name: "portrait-second.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await expect(editor).toBeVisible();
  await editor.getByLabel("Photo zoom").fill("1.35");
  await expect(editor.getByText("Drag to position")).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("profile-photo-editor.png"),
    fullPage: false,
  });
  await editor.getByRole("button", { name: "Use this photo" }).click();
  await expect(editor).toBeHidden();
  expect(capture.posts.some((item) => item.path === "/uploads")).toBe(true);
  expect(
    capture.posts.some(
      (item) =>
        item.path === "/auth/me" && item.body.avatarFileId === "avatar-file-new",
    ),
  ).toBe(true);
  await page.goto("/app");
  await expect(page.locator(".welcome-avatar img")).toBeVisible();
  await expect(page.locator(".sidebar__profile .avatar img")).toBeAttached();
  await expectAccessible(page);
});

test("admin can request a clearer individual upload", async ({ page }) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "admin", capture);
  await page.goto("/app/applications");
  await page.getByRole("button", { name: "Review" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Review driver application",
  });
  await expect(dialog.getByText("Uploaded documents")).toBeVisible();
  await dialog.getByLabel("Driver licence").check();
  await dialog
    .getByLabel("Review note")
    .fill("The licence image is blurred. Upload a clearer copy.");
  await dialog.getByRole("button", { name: "Request clearer upload" }).click();
  expect(
    capture.posts.some(
      (item) =>
        item.path === `/admin/driver-applications/${driverApplication.id}` &&
        item.body.status === "changes_requested" &&
        item.body.requestedDocuments?.[0] === "driver_license",
    ),
  ).toBe(true);
});

test("live delivery uses a real map and blocks premature arrival", async ({
  page,
}, testInfo) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "driver", capture);
  await page.goto("/app/deliveries?id=delivery000001");
  await expect(page.locator(".leaflet-route-map__canvas")).toBeVisible();
  await expect(page.getByText(/416 km · 4 hr 41 min/)).toBeVisible();
  const arrived = page.getByRole("button", { name: /Mark Arrived/ });
  await expect(arrived).toBeDisabled();
  await expect(page.getByText(/38 km/i)).toBeVisible();
  await expectAccessible(page);
  await expectNoHorizontalOverflow(page);
  await page.screenshot({
    path: testInfo.outputPath("live-delivery.png"),
    fullPage: true,
  });
});

test("pickup starts continuous driver location sharing automatically", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["geolocation"], {
    origin: "http://127.0.0.1:5173",
  });
  await context.setGeolocation({ latitude: 36.7538, longitude: 3.0588 });
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "driver", capture, { deliveryStatus: "accepted" });
  await page.goto("/app/deliveries?id=delivery000001");
  await page.getByRole("button", { name: "Mark Picked Up" }).click();
  await expect
    .poll(() =>
      capture.posts.some(
        (item) =>
          item.path === "/deliveries/delivery000001/location-updates" &&
          Array.isArray(item.body?.location?.coordinates),
      ),
    )
    .toBe(true);
  expect(
    capture.posts.some(
      (item) =>
        item.path === "/deliveries/delivery000001" &&
        item.body?.status === "picked_up",
    ),
  ).toBe(true);
});

test("admin audit trail is accessible and readable", async ({ page }) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "admin", capture);
  await page.goto("/app/audit");
  await expect(
    page.getByRole("heading", { name: "Audit trail" }),
  ).toBeVisible();
  await expect(page.getByText("driver application approved")).toBeVisible();
  await expectAccessible(page);
  await expectNoHorizontalOverflow(page);
});

test("customer route surface and request modal remain accessible", async ({
  page,
}) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "user", capture);
  for (const path of ["/", "/app", "/app/offers", "/app/profile"]) {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    if (path === "/") await expect(page).toHaveURL(/\/app$/);
    await expectAccessible(page);
    await expectNoHorizontalOverflow(page);
  }
  await page.goto("/app/requests");
  const trigger = page.getByRole("button", { name: /New request/ });
  await trigger.click();
  const dialog = page.getByRole("dialog", {
    name: "Create a delivery request",
  });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Close/ })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("customer publishes a complete request with pickup GPS and current timing", async ({
  page,
  context,
}, testInfo) => {
  await context.grantPermissions(["geolocation"], {
    origin: "http://127.0.0.1:5173",
  });
  await context.setGeolocation({ latitude: 36.7538, longitude: 3.0588 });
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "user", capture);
  await page.goto("/app/requests?new=true");
  const dialog = page.getByRole("dialog", {
    name: "Create a delivery request",
  });

  const currentLocation = dialog.getByRole("button", {
    name: /Use my current location/,
  });
  await expect(currentLocation).toHaveCount(1);
  await currentLocation.click();
  await expect(dialog.getByLabel("Wilaya").nth(0)).toHaveValue("16");
  const pickupLandmark = dialog.getByLabel("Street / landmark").nth(0);
  await pickupLandmark.click();
  await pickupLandmark.pressSequentially("Grande Poste", { delay: 20 });
  await expect(pickupLandmark).toBeFocused();
  await expect(pickupLandmark).toHaveValue("Grande Poste");
  await dialog.getByLabel("Wilaya").nth(1).selectOption("31");
  const destinationLandmark = dialog.getByLabel("Street / landmark").nth(1);
  await destinationLandmark.click();
  await destinationLandmark.pressSequentially("Port of Oran", { delay: 20 });
  await expect(destinationLandmark).toBeFocused();
  await expect(destinationLandmark).toHaveValue("Port of Oran");
  await dialog.getByRole("button", { name: /Package details/ }).click();

  await dialog.getByLabel("Category").selectOption("Electronics");
  await dialog.getByLabel("Weight (kg)").fill("24.5");
  await dialog
    .getByLabel("Description")
    .fill("Two sealed boxes of computer equipment");
  await dialog.getByLabel("Length (cm)").fill("80");
  await dialog.getByLabel("Width (cm)").fill("60");
  await dialog.getByLabel("Height (cm)").fill("50");
  await dialog.getByRole("button", { name: /Choose timing/ }).click();

  await expect(dialog.getByText(/Alger, Grande Poste/)).toBeVisible();
  await expect(dialog.getByText(/Oran, Port of Oran/)).toBeVisible();
  await dialog.getByRole("button", { name: "Publish now" }).click();
  const pickupTime = dialog.getByLabel("Preferred pickup date & time");
  expect(new Date(await pickupTime.inputValue()).getTime()).toBeGreaterThanOrEqual(
    new Date((await pickupTime.getAttribute("min")) || "").getTime(),
  );
  await expectAccessible(page);
  await expectNoHorizontalOverflow(page);
  await page.screenshot({
    path: testInfo.outputPath("request-summary.png"),
    fullPage: false,
  });
  await dialog.getByRole("button", { name: /Publish request/ }).click();
  await expect(dialog).toBeHidden();

  const created = capture.posts.find(
    (item) => item.path === "/delivery-requests",
  )?.body;
  expect(created).toMatchObject({
    pickup: {
      wilayaCode: "16",
      address: "Grande Poste",
      location: { coordinates: [3.0588, 36.7538] },
    },
    destination: {
      wilayaCode: "31",
      address: "Port of Oran",
    },
    productDescription: "Two sealed boxes of computer equipment",
    category: "Electronics",
    weightKg: 24.5,
    dimensions: { lengthCm: 80, widthCm: 60, heightCm: 50 },
  });
  expect(new Date(created.preferredDate).getTime()).toBeGreaterThanOrEqual(
    Math.floor(Date.now() / 60_000) * 60_000,
  );
  expect(created.publicationMode).toBe("now");
});

test("driver overview and offer history pass the route sweep", async ({
  page,
}) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "driver", capture);
  for (const path of ["/app", "/app/offers"]) {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    await expectAccessible(page);
    await expectNoHorizontalOverflow(page);
  }
});

test("admin overview, approvals, accounts, deliveries and profile pass the route sweep", async ({
  page,
}) => {
  const capture = { posts: [] as Array<{ path: string; body: any }> };
  await mockApi(page, "admin", capture);
  for (const path of [
    "/app",
    "/app/applications",
    "/app/accounts",
    "/app/deliveries",
    "/app/profile",
  ]) {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    await expectAccessible(page);
    await expectNoHorizontalOverflow(page);
  }
});
