import { UnitVector3 } from "./UnitVector3.ts";
import { Vector3 } from "./Vector3.ts";
import { Angle } from "./Angle.ts";

export type GeographicPosition = { longitude: number; latitude: number };

export class SphericalCoordinates {
  static geographicDelta(
    start: GeographicPosition,
    end: GeographicPosition,
  ): GeographicPosition {
    let longitudeDelta = (end.longitude - start.longitude) % 360;
    if (longitudeDelta > 180) longitudeDelta -= 360;
    if (longitudeDelta < -180) longitudeDelta += 360;

    return {
      longitude: longitudeDelta,
      latitude: end.latitude - start.latitude,
    };
  }

  static toUnitVector(position: GeographicPosition): UnitVector3 {
    const longitudeRadians = Angle.toRadians(position.longitude);
    const latitudeRadians = Angle.toRadians(position.latitude);
    const latitudeRadius = Math.cos(latitudeRadians);

    return UnitVector3.normalized(new Vector3(
      latitudeRadius * Math.cos(longitudeRadians),
      latitudeRadius * Math.sin(longitudeRadians),
      Math.sin(latitudeRadians),
    ));
  }

  static fromUnitVector(vector: UnitVector3): GeographicPosition {
    const { x, y, z } = vector.toPrimitive();
    return {
      longitude: Angle.toDegrees(Math.atan2(y, x)),
      latitude: Angle.toDegrees(Math.asin(Math.min(1, Math.max(-1, z)))),
    };
  }

  static destination(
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
}
