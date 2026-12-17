import type { FontChoice, FontId } from '../model/types';
import { CUSTOM_FONT_ID, FONT_OPTIONS } from '../themes/fonts';

const FONT_GROUPS = [
  { label: 'TeX fonts', options: FONT_OPTIONS.filter((option) => option.source === 'tex') },
  {
    label: 'Windows system fonts',
    options: FONT_OPTIONS.filter((option) => option.source === 'system'),
  },
  { label: 'Web / Google fonts', options: FONT_OPTIONS.filter((option) => option.source === 'web') },
];

export function FontPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: FontChoice | undefined;
  onChange: (next: FontChoice | undefined) => void;
}) {
  return (
    <>
      <label className="field">
        <span className="field-label">{label}</span>
        <select
          value={value?.family ?? ''}
          onChange={(event) => {
            const id = event.target.value;
            if (!id) {
              onChange(undefined);
            } else if (id === CUSTOM_FONT_ID) {
              onChange({ family: CUSTOM_FONT_ID, custom: value?.custom ?? '' });
            } else {
              onChange({ family: id as FontId });
            }
          }}
        >
          <option value="">Inherit from theme</option>
          {FONT_GROUPS.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          ))}
          <option value={CUSTOM_FONT_ID}>Custom family…</option>
        </select>
      </label>
      {value?.family === CUSTOM_FONT_ID ? (
        <label className="field">
          <span className="field-label">Custom family name</span>
          <input
            value={value.custom ?? ''}
            placeholder="e.g. Bahnschrift"
            spellCheck={false}
            onChange={(event) =>
              onChange({ family: CUSTOM_FONT_ID, custom: event.target.value })
            }
          />
        </label>
      ) : null}
    </>
  );
}
