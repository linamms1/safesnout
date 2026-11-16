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

// ---------------------------------------------------------------------------
// Safety checker (Phase 3)
// ---------------------------------------------------------------------------

/** A plant photo can only be called "safe" when the top Pl@ntNet candidate scores at least this. */
export const PLANT_CONFIDENCE_MIN = 0.6;

/** Any plant candidate scoring at least this that is toxic or mild triggers a "might be" warning. */
export const CANDIDATE_WARN_MIN = 0.15;

/** How many Pl@ntNet candidates to request and consider. */
export const PLANT_MAX_CANDIDATES = 10;

/** Open Pet Food Facts results are reused from product_cache for this many days. */
export const PRODUCT_CACHE_DAYS = 30;

/** "Not found" answers are cached for a shorter time, so newly added products show up. */
export const PRODUCT_NOT_FOUND_CACHE_DAYS = 3;

/** Photos are resized in the browser to fit this many pixels on the longest side. */
export const PHOTO_MAX_DIMENSION = 1600;

/** Largest photo the server accepts for a safety check, in bytes. */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

/** How many past checks the Safety History page lists. */
export const SAFETY_HISTORY_LIMIT = 100;
