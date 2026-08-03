const {
  clearRoutingCache,
  getDrivingRoute,
} = require("../src/services/routingService");

describe("routing service", () => {
  afterEach(() => {
    clearRoutingCache();
    vi.unstubAllGlobals();
  });

  it("normalizes OSRM driving geometry and route metrics", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        code: "Ok",
        routes: [
          {
            distance: 416234.6,
            duration: 16883.2,
            geometry: {
              type: "LineString",
              coordinates: [
                [3.0588, 36.7538],
                [2.2, 36.4],
                [-0.6417, 35.6971],
              ],
            },
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const route = await getDrivingRoute({
      fromLng: 3.0588,
      fromLat: 36.7538,
      toLng: -0.6417,
      toLat: 35.6971,
    });

    expect(route.distanceMeters).toBe(416235);
    expect(route.durationSeconds).toBe(16883);
    expect(route.coordinates).toHaveLength(3);
    expect(fetchMock.mock.calls[0][0]).toContain("geometries=geojson");
  });

  it("returns a controlled error when no road route exists", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ code: "NoRoute", routes: [] }),
      }),
    );

    await expect(
      getDrivingRoute({
        fromLng: 0,
        fromLat: 0,
        toLng: 1,
        toLat: 1,
      }),
    ).rejects.toMatchObject({ code: "ROAD_ROUTE_NOT_FOUND", statusCode: 422 });
  });
});
