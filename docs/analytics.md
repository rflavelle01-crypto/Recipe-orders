# Analytics event plan

PostHog (EU cloud). Every event goes through `src/analytics/` and must be listed here. Properties hold IDs, counts and enums only, never personal data.

## Screens
`screen_viewed { screen }` for every screen: `home`, `week_stock_take`, `week_plan`, `week_shop`, `week_gaps`, `recipes`, `recipe_editor`, `usual`.

## Weekly loop funnel
Stock take → Plan → Shop → Gaps → Next week

| Event | When | Properties |
|---|---|---|
| `stock_take_started` | Stock take opened for a week | `week_id`, `item_count` |
| `stock_item_marked` | Item marked Have / Gone | `status: have\|gone`, `carried_over: bool` |
| `stock_take_completed` | All items answered | `week_id`, `have_count`, `gone_count` |
| `usual_week_loaded` | "Load usual week" tapped | `replaced_existing: bool` |
| `usual_week_load_undone` | Undo after replacing | |
| `day_meal_set` | Meal chosen for a day | `weekday`, `recipe_id`, `people`, `uses_stock: bool` |
| `day_people_changed` | People per night changed | `weekday`, `people` |
| `regular_toggled` | Regular ticked/unticked | `regular_id`, `on: bool` |
| `week_planned` | Moved from Plan to Shop | `week_id`, `dinners_planned`, `regulars_count` |
| `shop_started` | Shop list opened | `item_count`, `mode: in_store\|online` |
| `shop_item_ticked` | Item ticked/unticked | `on: bool` |
| `supermarket_selected` | Online supermarket chosen | `supermarket: tesco\|asda\|ms` |
| `shop_completed` | Moved from Shop to Gaps | `ticked_count`, `not_got_count` |
| `gap_resolved` | Gap dealt with | `action: swap\|buy_later\|cook_without` |
| `week_completed` | "Done · start next week" | `week_id` |

## Home
| Event | Properties |
|---|---|
| `tonight_viewed` | `state: planned\|takeaway\|nothing_planned` |
| `tonight_swapped` | `recipe_id_from`, `recipe_id_to` |
| `update_stock_take_tapped` | |

## Recipes
| Event | Properties |
|---|---|
| `recipe_add_started` | `source: link\|photo\|manual`, `from_day_picker: bool` |
| `recipe_import_succeeded` / `recipe_import_failed` | `source`, `ingredient_count` / `reason` |
| `recipe_saved` | `source`, `ingredient_count` |
| `recipe_discarded` | `source` |

## Consent
`analytics_consent_set { granted: bool }`, sent only when consent is granted (nothing before then).
