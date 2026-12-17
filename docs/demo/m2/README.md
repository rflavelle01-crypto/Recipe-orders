# Milestone 2: domain module

Pure TypeScript in `src/domain`, one file per area of spec section 6. No React, no I/O. Screens in milestones 3–6 call these functions instead of working anything out themselves.

| File | Rules |
|---|---|
| `format.ts` | Quantities ("350g", "1.1kg", "½ jar", "1 tin"), halves, steppers, plurals, "A, B and C" |
| `week.ts` | Scaling (`q × serves / base`), default serves on pick, serves 1–8, dinners vs "No meal needed" |
| `stock.ts` | Stock take answers, items added by hand, pantry, Home's stock line, carry-over line |
| `list.ts` | Weekly list: demand, carry-over token, Have subtraction, whole packs, regulars, aisles, tick progress, unused stock |
| `gaps.ts` | Missing items, gap cards, fixes, what finishing carries over and marks as missed |
| `picker.ts` | Meal picker order and notes for planning, fixing gaps and tonight |
| `current.ts` | Tonight, the top-up list, items used, dinners cooked |
| `status.ts` | Home's next-week card, step bars, the Plan tab's action bar |
| `recipes.ts` | Recipe rows, search, plan and usual day lines |
| `plan.ts` | `derivePlanWeek` puts it all together; `finishWeek` makes the plan the current week |

## How it's tested against the prototype

`scripts/prototype-harness.cjs` (`npm run fixtures:prototype`) runs the prototype's own `renderVals()` in Node. It plays out 17 scenarios and 5 picker states, from a fresh app through a mixed stock take, serves changes, a "No meal needed" day, a partial shop, gap fixes, finishing, top-ups and a carried-over item. It records what each screen shows in `src/domain/__tests__/fixtures/prototype.json`.

- `prototype-golden.test.ts` feeds the same state through the domain module. The list, action bar labels, Home cards, Tonight, gap cards, picker order and notes, and recipe rows must all match the prototype word for word.
- `rules.test.ts` covers each rule on its own, with the prototype's numbers. Example: the usual week with every leftover marked Have gives **22 items (19 ingredients + 3 regulars)**.
- `fixture-current.test.ts` re-runs the harness and fails if the prototype has changed since the fixture was made.

```
npm test   # 259 tests, 7 suites
```

## Prototype behaviour: agreed

1. **"Need 1 tins"**: a carried-over item that's also needed this week adds a token amount. That tips 1 tin just over 1, so the unit reads as plural: "Need 1 tins · Thai green curry, carried over". Agreed: keep.
2. **Partly covered stock counts as got in the gap picker.** If you have 8 tortilla wraps but need 12, the list still asks for a pack. If you don't buy it, the swap picker still says Chicken fajitas "Uses only what you've got". Agreed: keep.
3. **Changed:** on a "No meal needed" day, Home's Tonight card now says the day was set on purpose. Its title is "No meal needed" and its link reads "Set for tonight · Change". The prototype said "Choose tonight's dinner", the same as an empty day. Tapping it still opens the Tonight tab.

No analytics events in this milestone: it adds no screens. The events fire from the screens that use these rules.
