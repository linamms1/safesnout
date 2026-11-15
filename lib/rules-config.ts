/**
 * SafeSnout rule thresholds and tunable constants.
 *
 * Every rule threshold in the app lives in this one file so the team can tune
 * behavior without hunting through code. Later phases add their thresholds here
 * (appetite baseline, species rules, plant confidence, refill window, ...).
 */

/** Pet color coding, used consistently on tabs, cards, and charts. */
export const PET_COLORS = {
  dog: {
    label: "Dog",
    /** Solid accent (tabs, chart lines). Passes 4.5:1 contrast on white text. */
    solid: "#1d4ed8", // blue-700
    soft: "#dbeafe", // blue-100
    text: "#1e3a8a", // blue-900
  },
  cat: {
    label: "Cat",
    solid: "#c2410c", // orange-700
    soft: "#ffedd5", // orange-100
    text: "#7c2d12", // orange-900
  },
} as const;

/** Species supported by SafeSnout. Dogs and cats only. */
export const SUPPORTED_SPECIES = ["dog", "cat"] as const;

/** Debounce for refreshing the screen after a Realtime change, in milliseconds. */
export const REALTIME_REFRESH_DEBOUNCE_MS = 250;

/** Minimum touch target size in CSS pixels (accessibility rule). */
export const MIN_TOUCH_TARGET_PX = 44;

/** History tab: how many days of logs to show per pet (newest first). */
export const HISTORY_DAYS_DEFAULT = 60;

/** How long the "Undo" toast stays after logging a meal, in milliseconds. */
export const UNDO_TOAST_MS = 8000;
