"use client";

import type { PresetScenario } from "@/lib/types";

interface ScenarioSelectorProps {
  presets: PresetScenario[];
  activePresetId: string | null;
  isLoading: boolean;
  onSelectPreset: (preset: PresetScenario) => void;
  onStartCustomCheck: () => void;
}

export function ScenarioSelector({
  presets,
  activePresetId,
  isLoading,
  onSelectPreset,
  onStartCustomCheck,
}: ScenarioSelectorProps) {
  return (
    <section
      aria-label="Test Scenarios and Custom Check"
      className="print:hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-sm"
    >
      {presets.map((preset) => {
        const isActive = activePresetId === preset.id;
        const isSafe = preset.expectedVerdict === "SAFE";
        return (
          <button
            key={preset.id}
            type="button"
            aria-pressed={isActive}
            onClick={() => onSelectPreset(preset)}
            disabled={isLoading}
            className={`text-left rounded-md px-3.5 py-2.5 flex flex-col gap-1 border transition-colors duration-150 ease-out cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
              isActive
                ? "bg-light-surface-container-low border-light-primary"
                : "bg-light-surface-container-lowest border-light-outline-variant hover:border-light-primary hover:bg-light-surface-container-low"
            }`}
          >
            <div className="flex items-center justify-between gap-2 w-full">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-label-sm uppercase ${
                  isSafe
                    ? "bg-safe-container text-on-safe-container"
                    : "bg-light-error-container text-light-on-error-container"
                }`}
              >
                {preset.tag}
              </span>
              {isActive && (
                <span className="font-label text-label-sm text-light-primary">Active</span>
              )}
            </div>
            <span className="font-label text-label-lg text-light-on-surface">
              {preset.shortTitle}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant truncate w-full">
              {preset.recruiterEmail}
            </span>
          </button>
        );
      })}

      <button
        type="button"
        aria-pressed={activePresetId === "custom"}
        onClick={onStartCustomCheck}
        className={`text-left rounded-md px-3.5 py-2.5 flex flex-col gap-1 border border-dashed transition-colors duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
          activePresetId === "custom"
            ? "bg-light-surface-container-low border-light-primary"
            : "bg-light-surface-container-lowest border-light-primary/50 hover:border-light-primary hover:bg-light-surface-container-low"
        }`}
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-surface-container text-light-primary font-label text-label-sm uppercase">
            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
              edit_square
            </span>
            CUSTOM INPUT
          </span>
          {activePresetId === "custom" && (
            <span className="font-label text-label-sm text-light-primary">Active</span>
          )}
        </div>
        <span className="font-label text-label-lg text-light-primary">+ New Custom Check</span>
        <span className="font-body text-body-sm text-light-on-surface-variant truncate w-full">
          Paste email, link, text, or image
        </span>
      </button>
    </section>
  );
}
