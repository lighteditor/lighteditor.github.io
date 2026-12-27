import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { presets } from '../data/looks.json';
import { flatten } from '../engine/presetFiles';
import { scalePresetSettings } from '../engine/enhance';
import { change } from '../engine/developHelpers';
import { specDefaults, readUserPresets, type UserPreset } from '../engine/userPresets';
import type { Settings } from '../engine/develop';
import { useEditorStore as store } from '../store/useEditorStore';
import { useUiExtras } from '../store/useUiExtras';
import { AdjustmentSlider } from './AdjustmentSlider';

export function DevelopUserPresets({ d }: { d: Settings }) {
  const [customName, setCustomName] = useState('');
  const [userPresets, setUserPresets] = useState<UserPreset[]>(readUserPresets);
  const presetAmount = useUiExtras((s) => s.presetAmount);
  const setPresetAmount = useUiExtras((s) => s.setPresetAmount);

  return (
    <>
      <AdjustmentSlider
        id="preset-amount"
        label="Amount"
        min={0}
        max={200}
        defaultValue={100}
        unit="%"
        value={presetAmount}
        onChange={setPresetAmount}
        onCommit={() => {}}
        onReset={() => setPresetAmount(100)}
      />
      <div className="user-preset-save">
        <input
          aria-label="Custom preset name"
          placeholder="Save current as preset…"
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
        />
        <button
          className="btn-secondary"
          disabled={!customName.trim() || !Object.keys(d).length}
          onClick={() => {
            const next = [
              ...userPresets,
              {
                id: 'u-' + Date.now().toString(36),
                name: customName.trim(),
                settings: structuredClone(d),
              },
            ];
            setUserPresets(next);
            try {
              localStorage.setItem('luma-user-presets', JSON.stringify(next));
            } catch {
              /* private mode */
            }
            setCustomName('');
            store.getState().showToast('Custom preset saved');
          }}
        >
          Save
        </button>
      </div>
      {userPresets.map((p) => (
        <div className="user-preset-row" key={p.id}>
          <button
            className="btn-secondary"
            onClick={() =>
              change(scalePresetSettings(p.settings, specDefaults, presetAmount), p.name)
            }
          >
            {p.name}
          </button>
          <button
            className="tb-btn"
            aria-label={`Delete preset ${p.name}`}
            onClick={() => {
              const next = userPresets.filter((x) => x.id !== p.id);
              setUserPresets(next);
              try {
                localStorage.setItem('luma-user-presets', JSON.stringify(next));
              } catch {
                /* ignore */
              }
            }}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      <p className="inspector-hint">Apply a LightCraft preset scaled by Amount. Undo to compare.</p>
      {presets.map((p) => (
        <button
          key={p.id}
          className="btn-secondary"
          onClick={() =>
            change(scalePresetSettings(flatten(p.settings), specDefaults, presetAmount), p.name)
          }
        >
          {p.name}
        </button>
      ))}
    </>
  );
}
