import { test } from "node:test";
import assert from "node:assert/strict";
import { consumptionPer100Km, drivingHours, kmToService, latestOdometer, serviceDue, shortestTripByVehicle, shortestTripLine, tripsByVehicle } from "../src/fleet.ts";
import type { Trip, Vehicle } from "../src/types.ts";

const trip = (over: Partial<Trip> = {}): Trip => ({
  vehicleId: "V1",
  startedAt: "2026-10-01T08:00:00Z",
  endedAt: "2026-10-01T10:00:00Z",
  distanceKm: 100,
  fuelLitres: 30,
  odometerKm: 1000,
  ...over,
});
const vehicle = (over: Partial<Vehicle> = {}): Vehicle => ({ id: "V1", model: "Actros", lastServiceKm: 0, serviceIntervalKm: 1500, ...over });

test("consumption is litres per 100 km across trips", () => {
  assert.equal(consumptionPer100Km([trip(), trip({ distanceKm: 300, fuelLitres: 60 })]), 22.5);
});

test("consumption is 0 with no distance", () => {
  assert.equal(consumptionPer100Km([]), 0);
});

test("driving hours sums trip durations", () => {
  assert.equal(drivingHours([trip(), trip({ endedAt: "2026-10-01T08:30:00Z" })]), 2.5);
});

test("trips are grouped by vehicle", () => {
  const groups = tripsByVehicle([trip(), trip({ vehicleId: "V2" }), trip()]);
  assert.equal(groups.get("V1")?.length, 2);
  assert.equal(groups.get("V2")?.length, 1);
});

test("latest odometer is the highest reading for the vehicle", () => {
  assert.equal(latestOdometer([trip({ odometerKm: 900 }), trip({ odometerKm: 1200 }), trip({ vehicleId: "V2", odometerKm: 5000 })], "V1"), 1200);
  assert.equal(latestOdometer([], "V1"), undefined);
});

test("km to service is negative when overdue", () => {
  assert.equal(kmToService(vehicle(), 1000), 500);
  assert.equal(kmToService(vehicle(), 1600), -100);
});

test("service due lists vehicles within the margin, most urgent first", () => {
  const vehicles = [vehicle(), vehicle({ id: "V2", serviceIntervalKm: 10_000 }), vehicle({ id: "V3", serviceIntervalKm: 1100 })];
  const trips = [trip(), trip({ vehicleId: "V2" }), trip({ vehicleId: "V3" })];
  assert.deepEqual(serviceDue(vehicles, trips).map((d) => [d.vehicle.id, d.kmLeft]), [["V3", 100], ["V1", 500]]);
});

test("shortest trip is the trip with the least distance per vehicle", () => {
  const result = shortestTripByVehicle([
    trip({ distanceKm: 300 }),
    trip({ distanceKm: 50, startedAt: "2026-10-02T08:00:00Z" }),
    trip({ distanceKm: 120 }),
    trip({ vehicleId: "V2", distanceKm: 80 }),
  ]);
  assert.equal(result.get("V1")?.distanceKm, 50);
  assert.equal(result.get("V1")?.startedAt, "2026-10-02T08:00:00Z");
  assert.equal(result.get("V2")?.distanceKm, 80);
  assert.equal(result.size, 2);
});

test("shortest trip tie on distance goes to the earlier trip", () => {
  const result = shortestTripByVehicle([
    trip({ distanceKm: 40, startedAt: "2026-10-05T08:00:00Z" }),
    trip({ distanceKm: 40, startedAt: "2026-10-03T08:00:00Z" }),
    trip({ distanceKm: 40, startedAt: "2026-10-04T08:00:00Z" }),
  ]);
  assert.equal(result.get("V1")?.startedAt, "2026-10-03T08:00:00Z");
});

test("shortest trip map is empty with no trips", () => {
  assert.equal(shortestTripByVehicle([]).size, 0);
});

test("shortest trip line shows distance to 1 decimal and the start date", () => {
  assert.equal(shortestTripLine("V1", trip({ distanceKm: 50, startedAt: "2026-10-02T08:00:00Z" })), "shortest trip V1: 50.0 km on 2026-10-02");
});

test("shortest trip line shows no trips for a vehicle without trips", () => {
  assert.equal(shortestTripLine("V1", undefined), "shortest trip V1: no trips");
});

test("shortest trip line does not throw on an unparsable start time", () => {
  assert.equal(shortestTripLine("V1", trip({ distanceKm: 50, startedAt: "not-a-date" })), "shortest trip V1: 50.0 km on not-a-date");
});
