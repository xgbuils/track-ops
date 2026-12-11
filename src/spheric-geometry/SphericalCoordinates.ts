import { UnitVector3 } from "./UnitVector3.ts";
import { Vector3 } from "./Vector3.ts";
import { Angle } from "./Angle.ts";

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
  const longitudeRadians = Angle.toRadians(position.longitude);
  const latitudeRadians = Angle.toRadians(position.latitude);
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
    longitude: Angle.toDegrees(Math.atan2(y, x)),
    latitude: Angle.toDegrees(Math.asin(Math.min(1, Math.max(-1, z)))),
  };
}

export function destination(
  start: GeographicPosition,
  toward: GeographicPosition,
  distance: number,
  radius: number,
): GeographicPosition {
  const latitude1 = Angle.toRadians(start.latitude);
  const longitude1 = Angle.toRadians(start.longitude);
  const latitude2 = Angle.toRadians(toward.latitude);
  const longitude2 = Angle.toRadians(toward.longitude);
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
    longitude: Angle.toDegrees(longitude),
    latitude: Angle.toDegrees(latitude),
  };
}

export function longitudeSpanForAngularDistance(
  latitude: number,
  angularDistance: number,
): number {
  const latitudeRadians = Angle.toRadians(latitude);
  const ratio = Math.sin(angularDistance) / Math.cos(latitudeRadians);
  return ratio >= 1 ? Math.PI : Math.asin(ratio);
}
