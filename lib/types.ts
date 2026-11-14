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
