// Google Material Symbols the model may use. Anything else falls back to a default,
// because an unknown name would render as plain text.
export const ICONS = [
  // work
  "work", "groups", "videocam", "call", "mail", "edit_note", "description", "slideshow", "code", "bug_report", "analytics", "payments", "receipt_long", "inventory_2",
  // focus and mind
  "psychology", "lightbulb", "menu_book", "school", "self_improvement", "spa", "bedtime", "coffee", "headphones",
  // errands and home
  "shopping_cart", "local_grocery_store", "local_pharmacy", "local_post_office", "local_laundry_service", "cleaning_services", "home", "build", "directions_car", "directions_walk", "directions_bike", "train", "flight", "local_shipping",
  // people
  "person", "family_restroom", "child_care", "pets", "favorite", "cake", "celebration", "chat", "sms",
  // body
  "fitness_center", "sports_tennis", "pool", "restaurant", "lunch_dining", "ramen_dining", "local_cafe", "medical_services", "dentistry", "water_drop",
  // signals
  "schedule", "event", "alarm", "timer", "flag", "star", "warning", "check_circle", "bolt", "auto_awesome", "push_pin", "event_busy", "update", "trending_up",
] as const;

const SET = new Set<string>(ICONS);

export const safeIcon = (name: unknown, fallback: string) => (typeof name === "string" && SET.has(name.trim()) ? name.trim() : fallback);

export const ICON_HINT = `A Google Material Symbols name, exactly one of: ${ICONS.join(", ")}`;
