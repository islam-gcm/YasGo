import { Move, ZoomIn } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { endpoint } from "../lib/api";
import { Button, Modal } from "./ui";

export function avatarSource(value?: string | null) {
  if (!value) return null;
  if (/^(https?:|data:|blob:)/.test(value)) return value;
  return endpoint(value.replace(/^\/api\/v1/, ""));
}

export function AvatarContent({
  name,
  avatarUrl,
}: {
  name?: string;
  avatarUrl?: string | null;
}) {
  const source = avatarSource(avatarUrl);
  if (source) return <img src={source} alt="" />;
  return (
    <>
      {(name || "YG")
        .split(" ")
        .map((part) => part[0])
        .slice(0, 2)
        .join("")}
    </>
  );
}

type Point = { x: number; y: number };

export function AvatarEditor({
  file,
  busy,
  onCancel,
  onChooseAnother,
  onSave,
}: {
  file: File | null;
  busy: boolean;
  onCancel: () => void;
  onChooseAnother?: () => void;
  onSave: (file: File) => Promise<void>;
}) {
  const [source, setSource] = useState("");
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [frameSize, setFrameSize] = useState(280);
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState<Point>({ x: 0, y: 0 });
  const [processing, setProcessing] = useState(false);
  const imageRef = useRef<HTMLImageElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<
    | { pointerId: number; startX: number; startY: number; origin: Point }
    | undefined
  >(undefined);

  useEffect(() => {
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setSource(objectUrl);
    setDimensions({ width: 0, height: 0 });
    setZoom(1);
    setPosition({ x: 0, y: 0 });
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const resize = () => setFrameSize(frame.clientWidth || 280);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [file]);

  const baseScale = dimensions.width
    ? Math.max(frameSize / dimensions.width, frameSize / dimensions.height)
    : 1;
  const displayWidth = dimensions.width * baseScale * zoom;
  const displayHeight = dimensions.height * baseScale * zoom;

  function clamp(point: Point, nextZoom = zoom) {
    const width = dimensions.width * baseScale * nextZoom;
    const height = dimensions.height * baseScale * nextZoom;
    return {
      x: Math.max(
        -(width - frameSize) / 2,
        Math.min((width - frameSize) / 2, point.x),
      ),
      y: Math.max(
        -(height - frameSize) / 2,
        Math.min((height - frameSize) / 2, point.y),
      ),
    };
  }

  function startDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!dimensions.width) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: position,
    };
  }

  function drag(event: React.PointerEvent<HTMLDivElement>) {
    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    setPosition(
      clamp({
        x: active.origin.x + event.clientX - active.startX,
        y: active.origin.y + event.clientY - active.startY,
      }),
    );
  }

  async function applyPhoto() {
    const image = imageRef.current;
    if (!image || !dimensions.width || !file) return;
    setProcessing(true);
    try {
      const scale = baseScale * zoom;
      const sourceSize = frameSize / scale;
      const sourceX = (dimensions.width - sourceSize) / 2 - position.x / scale;
      const sourceY = (dimensions.height - sourceSize) / 2 - position.y / scale;
      const canvas = document.createElement("canvas");
      canvas.width = 720;
      canvas.height = 720;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Photo editor is unavailable.");
      context.drawImage(
        image,
        sourceX,
        sourceY,
        sourceSize,
        sourceSize,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (result) =>
            result
              ? resolve(result)
              : reject(new Error("Photo export failed.")),
          "image/jpeg",
          0.9,
        ),
      );
      const outputName = `${file.name.replace(/\.[^.]+$/, "") || "profile-photo"}.jpg`;
      await onSave(new File([blob], outputName, { type: "image/jpeg" }));
    } finally {
      setProcessing(false);
    }
  }

  return (
    <Modal open={Boolean(file)} title="Adjust profile photo" onClose={onCancel}>
      <div className="avatar-editor">
        <div
          ref={frameRef}
          className="avatar-editor__frame"
          role="img"
          aria-label="Profile photo crop preview"
          onPointerDown={startDrag}
          onPointerMove={drag}
          onPointerUp={() => (dragRef.current = undefined)}
          onPointerCancel={() => (dragRef.current = undefined)}
        >
          {source && (
            <img
              ref={imageRef}
              src={source}
              alt=""
              draggable={false}
              onLoad={(event) =>
                setDimensions({
                  width: event.currentTarget.naturalWidth,
                  height: event.currentTarget.naturalHeight,
                })
              }
              style={{
                width: displayWidth || undefined,
                height: displayHeight || undefined,
                transform: `translate(calc(-50% + ${position.x}px), calc(-50% + ${position.y}px))`,
              }}
            />
          )}
          <span className="avatar-editor__guide" aria-hidden="true" />
          <span className="avatar-editor__move" aria-hidden="true">
            <Move size={16} /> Drag to position
          </span>
        </div>
        <label className="avatar-editor__zoom">
          <ZoomIn size={18} />
          <span>Zoom</span>
          <input
            aria-label="Photo zoom"
            type="range"
            min="1"
            max="3"
            step="0.01"
            value={zoom}
            onChange={(event) => {
              const nextZoom = Number(event.target.value);
              setZoom(nextZoom);
              setPosition((current) => clamp(current, nextZoom));
            }}
          />
        </label>
        <p className="avatar-editor__hint">
          The area inside the circle will be used across your YasGo account.
        </p>
        <div className="avatar-editor__actions">
          <Button
            type="button"
            variant="secondary"
            onClick={onChooseAnother || onCancel}
          >
            Choose another
          </Button>
          <Button
            type="button"
            busy={busy || processing}
            disabled={!dimensions.width}
            onClick={applyPhoto}
          >
            Use this photo
          </Button>
        </div>
      </div>
    </Modal>
  );
}
