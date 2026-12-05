'use client';

import { Flame } from 'lucide-react';
import Button from '@/components/ui/Button';
import { BIG_INPUT_CLS, BackButton, Chip, ErrorText, StepHeader } from './ui';

const STEPS_PRESETS = [5000, 8000, 10000, 12000, 15000];

export default function StepsStep({
  steps,
  onChange,
  onBack,
  onSubmit,
  error,
}: {
  steps: string;
  onChange: (value: string) => void;
  onBack: () => void;
  onSubmit: () => void;
  error: string | null;
}) {
  const n = parseInt(steps);
  const valid = Number.isInteger(n) && n > 0 && n <= 200000;

  return (
    <div className="animate-fade-in flex flex-col gap-4">
      <StepHeader title="Passos do dia" subtitle="Informe o total de passos registrado no seu smartwatch" />

      <div className="flex gap-1.5 flex-wrap">
        {STEPS_PRESETS.map((p) => (
          <Chip key={p} active={steps === String(p)} onClick={() => onChange(String(p))}>
            {p.toLocaleString('pt-BR')}
          </Chip>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <input
          inputMode="numeric"
          value={steps}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="8500"
          aria-label="Passos do dia"
          className={BIG_INPUT_CLS}
        />
        <span className="text-[13px] text-zinc-400 dark:text-zinc-500 font-medium flex-shrink-0">passos</span>
      </div>

      <p className="text-[11px] text-zinc-400 dark:text-zinc-500 leading-relaxed">
        Informe o total do dia. Se já houver passos registrados nesta data, eles serão substituídos. O cálculo considera só
        o gasto extra dos passos, acima do repouso.
      </p>

      {error && <ErrorText>{error}</ErrorText>}

      <div className="flex gap-2 pt-1">
        <BackButton onClick={onBack} />
        <Button onClick={onSubmit} disabled={!valid} variant="primary" className="flex-1 gap-2">
          <Flame size={14} />
          Calcular kcal
        </Button>
      </div>
    </div>
  );
}
