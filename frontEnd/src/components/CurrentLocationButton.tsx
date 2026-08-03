import { CheckCircle2, LocateFixed, LoaderCircle } from "lucide-react";
import { useState } from "react";

export function locationErrorMessage(error: GeolocationPositionError) {
  if (error.code === 1)
    return "Location access was blocked. Allow it in your browser settings and try again.";
  if (error.code === 2)
    return "Your position is unavailable. Check GPS or network access and try again.";
  if (error.code === 3)
    return "Location took too long. Move to an open area and try again.";
  return "We could not read your location. Please try again.";
}

export default function CurrentLocationButton({
  coordinates,
  onLocation,
}: {
  coordinates?: [number, number] | null;
  onLocation: (value: {
    coordinates: [number, number];
    accuracyMeters: number;
  }) => void;
}) {
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const locate = () => {
    setError("");
    if (!navigator.geolocation)
      return setError("This browser does not support device location.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        onLocation({
          coordinates: [coords.longitude, coords.latitude],
          accuracyMeters: Math.round(coords.accuracy || 0),
        });
        setLocating(false);
      },
      (cause) => {
        setError(locationErrorMessage(cause));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };
  return (
    <div className={`current-location ${coordinates ? "is-captured" : ""}`}>
      <button type="button" onClick={locate} disabled={locating}>
        <span>
          {locating ? (
            <LoaderCircle className="spin" />
          ) : coordinates ? (
            <CheckCircle2 />
          ) : (
            <LocateFixed />
          )}
        </span>
        <span>
          <strong>
            {locating
              ? "Finding your location…"
              : coordinates
                ? "Current location selected"
                : "Use my current location"}
          </strong>
          <small>
            {coordinates
              ? "GPS pin saved · tap to update"
              : "Uses your device GPS for an accurate point"}
          </small>
        </span>
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
