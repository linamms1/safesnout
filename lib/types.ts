export type MemberRole = "owner" | "member";
export type Species = "dog" | "cat";
export type WeightUnit = "lb" | "kg";

export interface Household {
  id: string;
  name: string;
  timezone: string;
  is_demo: boolean;
  demo_key: string | null;
}

export interface Member {
  id: string;
  household_id: string;
  user_id: string | null;
  role: MemberRole;
  display_name: string;
  email: string;
  notify_email: boolean;
}

export interface Pet {
  id: string;
  household_id: string;
  name: string;
  species: Species;
  breed: string | null;
  birth_date: string | null;
  birth_date_is_estimate: boolean;
  sex: string | null;
  target_weight: number | null;
  weight_unit: WeightUnit;
  photo_url: string | null;
  notes: string | null;
  created_at: string;
}

export interface PetAllergy {
  id: string;
  pet_id: string;
  ingredient_term: string;
  source: "owner_entered" | "flare_up_investigation";
  created_at: string;
}

export interface Invite {
  id: string;
  household_id: string;
  email: string;
  token: string;
  status: "pending" | "accepted" | "revoked";
  created_by: string | null;
  created_at: string;
}

export type AmountEaten = "all" | "most" | "half" | "little" | "none";
export type HealthEventType =
  | "vomiting"
  | "diarrhea"
  | "stool_issue"
  | "hairball"
  | "allergic_flare_up"
  | "scratching"
  | "lethargy"
  | "other";
export type CareTaskKind = "grooming" | "dental" | "nails" | "other";

export interface FeedingPlan {
  id: string;
  household_id: string;
  pet_id: string;
  label: string | null;
  food_name: string;
  food_barcode: string | null;
  amount_text: string | null;
  meals_per_day: number;
  meal_times: string[];
  ingredients_text: string | null;
  active: boolean;
  created_at: string;
}

export interface MealLog {
  id: string;
  household_id: string;
  pet_id: string;
  plan_id: string | null;
  logged_by: string | null;
  scheduled_for: string | null;
  logged_at: string;
  food_name: string;
  amount_served_text: string | null;
  amount_eaten: AmountEaten;
  is_treat: boolean;
  ingredients_text: string | null;
  notes: string | null;
}

export interface HealthEvent {
  id: string;
  household_id: string;
  pet_id: string;
  logged_by: string | null;
  occurred_at: string;
  type: HealthEventType;
  notes: string | null;
}

export interface WeightLog {
  id: string;
  household_id: string;
  pet_id: string;
  logged_by: string | null;
  measured_at: string;
  weight: number;
  unit: WeightUnit;
}

export interface Medication {
  id: string;
  household_id: string;
  pet_id: string;
  name: string;
  strength_text: string | null;
  form: string | null;
  directions_text: string | null;
  /** null = as needed (no schedule, no daily limit). */
  doses_per_day: number | null;
  dose_times: string[];
  quantity_per_dose: number | null;
  quantity_on_hand: number | null;
  start_date: string | null;
  end_date: string | null;
  label_photo_url: string | null;
  active: boolean;
}

export interface MedicationDose {
  id: string;
  household_id: string;
  medication_id: string;
  pet_id: string;
  scheduled_date: string;
  slot_index: number;
  scheduled_for: string | null;
  given_at: string;
  given_by: string | null;
  was_duplicate_confirmed: boolean;
}

export interface CareTask {
  id: string;
  household_id: string;
  pet_id: string | null;
  title: string;
  kind: CareTaskKind;
  recurrence_days: number;
  last_done_at: string | null;
  next_due_at: string;
  active: boolean;
}
