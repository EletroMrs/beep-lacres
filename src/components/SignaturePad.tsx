import { useEffect, useRef, useState } from "react";
import { Eraser } from "lucide-react";

interface Props {
  value?: string;
  onChange: (dataUrl: string | undefined) => void;
  label?: string;
}

export function SignaturePad({ value, onChange, label }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [hasInk, setHasInk] = useState(!!value);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#0b1220";
    ctx.fillRect(0, 0, c.width, c.height);
    if (value) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0);
      img.src = value;
      setHasInk(true);
    }
  }, [value]);

  function pos(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) * c.width) / rect.width, y: ((e.clientY - rect.top) * c.height) / rect.height };
  }
  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    drawingRef.current = true;
    const c = canvasRef.current!;
    const ctx = c.getContext("2d")!;
    const { x, y } = pos(e);
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    c.setPointerCapture(e.pointerId);
  }
  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const c = canvasRef.current!;
    const ctx = c.getContext("2d")!;
    const { x, y } = pos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasInk(true);
  }
  function up() {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const c = canvasRef.current!;
    onChange(c.toDataURL("image/png"));
  }
  function clear() {
    const c = canvasRef.current!;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#0b1220";
    ctx.fillRect(0, 0, c.width, c.height);
    setHasInk(false);
    onChange(undefined);
  }

  return (
    <div>
      {label && <div className="mb-1 text-sm text-muted-foreground">{label}</div>}
      <div className="rounded-md border border-panel-border bg-panel-elev p-2">
        <canvas
          ref={canvasRef}
          width={600}
          height={180}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerLeave={up}
          className="w-full touch-none rounded"
        />
        <div className="mt-2 flex items-center justify-between text-xs">
          <span className={hasInk ? "text-success" : "text-muted-foreground"}>
            {hasInk ? "Assinatura capturada" : "Assine aqui"}
          </span>
          <button type="button" onClick={clear} className="flex items-center gap-1 text-muted-foreground hover:text-foreground">
            <Eraser size={14} /> Limpar
          </button>
        </div>
      </div>
    </div>
  );
}
