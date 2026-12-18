"""Build data/reference/wiki-cost-analysis-samples.json.

usage: python3 -I build_cost_analysis_samples.py <project_root>

Combines (a) the rendered "Cost Analysis" section of sampled item pages (numbers as shown to readers)
with (b) the hand-written |goldvalue= / |goldefficiency= wikitext of ALL item pages in the wiki table,
plus our manual classification of the valuation patterns.
"""
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = sys.argv[1]
RAW = os.path.join(ROOT, "data", "raw", "wiki")
REF = os.path.join(ROOT, "data", "reference")
PARSED = os.path.join(RAW, "_parsed")
os.makedirs(PARSED, exist_ok=True)

rendered_path = os.path.join(PARSED, "item_pages_rendered_cost_analysis.json")
subprocess.run([sys.executable, "-I", os.path.join(HERE, "extract_rendered_cost_analysis.py"),
                os.path.join(RAW, "item_pages_html"), rendered_path], check=True, capture_output=True)
params_path = os.path.join(PARSED, "item_pages_cost_analysis_params.json")
subprocess.run([sys.executable, "-I", os.path.join(HERE, "extract_cost_analysis.py"),
                os.path.join(RAW, "item_pages_api"), params_path], check=True, capture_output=True)
rendered = json.load(open(rendered_path, encoding="utf-8"))
params = json.load(open(params_path, encoding="utf-8"))
table = {i["name"]: i for i in json.load(open(os.path.join(REF, "wiki-item-efficiency.json"), encoding="utf-8"))["items"]}

PATTERNS = {
    "P1_base_stats_line": {
        "description": "Auto-generated line on every current item: \"<Item>'s base stats are N% gold efficient.\" with a hover tooltip showing (stat value - price) in gold.",
        "template": "{{gec|Item}} after {{#invoke:Gold value|costAnalysis}} ; tooltip = round2(total - buy)",
        "what_it_implies": "A negative tooltip is the implicit 'gold deficit' the unvalued passive/active must cover. The current wiki never writes 'the passive must be worth at least X gold' in prose; that wording was used on item pages around 2014 (see League_of_Legends_Wiki:Discussions/Gold_Efficiency) and has been replaced by this tooltip.",
        "examples": ["Liandry's Torment 66.67% [-1000g]", "Thornmail 77.55% [-550g]", "Sunfire Aegis 86.9% [-366.67g]", "Kraken Slayer 94.51% [-164.58g]", "Infinity Edge 103.57% [+125g] (crit damage valued at 0)"],
    },
    "P2_reference_item_line": {
        "description": "For items that anchor a stat value the efficiency line is replaced by: 'Although not a basic item, X is the item from which the gold value for the stat S is derived (approximately G per point/percentage of S).'",
        "examples": ["Last Whisper -> armor penetration 41.67", "Serrated Dirk -> lethality 30", "Sorcerer's Shoes -> magic penetration 46.67", "Mercury's Treads -> tenacity 10.33", "Recurve Bow -> on-hit damage 21.67", "Gluttonous Greaves -> omnivamp 56"],
    },
    "P3_conditional_stats_at_full_value": {
        "description": "A passive/active that grants ordinary stats while a condition holds is valued as if those stats were permanent, then reported as 'While <effect> is active, X becomes N% gold efficient'. No uptime weighting.",
        "examples": ["Black Cleaver Fervor 20 MS = 240g -> 129.39%", "Force of Nature Steadfast 6% MS + 70 MR = 1790.63g -> 150.63%", "Dead Man's Plate 20 MS at max Momentum -> 87.37%", "Voltaic Cyclosword Firmament 15/12 lethality", "Youmuu's Wraith Step 20%/15% MS = 1302.1g/976.58g"],
    },
    "P4_stacking_per_stack_and_full": {
        "description": "Stacking items: gold value per stack, value at full stacks, sometimes the break-even stack count.",
        "examples": ["Mejai's: +100g/stack, 100% at 9 stacks, 254.51% fully stacked", "Rod of Ages: +116.67g/stack, 134.62% at 10 stacks", "Dark Seal 4 AP/stack", "Tear/Manamune/Archangel's/Winter's Approach per Manaflow charge", "Hubris 15/10 AD + 3/2 per stack", "Heartsteel +266.67g per 100 HP gained", "Gluttonous Greaves 72.51%-100% from Slay stacks", "Yun Tal 0-25% crit"],
    },
    "P5_stat_conversion_passives": {
        "description": "Passives that convert one stat into another are valued (a) from the item's own stats and (b) as a marginal rate 'per 100 of the source stat from other sources'. The (a) part is often written back into the page-level total, so the item page's 'base stats' efficiency silently includes the passive and differs from the main table.",
        "examples": ["Rabadon's: 30% of own 130 AP = 39 AP = 780g (page says 96.57%, table says 74.29%); +600g per 100 AP elsewhere", "Overlord's Bloodmail: 2.5% bonus HP -> AD, +87.5g per 100 HP", "Riftmaker 2% HP -> AP", "Warmog's 12% bonus HP", "Archangel's/Seraph's mana -> AP, Manamune/Muramana mana -> AD, Winter's/Fimbulwinter mana -> HP", "Dawncore per 100% base mana regen = +400g", "Jak'Sho +30% bonus resists", "Titanic Hydra 1%/0.5% max HP on-hit"],
    },
    "P6_on_hit_damage_as_a_stat": {
        "description": "Flat on-hit damage from a passive is priced at 21.67g per point (Recurve Bow residual), regardless of damage type, target resistances or attack speed.",
        "examples": ["Wit's End 45 on-hit = 975g (page: 118.99% vs table 84.17%)", "Guinsoo's 30 on-hit = 650g", "Terminus 30 on-hit = 650g", "Nashor's 15 + 15% AP = 27 on-hit = 585g, +325g per 100 AP", "BotRK +21.67g per point of current-health on-hit", "Ardent Censer 20 on-hit = 433.33g"],
    },
    "P7_ally_buff_multiplied_by_targets": {
        "description": "Aura/ally buffs are valued per affected champion and multiplied by the number of champions buffed.",
        "examples": ["Ardent Censer: 1058.33g per buffed champion; 146.31% caster only, 194.41%-338.73% with 2-5 champions", "Staff of Flowing Water: 1550g per champion; 166.67% to 442.22%"],
    },
    "P8_break_even_statements": {
        "description": "Solves for the amount of an outside quantity at which the item reaches exactly 100%.",
        "examples": ["Sterak's Gage is 100% at 110.1 base AD", "Mejai's at 9 stacks", "Swiftmarch at 209.52 / 220 total MS", "Tear of the Goddess at N bonus mana", "Overlord's Bloodmail (currently renders a nonsensical negative: '-55 bonus health' because the item is already >100%)"],
    },
    "P9_champion_dependent_ranges": {
        "description": "Where the passive scales with a champion base stat the page shows the extremes over the roster instead of picking a champion.",
        "examples": ["Sterak's Gage (50% base AD as bonus AD): 63.85% on level-1 Orianna (44 base AD) to 137.19% on level-20 Mega Gnar (178.09 base AD)"],
    },
    "P10_melee_ranged_split": {
        "description": "Effects with different melee/ranged numbers are shown as '(melee / ranged)' pairs via {{rd}}.",
        "examples": ["Hubris 15/10 AD", "Experimental Hexplate", "Crimson Lucidity 10%/8% MS", "Titanic Hydra", "Riftmaker omnivamp 10%/6%", "Doran's Shield"],
    },
    "P11_regen_and_gold_generation": {
        "description": "Flat regeneration is priced with the HISTORICAL flat-regen constants (36g per HP5, 60g per MP5); generated gold is counted 1:1.",
        "examples": ["Doran's Shield Endure: 25 HP5 = 900g -> 297.18%", "Warmog's Heart at 2000 bonus HP: 300 HP5 = 10800g -> 454.41%", "Doran's Ring Drain", "Guardian's Orb", "Cull +1g of value per 1g earned"],
    },
    "P12_not_valued": {
        "description": "Effects that are not stat grants get no number at all: damage procs and burns, percent damage amplification, shields, heals, armor/MR shred, crowd control, summoner-spell/ultimate haste, spell shields, stasis and other actives.",
        "examples": ["Kraken Slayer proc", "Sunfire Aegis Immolate", "Liandry's burn and damage amp", "Thornmail reflect/Grievous Wounds", "Black Cleaver Carve (30% armor reduction)", "Sterak's Lifeline shield", "Locket of the Iron Solari shield", "Ionian Boots summoner spell haste", "Infinity Edge crit damage (valued 0)"],
    },
}

# item -> (classes, pattern ids, key numbers / remarks)
SAMPLES = {
    "Infinity Edge": (["AD", "crit"], ["P1_base_stats_line", "P12_not_valued"], "75 AD + 25% crit = 3625g on 3500g; +30% crit damage contributes 0g."),
    "Kraken Slayer": (["AD", "on-hit", "marksman"], ["P1_base_stats_line", "P12_not_valued"], "Stats 2835.42g on 3000g (-164.58g). The on-hit proc is not valued even though Recurve Bow-style on-hit is priced elsewhere (it is an every-third-attack proc, not a per-hit stat)."),
    "Yun Tal Wildarrows": (["AD", "crit", "marksman"], ["P1_base_stats_line", "P4_stacking_per_stack_and_full", "P3_conditional_stats_at_full_value"], "0-25% crit from stacks = 0-1000g; Flurry 30% AS = 750g; 95.83% -> 129.17% stacked -> 154.17% with Flurry."),
    "Black Cleaver": (["AD", "fighter"], ["P1_base_stats_line", "P3_conditional_stats_at_full_value", "P12_not_valued"], "Base 3641.67g (121.39%); Fervor 20 MS = 240g -> 129.39%. Carve armor shred unvalued."),
    "Sterak's Gage": (["AD", "fighter", "tank"], ["P1_base_stats_line", "P5_stat_conversion_passives", "P8_break_even_statements", "P9_champion_dependent_ranges", "P12_not_valued"], "Stats only 1273.33g on 3200g (39.79%, -1926.67g). 50% base AD: 100% at 110.1 base AD; 63.85% (lvl-1 Orianna) to 137.19% (lvl-20 Mega Gnar). Lifeline shield unvalued."),
    "Titanic Hydra": (["AD", "fighter", "on-hit", "tank"], ["P1_base_stats_line", "P5_stat_conversion_passives", "P6_on_hit_damage_as_a_stat", "P10_melee_ranged_split"], "Cleave: 1%/0.5% max HP on-hit -> 6/3 on-hit from its own 600 HP = 130g/65g; +21.67g/10.83g per 100 max HP."),
    "Overlord's Bloodmail": (["AD", "fighter", "tank"], ["P1_base_stats_line", "P5_stat_conversion_passives", "P8_break_even_statements"], "Tyranny 2.5% bonus HP as AD: 13.75 AD = 481.25g from own HP folded into the total (item page 101.45% vs main table 86.87%); +87.5g per 100 bonus HP. Break-even line renders '-55 bonus health' (wiki template bug when already >100%)."),
    "Blade of the Ruined King": (["AD", "on-hit", "lifesteal"], ["P1_base_stats_line", "P6_on_hit_damage_as_a_stat"], "Stats 2560.5g on 3200g (80.02%, -639.5g). Mist's Edge valued at +21.67g per point of on-hit damage dealt, i.e. per 11 (melee) / 17 (ranged) current target HP."),
    "Guinsoo's Rageblade": (["on-hit", "AD", "AP", "attack speed"], ["P1_base_stats_line", "P6_on_hit_damage_as_a_stat", "P4_stacking_per_stack_and_full"], "Wrath 30 on-hit = 650g (folded into total: page says 97.5%, main table 75.83%); +200g per Seething Strike stack (8% AS), 124.17% at 4 stacks."),
    "Wit's End": (["on-hit", "attack speed", "MR"], ["P1_base_stats_line", "P6_on_hit_damage_as_a_stat"], "Fray 45 on-hit magic damage = 975g folded into total: page 118.99% vs main table 84.17%."),
    "Terminus": (["on-hit", "AD", "penetration"], ["P1_base_stats_line", "P6_on_hit_damage_as_a_stat", "P4_stacking_per_stack_and_full", "P3_conditional_stats_at_full_value"], "Shadow 30 on-hit = 650g; Light stacks 6-8 armor+MR each; Dark stacks 10% armor pen (416.67g) + 10% magic pen (461.5g) each; 197.65%-205.65% at max. Only place the wiki prices %pen from a passive."),
    "Nashor's Tooth": (["AP", "on-hit", "attack speed"], ["P1_base_stats_line", "P6_on_hit_damage_as_a_stat", "P5_stat_conversion_passives"], "Icathian Bite 15 + 15% AP: 27 on-hit from own AP = 585g folded into total (page 144.31% vs table 124.14%); +325g per 100 AP."),
    "Rabadon's Deathcap": (["AP"], ["P1_base_stats_line", "P5_stat_conversion_passives"], "30% AP: 39 AP from own 130 = 780g folded in (page 96.57% vs table 74.29%); +600g per 100 AP from elsewhere."),
    "Liandry's Torment": (["AP", "burn"], ["P1_base_stats_line", "P12_not_valued"], "60 AP + 300 HP = 2000g on 3000g: 66.67%, -1000g. Burn and damage amplification carry the entire deficit, unvalued."),
    "Rod of Ages": (["AP", "stacking", "mana"], ["P1_base_stats_line", "P4_stacking_per_stack_and_full"], "+116.67g per stack (3 AP, 10 HP, 30 mana); 89.74% -> 134.62% at 10 stacks. Rendering shows float noise (3499.9967)."),
    "Mejai's Soulstealer": (["AP", "stacking"], ["P1_base_stats_line", "P4_stacking_per_stack_and_full", "P8_break_even_statements"], "44.44% at 0 stacks; +100g/stack; 100% at 9 stacks; 154.51% at 10 (adds 10% MS = 651.05g); 254.51% at 25."),
    "Force of Nature": (["tank", "MR"], ["P1_base_stats_line", "P3_conditional_stats_at_full_value"], "Base 2427.09g (86.68%); Steadfast 6% MS + 70 MR = 1790.63g -> 150.63% fully stacked."),
    "Jak'Sho, The Protean": (["tank"], ["P1_base_stats_line", "P3_conditional_stats_at_full_value", "P5_stat_conversion_passives"], "Voidborn Resilience +30% bonus resists: 13.5 armor + 13.5 MR = 540g -> 102.29%; +0.19% per additional point of bonus armor/MR elsewhere."),
    "Warmog's Armor": (["tank", "health"], ["P1_base_stats_line", "P5_stat_conversion_passives", "P11_regen_and_gold_generation"], "Vitality +12% bonus HP: 120 HP = 320g folded in (page 106.02%). Warmog's Heart: 300 HP5 x 36g = 10800g -> 'at least 454.41%'. Shows how linear flat-regen pricing explodes."),
    "Dead Man's Plate": (["tank", "armor", "movement"], ["P1_base_stats_line", "P3_conditional_stats_at_full_value", "P12_not_valued"], "Base 2293.75g (79.09%, -606.25g); 20 flat MS at max Momentum = 240g -> 87.37%. Empowered-attack damage unvalued."),
    "Heartsteel": (["tank", "health", "stacking"], ["P1_base_stats_line", "P4_stacking_per_stack_and_full"], "90% base; +266.67g (8.89%) per 100 HP gained from Colossal Consumption; uncapped."),
    "Sunfire Aegis": (["tank", "armor"], ["P1_base_stats_line", "P12_not_valued"], "2433.33g on 2800g: 86.9%, -366.67g; Immolate unvalued."),
    "Thornmail": (["tank", "armor"], ["P1_base_stats_line", "P12_not_valued"], "1900g on 2450g: 77.55%, -550g; reflect + Grievous Wounds unvalued."),
    "Spirit Visage": (["tank", "MR", "healing"], ["P1_base_stats_line", "P5_stat_conversion_passives"], "Passive (+25% healing/shielding received) is valued only via regen: '25% base HP regen (from base regen of user) + 25% (from passive)' = 50% x 3g = 150g, folded in (page 111.73% vs table 106.17%)."),
    "Ardent Censer": (["support", "enchanter"], ["P1_base_stats_line", "P7_ally_buff_multiplied_by_targets", "P6_on_hit_damage_as_a_stat", "P3_conditional_stats_at_full_value"], "Sanctify 25% AS + 20 on-hit = 1058.33g per buffed champion; 98.2% -> 146.31% (caster) -> 194.41%-338.73% (2-5 champions)."),
    "Staff of Flowing Water": (["support", "enchanter"], ["P1_base_stats_line", "P7_ally_buff_multiplied_by_targets", "P3_conditional_stats_at_full_value"], "Rapids 40 AP + 15 AH = 1550g per champion; 97.78% -> 166.67% -> up to 442.22%."),
    "Dawncore": (["support", "enchanter"], ["P1_base_stats_line", "P5_stat_conversion_passives"], "First Light: per 100% base mana regen +15 AP and +2% HSP = 400g; own 100% regen folded into the total (2500g): item page says 100% vs main table 84%."),
    "Locket of the Iron Solari": (["support", "tank"], ["P1_base_stats_line", "P12_not_valued"], "2233.33g on 2200g: 101.52%; team shield active unvalued."),
    "Gluttonous Greaves": (["boots", "omnivamp"], ["P2_reference_item_line", "P4_stacking_per_stack_and_full"], "Omnivamp anchor (56g/%). 764g (69.45%) at 0 stacks, 797.6g (72.51%) at 1 stack, 1100g = 100% at 10 Slay stacks by construction."),
    "Mercury's Treads": (["boots", "MR", "tenacity"], ["P2_reference_item_line"], "Tenacity anchor: 1250 - 540 - 400 = 310g for 30% -> 10.33g/%."),
    "Sorcerer's Shoes": (["boots", "AP", "penetration"], ["P2_reference_item_line"], "Flat magic pen anchor: (1100 - 540)/12 = 46.67g."),
    "Ionian Boots of Lucidity": (["boots", "haste"], ["P1_base_stats_line", "P12_not_valued"], "10 AH + 45 MS = 1040g on 900g: 115.56%; summoner spell haste not valued."),
    "Swiftmarch": (["boots", "movement"], ["P1_base_stats_line", "P5_stat_conversion_passives", "P8_break_even_statements"], "65 MS = 780g on 1000g (78%). Noxian Fervor: adaptive force per 20 total MS valued as 0.6 AD (21g) or 1 AP (20g); 100% at 209.52/220 total MS. One line renders '2% [-980g]' (template misuse on the wiki)."),
    "Crimson Lucidity": (["boots", "haste"], ["P1_base_stats_line", "P3_conditional_stats_at_full_value", "P10_melee_ranged_split"], "20 AH + 45 MS = 1540g on 900g upgrade price (171.11%); Noxian Haste 10%/8% MS = 651.05g/520.84g -> 243.45%/228.98%."),
    "Youmuu's Ghostblade": (["lethality", "AD", "assassin"], ["P1_base_stats_line", "P3_conditional_stats_at_full_value", "P10_melee_ranged_split"], "Base 97.34%; Haunt 20 MS = 240g -> 105.91%; Wraith Step active 20%/15% MS = +1302.1g/+976.58g (+46.5%/+34.88%)."),
    "Voltaic Cyclosword": (["lethality", "AD", "assassin"], ["P1_base_stats_line", "P3_conditional_stats_at_full_value", "P10_melee_ranged_split", "P12_not_valued"], "Base 90.83% (-275g); Firmament 15/12 lethality = 450g/360g -> 105.83%/102.83%. Energized damage and slow unvalued."),
    "Hubris": (["lethality", "AD", "assassin", "stacking"], ["P1_base_stats_line", "P4_stacking_per_stack_and_full", "P10_melee_ranged_split"], "105.89% base; Eminence +15/10 AD (525g/350g) then +3/2 AD (105g/70g) per stack, uncapped."),
    "Serrated Dirk": (["lethality", "AD", "epic"], ["P2_reference_item_line"], "Lethality anchor: (1000 - 700)/10 = 30g."),
    "Last Whisper": (["AD", "penetration", "epic"], ["P2_reference_item_line"], "% armor pen anchor: (1450 - 700)/18 = 41.67g."),
    "Recurve Bow": (["on-hit", "attack speed", "epic"], ["P2_reference_item_line", "P6_on_hit_damage_as_a_stat"], "On-hit anchor: (700 - 375)/15 = 21.67g."),
    "Doran's Shield": (["starter", "tank"], ["P1_base_stats_line", "P11_regen_and_gold_generation", "P10_melee_ranged_split"], "437.33g on 450g (97.18% on the page, 97.19% in the main table: different rounding order). Endure: 25/18.75 HP5 x 36g = 900g/675g -> 'up to 297.18%/247.18%'."),
    "Cull": (["starter", "AD", "gold generation"], ["P1_base_stats_line", "P11_regen_and_gold_generation", "P8_break_even_statements"], "245g on 450g (54.44%). Gold from Reap counted 1:1: +1g per 1g, 76.67% at +100g, 154.44% after the 350g payout; on-hit heal explicitly 'not counted'."),
}

samples = []
for name, (classes, pats, remark) in SAMPLES.items():
    r = rendered.get(name)
    if r is None:
        raise SystemExit(f"no rendered page for {name}")
    hw = params.get(name, {})
    t = table.get(name)
    samples.append({
        "item": name,
        "classes": classes,
        "page_url": "https://wiki.leagueoflegends.com/en-us/" + name.replace(" ", "_"),
        "page_parser_cache_time_utc": r["parser_cache_time"],
        "main_table": None if t is None else {"cost": t["cost"], "stat_gold_value": t["stat_gold_value"], "efficiency_pct": t["efficiency_pct"], "gold_delta_vs_cost": t["gold_delta_vs_cost"]},
        "implied_min_passive_value_gold": None if t is None or t["gold_delta_vs_cost"] >= 0 else round(-t["gold_delta_vs_cost"], 2),
        "patterns": pats,
        "key_numbers": remark,
        "rendered_cost_analysis": r["cost_analysis_lines"][1:] if r["cost_analysis_lines"] else None,
        "handwritten_goldvalue_wikitext": hw.get("goldvalue"),
        "handwritten_goldefficiency_wikitext": hw.get("goldefficiency"),
    })

for pid in PATTERNS:
    PATTERNS[pid]["sampled_items"] = [s["item"] for s in samples if pid in s["patterns"]]

all_hw = {k: {kk: v[kk] for kk in ("goldvalue", "goldefficiency", "goldvalue2", "goldefficiency2", "automaticgv", "automaticge") if v.get(kk)}
          for k, v in params.items() if v.get("goldvalue") or v.get("goldefficiency")}

# pages whose page-level total differs from the main table (passive folded into total)
folded = []
for s in samples:
    lines = s["rendered_cost_analysis"] or []
    mm = [re.search(r"base stats (?:are|were) ([\d.]+)% \[([+-][\d.]+)g\]", ln) for ln in lines]
    mm = [m for m in mm if m]
    if mm and s["main_table"]:
        page_eff = float(mm[0].group(1))
        if abs(page_eff - s["main_table"]["efficiency_pct"]) > 0.02:
            folded.append({"item": s["item"], "item_page_base_stats_pct": page_eff, "main_table_pct": s["main_table"]["efficiency_pct"],
                           "item_page_delta_gold": float(mm[0].group(2)), "main_table_delta_gold": s["main_table"]["gold_delta_vs_cost"]})

classes = sorted({c for s in samples for c in s["classes"]})
doc = {
    "_meta": {
        "description": "How individual wiki item pages talk about passive/active value in their 'Cost Analysis' sections.",
        "generated_on": "2026-12-04",
        "how_the_section_is_built": "Template:Item info/var -> {{Cost Analysis}}: automatic stat list from {{#invoke:Gold value|costAnalysis}}, then the page's hand-written |goldvalue=, then an automatic efficiency line ({{gec}}), then hand-written |goldefficiency=. Hand-written parts use the same stat constants via {{#var:ad}}, {{#var:ohdmg}}, ...",
        "sample_count": len(samples),
        "classes_covered": classes,
        "pages_scanned_for_handwritten_sections": len(params),
        "pages_with_handwritten_goldvalue_or_goldefficiency": len(all_hw),
        "explicit_minimum_worth_phrase_found": False,
        "explicit_minimum_worth_note": "Searched all %d item pages (outside patch history) for 'must be worth' / 'worth at least' / prose gold-efficiency claims: none. The deficit is only exposed as the hover tooltip on the efficiency percentage. implied_min_passive_value_gold below is our restatement of that tooltip (price - stat value) from the main table." % len(params),
        "item_page_vs_main_table_discrepancies": {
            "note": "On these sampled pages the hand-written section redefines the page-level total, so 'base stats are N%' on the item page already includes a passive, while the Gold_efficiency table does not.",
            "items": folded,
        },
        "rendering_bugs_seen": [
            "Swiftmarch: '{{gec|Swiftmarch|{{#var:ap}}}}' lacks the leading '+', so it prints '2% [-980g]'.",
            "Overlord's Bloodmail: break-even line prints '-55 bonus health' because the item is already above 100%.",
            "Rod of Ages: float noise 'Total Gold Value = 3499.9967'.",
            "Doran's Shield: 97.18% on the item page vs 97.19% in the main table (Template:gec divides the 2-decimal rounded total; Module:Item stat table divides the unrounded total).",
        ],
    },
    "patterns": PATTERNS,
    "samples": samples,
    "all_handwritten_sections": all_hw,
}
out = os.path.join(REF, "wiki-cost-analysis-samples.json")
json.dump(doc, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("samples:", len(samples), "| classes:", classes)
print("handwritten sections:", len(all_hw), "of", len(params), "pages")
print("page-vs-table discrepancies:", [(f["item"], f["item_page_base_stats_pct"], f["main_table_pct"]) for f in folded])
print("wrote", out)
