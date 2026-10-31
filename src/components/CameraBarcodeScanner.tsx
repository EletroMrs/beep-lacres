import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

interface NativeBarcodeDetector {
  detect(source: HTMLCanvasElement): Promise<{ rawValue: string }[]>;
}
type NativeBarcodeConstructor = new (options: { formats: string[] }) => NativeBarcodeDetector;

interface Props {
  onScan: (code: string) => void;
  onClose: () => void;
}

export function CameraBarcodeScanner({ onScan, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let acquired: MediaStream | null = null;
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Câmera indisponível neste navegador. Use o leitor ou digite o lacre.");
      return;
    }
    // Inicializa a câmera traseira
    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: "environment",
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
      })
      .then((s) => {
        if (!active) {
          s.getTracks().forEach((track) => track.stop());
          return;
        }
        acquired = s;
        setStream(s);
        if (videoRef.current) {
          videoRef.current.srcObject = s;
        }
      })
      .catch((err) => {
        console.error("Erro ao acessar a câmera:", err);
        setError("Não foi possível acessar a câmera traseira.");
      });

    return () => {
      active = false;
      acquired?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (!stream) return;
    let active = true;

    const BarcodeDetectorClass = (window as Window & { BarcodeDetector?: NativeBarcodeConstructor })
      .BarcodeDetector;
    let detector: NativeBarcodeDetector | null = null;
    if (BarcodeDetectorClass) {
      try {
        detector = new BarcodeDetectorClass({
          formats: ["code_128", "code_39", "ean_13", "qr_code"],
        });
      } catch (err) {
        console.error("Falha ao criar BarcodeDetector:", err);
      }
    }

    if (!detector) {
      stream.getTracks().forEach((track) => track.stop());
      setError(
        "A leitura por câmera não está disponível neste navegador. Use o leitor ou digite o lacre.",
      );
      return;
    }
    const checkFrame = async () => {
      if (!active || !videoRef.current || !canvasRef.current || !detector) return;

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext("2d");

      if (video.readyState === video.HAVE_ENOUGH_DATA && ctx) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        try {
          const barcodes = await detector.detect(canvas);
          if (!active) return;
          if (barcodes.length > 0) {
            const code = barcodes[0].rawValue;
            if (code) {
              active = false;
              onScan(code);
              return;
            }
          }
        } catch (err) {
          console.error("Erro na detecção de código de barras:", err);
        }
      }

      if (active) {
        requestAnimationFrame(checkFrame);
      }
    };

    if (detector) {
      requestAnimationFrame(checkFrame);
    }

    return () => {
      active = false;
    };
  }, [stream, onScan]);

  return (
    <div className="relative mt-3 overflow-hidden rounded-lg border border-panel-border bg-black aspect-[4/3] max-w-sm mx-auto">
      {error ? (
        <div className="flex h-full flex-col items-center justify-center p-4 text-center">
          <p className="text-xs text-danger mb-3">{error}</p>
          <button
            type="button"
            onClick={onClose}
            className="rounded bg-brand px-3 py-1.5 text-xs text-brand-foreground hover:bg-brand/90 transition"
          >
            Fechar câmera
          </button>
        </div>
      ) : (
        <>
          <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
          <canvas ref={canvasRef} className="hidden" />

          {/* Overlay de mira do leitor ("frechinha quadrada") */}
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40">
            {/* Viewport do Scanner */}
            <div className="relative w-40 h-40 border border-white/20 rounded bg-transparent">
              {/* Marcadores de cantos */}
              <div className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-brand" />
              <div className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-brand" />
              <div className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-brand" />
              <div className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-brand" />

              {/* Linha horizontal laser vermelha */}
              <div className="absolute left-0 w-full h-[1.5px] bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.8)] animate-[scan_2s_infinite_linear]" />
            </div>

            <p className="mt-2.5 text-[11px] text-white/80 bg-black/60 px-2 py-0.5 rounded">
              Aponte para o código do lacre
            </p>
          </div>

          <div className="absolute top-2 right-2 flex gap-1.5">
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar câmera"
              className="rounded-full bg-black/65 p-1.5 text-white hover:bg-black/85 transition"
            >
              <X size={14} />
            </button>
          </div>
        </>
      )}

      <style>{`
        @keyframes scan {
          0%, 100% { top: 5%; }
          50% { top: 95%; }
        }
      `}</style>
    </div>
  );
}
