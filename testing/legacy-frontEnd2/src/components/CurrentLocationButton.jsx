import { CheckCircle2, LocateFixed, LoaderCircle } from "lucide-react";
import { useState } from "react";

const locationErrorMessage = (error) => {
  if (error?.code === 1)
    return "Location access was blocked. Allow it in your browser settings and try again.";
  if (error?.code === 2)
    return "Your position is unavailable. Check GPS or network access and try again.";
  if (error?.code === 3)
    return "Location took too long. Move to an open area and try again.";
  return "We could not read your location. Please try again.";
};

export default function CurrentLocationButton({ coordinates, onLocation }) {
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const captured = Array.isArray(coordinates) && coordinates.length === 2;

  const locate = () => {
    setError("");
    if (!navigator.geolocation) {
      setError("This browser does not support device location.");
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextCoordinates = [
          position.coords.longitude,
          position.coords.latitude,
        ];
        onLocation({
          coordinates: nextCoordinates,
          accuracyMeters: Math.round(position.coords.accuracy || 0),
        });
        setLocating(false);
      },
      (locationError) => {
        setError(locationErrorMessage(locationError));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  return (
    <div className={`current-location ${captured ? "is-captured" : ""}`}>
      <button type="button" onClick={locate} disabled={locating}>
        <span className="current-location__icon">
          {locating ? (
            <LoaderCircle className="spin" size={20} />
          ) : captured ? (
            <CheckCircle2 size={20} />
          ) : (
            <LocateFixed size={20} />
          )}
        </span>
        <span>
          <strong>
            {locating
              ? "Finding your location…"
              : captured
                ? "Current location selected"
                : "Use my current location"}
          </strong>
          <small>
            {captured
              ? "GPS pin saved · tap to update"
              : "Uses your device GPS for an accurate pickup point"}
          </small>
        </span>
      </button>
      {error ? (
        <p className="current-location__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export { locationErrorMessage };
