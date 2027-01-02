'use client';

import { useEffect, useRef, useState } from 'react';
import { ScanBarcode, Search, X } from 'lucide-react';
import Button from '@/components/ui/Button';
import { isValidBarcode, portionOf, type BarcodeProduct } from '@/lib/food-barcode';
import type { FoodQuality } from '@/lib/food-quality';

export interface BarcodeFood extends FoodQuality {
  name: string;
  quantity: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  hydration_ml: number;
}

const field = 'w-full h-11 rounded-xl border border-zinc-200 dark:border-zinc-700/60 bg-zinc-50 dark:bg-zinc-800/60 px-4 text-[14px] tabular-nums text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30';

/** Packaged food by barcode: camera or typed digits, then the amount eaten. */
export default function BarcodeInput({ onFood }: { onFood: (food: BarcodeFood) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [scanning, setScanning] = useState(false);
  const [code, setCode] = useState('');
  const [product, setProduct] = useState<BarcodeProduct | null>(null);
  const [grams, setGrams] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function lookup(value: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/food/barcode?code=${encodeURIComponent(value)}`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.error ?? 'Não foi possível buscar o produto.');
      setProduct(data as BarcodeProduct);
      setGrams(String(data.servingG ?? 100));
    } catch (e) {
      setError(e instanceof TypeError ? 'Sem conexão. Tente novamente.' : e instanceof Error ? e.message : 'Erro ao buscar.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!scanning) return;
    let stopped = false;
    let controls: { stop: () => void } | null = null;
    (async () => {
      try {
        // Loaded only here: the decoder is large. The native BarcodeDetector
        // doesn't exist on the iPhone, so it can't be the only option.
        const { BrowserMultiFormatOneDReader } = await import('@zxing/browser');
        if (stopped || !videoRef.current) return;
        const started = await new BrowserMultiFormatOneDReader().decodeFromConstraints(
          { video: { facingMode: 'environment' } },
          videoRef.current,
          (result) => {
            const text = result?.getText();
            if (stopped || !text || !isValidBarcode(text)) return;
            stopped = true;
            controls?.stop();
            setScanning(false);
            setCode(text);
            void lookup(text);
          },
        );
        controls = started;
        if (stopped) started.stop();
      } catch {
        if (stopped) return;
        setScanning(false);
        setError('Não consegui abrir a câmera. Permita o acesso ou digite os números do código.');
      }
    })();
    return () => { stopped = true; controls?.stop(); };
  }, [scanning]);

  if (product) {
    const g = Number(grams.replace(',', '.'));
    const valid = g > 0 && g <= 5000;
    const portion = portionOf(product, valid ? g : 0);
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-semibold text-zinc-800 dark:text-zinc-100">{product.name}</p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{product.calories} kcal por 100 g ou ml · Open Food Facts, confira com o rótulo</p>
          </div>
          <button type="button" onClick={() => { setProduct(null); setCode(''); }} aria-label="Escolher outro produto" className="h-9 w-9 flex items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800">
            <X size={15} />
          </button>
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-[12px] font-medium text-zinc-600 dark:text-zinc-300">Quanto você comeu (g ou ml)</span>
          <input type="text" inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} className={field} />
        </label>
        <p className="text-[13px] tabular-nums text-zinc-600 dark:text-zinc-300">
          <strong className="text-emerald-600 dark:text-emerald-400">{portion.calories} kcal</strong> · P {portion.protein} g · C {portion.carbs} g · G {portion.fat} g
        </p>
        <Button
          disabled={!valid}
          className="w-full"
          onClick={() => onFood({
            name: product.name,
            quantity: `${g.toLocaleString('pt-BR')} g`,
            ...portion,
            food_group: null,
            ultra_processed: product.ultra_processed,
            hydration_ml: 0,
          })}
        >
          Adicionar
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {scanning ? (
        <div className="relative rounded-2xl overflow-hidden bg-black h-48">
          <video ref={videoRef} muted playsInline className="h-full w-full object-cover" />
          <div className="absolute inset-x-8 top-1/2 h-0.5 bg-emerald-400" aria-hidden />
          <button type="button" onClick={() => setScanning(false)} aria-label="Fechar câmera" className="absolute top-2 right-2 h-9 w-9 rounded-full bg-black/60 text-white flex items-center justify-center">
            <X size={15} />
          </button>
        </div>
      ) : (
        <Button onClick={() => { setError(null); setScanning(true); }} disabled={loading} className="w-full gap-2">
          <ScanBarcode size={16} /> Ler com a câmera
        </Button>
      )}
      <form onSubmit={(e) => { e.preventDefault(); setScanning(false); void lookup(code); }} className="flex gap-2">
        <input
          type="text" inputMode="numeric" value={code} aria-label="Números do código de barras"
          onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 13)); setError(null); }}
          placeholder="Ou digite os números" className={field}
        />
        <Button type="submit" variant="secondary" loading={loading} disabled={code.length < 8} aria-label="Buscar produto"><Search size={15} /></Button>
      </form>
      {error && <p role="alert" className="text-[12px] text-red-500 dark:text-red-400 text-center">{error}</p>}
    </div>
  );
}
