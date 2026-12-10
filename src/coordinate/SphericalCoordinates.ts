import { UnitVector3 } from "./UnitVector3.ts";
import { Vector3 } from "./Vector3.ts";

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export type GeographicPosition = { longitude: number; latitude: number };

function shortestLongitudeDelta(startLongitude: number, endLongitude: number): number {
  let delta = (endLongitude - startLongitude) % 360;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return delta;
}

export function geographicDelta(
  start: GeographicPosition,
  end: GeographicPosition,
): GeographicPosition {
  return {
    longitude: shortestLongitudeDelta(start.longitude, end.longitude),
    latitude: end.latitude - start.latitude,
  };
}

export function toUnitVector(position: GeographicPosition): UnitVector3 {
  const longitudeRadians = position.longitude * DEG_TO_RAD;
  const latitudeRadians = position.latitude * DEG_TO_RAD;
  const latitudeRadius = Math.cos(latitudeRadians);

  return UnitVector3.normalized(new Vector3(
    latitudeRadius * Math.cos(longitudeRadians),
    latitudeRadius * Math.sin(longitudeRadians),
    Math.sin(latitudeRadians),
  ));
}

export function fromUnitVector(vector: UnitVector3): GeographicPosition {
  const { x, y, z } = vector.toPrimitive();
  return {
    longitude: Math.atan2(y, x) * RAD_TO_DEG,
    latitude: Math.asin(Math.min(1, Math.max(-1, z))) * RAD_TO_DEG,
  };
}

export function destination(
  start: GeographicPosition,
  toward: GeographicPosition,
  distance: number,
  radius: number,
): GeographicPosition {
  const latitude1 = start.latitude * DEG_TO_RAD;
  const longitude1 = start.longitude * DEG_TO_RAD;
  const latitude2 = toward.latitude * DEG_TO_RAD;
  const longitude2 = toward.longitude * DEG_TO_RAD;
  const deltaLongitude = longitude2 - longitude1;
  const bearing = Math.atan2(
    Math.sin(deltaLongitude) * Math.cos(latitude2),
    Math.cos(latitude1) * Math.sin(latitude2)
      - Math.sin(latitude1) * Math.cos(latitude2) * Math.cos(deltaLongitude),
  );
  const angularDistance = distance / radius;
  const latitude = Math.asin(
    Math.sin(latitude1) * Math.cos(angularDistance)
      + Math.cos(latitude1) * Math.sin(angularDistance) * Math.cos(bearing),
  );
  const longitude = longitude1 + Math.atan2(
    Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(latitude1),
    Math.cos(angularDistance) - Math.sin(latitude1) * Math.sin(latitude),
  );

  return {
    longitude: longitude * RAD_TO_DEG,
    latitude: latitude * RAD_TO_DEG,
  };
}
