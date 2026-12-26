import { useState } from 'react';
import { NumberInput } from './ui';

const PRESETS = [1, 2, 3, 4, 6, 12];

export default function RepeatEvery({ value, onChange }: { value: number; onChange: (every: number) => void }) {
  const [custom, setCustom] = useState(!PRESETS.includes(value));

  return (
    <div className="row-tight">
      <select
        value={custom ? 'custom' : String(value)}
        onChange={(event) => {
          if (event.target.value === 'custom') return setCustom(true);
          setCustom(false);
          onChange(Number(event.target.value));
        }}
      >
        <option value="1">Every month</option>
        <option value="2">Every 2 months</option>
        <option value="3">Every 3 months</option>
        <option value="4">Every 4 months</option>
        <option value="6">Every 6 months</option>
        <option value="12">Every year</option>
        <option value="custom">Custom…</option>
      </select>
      {custom && (
        <>
          every <NumberInput integer value={value} onChange={(months) => onChange(Math.max(1, Math.min(120, months || 1)))} style={{ width: 60 }} /> months
        </>
      )}
    </div>
  );
}
