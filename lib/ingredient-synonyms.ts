/**
 * Allergen synonym table for the ingredient cross-check (Phase 3, section 5).
 * Each group lists the terms that confirm the allergen is present. "maybe" terms are
 * ambiguous (they might contain it) and produce a "may contain" warning instead.
 *
 * Terms are matched on word boundaries, case-insensitively, so "chicken" matches
 * "Chicken Meal" but not "chickpeas".
 */
export interface AllergenGroup {
  /** Shown to the owner, e.g. "chicken". */
  label: string;
  /** Allergy terms an owner might type that mean this group. */
  aliases: string[];
  /** Ingredient terms that confirm the allergen. */
  terms: string[];
  /** Ambiguous ingredient terms that may contain it. */
  maybe: string[];
}

const POULTRY_MAYBE = ["poultry", "poultry meal", "poultry fat", "poultry by-product", "poultry by-product meal", "poultry broth"];
const MEAT_MAYBE = ["animal fat", "animal digest", "meat meal", "meat by-products", "meat by-product meal", "natural flavor", "natural flavors", "animal protein", "meat broth"];

export const ALLERGEN_GROUPS: AllergenGroup[] = [
  {
    label: "chicken",
    aliases: ["chicken", "chickens", "hen"],
    terms: ["chicken", "chicken meal", "chicken fat", "chicken by-product", "chicken by-product meal", "deboned chicken", "chicken broth", "chicken liver", "chicken cartilage", "dehydrated chicken", "hydrolyzed chicken"],
    maybe: [...POULTRY_MAYBE, ...MEAT_MAYBE],
  },
  {
    label: "turkey",
    aliases: ["turkey"],
    terms: ["turkey", "turkey meal", "turkey fat", "deboned turkey", "turkey broth", "turkey liver"],
    maybe: [...POULTRY_MAYBE, ...MEAT_MAYBE],
  },
  {
    label: "beef",
    aliases: ["beef", "cow"],
    terms: ["beef", "beef meal", "beef fat", "beef tallow", "beef broth", "beef liver", "beef by-products", "deboned beef"],
    maybe: MEAT_MAYBE,
  },
  {
    label: "pork",
    aliases: ["pork", "pig"],
    terms: ["pork", "pork meal", "pork fat", "pork liver", "pork broth", "bacon", "ham", "lard"],
    maybe: MEAT_MAYBE,
  },
  {
    label: "lamb",
    aliases: ["lamb", "sheep", "mutton"],
    terms: ["lamb", "lamb meal", "lamb fat", "lamb liver", "mutton"],
    maybe: MEAT_MAYBE,
  },
  {
    label: "fish",
    aliases: ["fish", "seafood"],
    terms: ["fish", "fish meal", "fish oil", "ocean fish", "whitefish", "salmon", "salmon meal", "salmon oil", "tuna", "cod", "pollock", "herring", "herring meal", "menhaden", "menhaden fish meal", "anchovy", "sardine", "trout", "mackerel", "tilapia", "catfish", "flounder"],
    maybe: ["natural flavor", "natural flavors", "animal digest", "marine oil"],
  },
  {
    label: "egg",
    aliases: ["egg", "eggs"],
    terms: ["egg", "eggs", "dried egg product", "egg product", "whole egg", "dried egg"],
    maybe: [],
  },
  {
    label: "dairy",
    aliases: ["dairy", "milk", "lactose"],
    terms: ["milk", "dried milk", "whey", "casein", "cheese", "butter", "lactose", "yogurt", "cream", "skim milk", "milk protein"],
    maybe: [],
  },
  {
    label: "wheat",
    aliases: ["wheat", "gluten", "wheat gluten"],
    terms: ["wheat", "whole wheat", "wheat flour", "wheat gluten", "gluten", "wheat middlings", "wheat bran", "wheat germ", "semolina", "durum", "bulgur"],
    maybe: ["cereal", "grain", "flour"],
  },
  {
    label: "soy",
    aliases: ["soy", "soya", "soybean"],
    terms: ["soy", "soya", "soybean", "soybean meal", "soy protein", "soybean oil", "soy flour", "tofu"],
    maybe: ["vegetable oil", "vegetable protein"],
  },
  {
    label: "corn",
    aliases: ["corn", "maize"],
    terms: ["corn", "maize", "ground corn", "whole grain corn", "corn gluten meal", "corn meal", "cornmeal", "cornstarch", "corn starch", "corn oil", "corn syrup"],
    maybe: ["vegetable oil", "grain"],
  },
];
