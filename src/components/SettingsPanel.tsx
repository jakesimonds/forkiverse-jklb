/**
 * SettingsPanel - Settings for Forkiverse JKLB
 *
 * Feed config (algorithm, post count) lives on the Middle card.
 */

import { useSettings } from '../lib/SettingsContext';

/**
 * Toggle Switch Component
 */
function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex items-center justify-between cursor-pointer">
      <span className="text-[var(--memphis-text)]">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
          checked ? 'bg-[var(--memphis-cyan)]' : 'bg-[var(--memphis-border)]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </label>
  );
}


/**
 * Post Text Size Settings (Small / Medium / Large)
 */
function TextSizeSettings() {
  const { settings, updateFeed } = useSettings();

  return (
    <div className="flex items-center justify-between">
      <span className="text-[var(--memphis-text)]">Text Size</span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => updateFeed({ postTextSize: 'small' })}
          className={`px-3 py-1 text-sm rounded-l-md border transition-colors ${
            settings.feed.postTextSize === 'small'
              ? 'bg-[var(--memphis-cyan)] text-[var(--memphis-bg)] border-[var(--memphis-cyan)]'
              : 'bg-[var(--memphis-bg)] text-[var(--memphis-text-muted)] border-[var(--memphis-border)] hover:border-[var(--memphis-cyan)]'
          }`}
        >
          Small
        </button>
        <button
          type="button"
          onClick={() => updateFeed({ postTextSize: 'medium' })}
          className={`px-3 py-1 text-sm border transition-colors ${
            settings.feed.postTextSize === 'medium'
              ? 'bg-[var(--memphis-cyan)] text-[var(--memphis-bg)] border-[var(--memphis-cyan)]'
              : 'bg-[var(--memphis-bg)] text-[var(--memphis-text-muted)] border-[var(--memphis-border)] hover:border-[var(--memphis-cyan)]'
          }`}
        >
          Medium
        </button>
        <button
          type="button"
          onClick={() => updateFeed({ postTextSize: 'large' })}
          className={`px-3 py-1 text-sm rounded-r-md border transition-colors ${
            settings.feed.postTextSize === 'large'
              ? 'bg-[var(--memphis-cyan)] text-[var(--memphis-bg)] border-[var(--memphis-cyan)]'
              : 'bg-[var(--memphis-bg)] text-[var(--memphis-text-muted)] border-[var(--memphis-border)] hover:border-[var(--memphis-cyan)]'
          }`}
        >
          Large
        </button>
      </div>
    </div>
  );
}

/**
 * Tutorial Toggle
 */
function TutorialSettings() {
  const { settings, updateTutorial } = useSettings();

  return (
    <Toggle
      checked={settings.tutorial}
      onChange={(checked) => updateTutorial(checked)}
      label="Tutorial cards"
    />
  );
}

/**
 * SettingsPanel - Clean, minimal settings UI
 * Feed config (algorithm, post count) is on the Middle card.
 */
export function SettingsPanel() {
  return (
    <div className="space-y-6">
      {/* 1. Tutorial */}
      <TutorialSettings />

      {/* 2. Text Size */}
      <TextSizeSettings />
    </div>
  );
}
