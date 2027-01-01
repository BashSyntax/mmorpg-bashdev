#!/usr/bin/env python3
"""
Create Phase 3 painted_motion plan.json files for the Eclipse Night-Phantom Assassin
(SE First Gate first, plus parameterized support for S, E, NE, N once SE is approved).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

BASE_WHO = (
    "a compact heroic-chibi male Eclipse Night-Phantom Assassin in 32-bit HD-2D JRPG proportions "
    "(about 2.8 heads tall, 94-96 px tall) with short spiky windswept dark charcoal-indigo anime hair "
    "and a sharp pale moon-silver bang streak (NO hood, NO hat), fierce glowing amethyst-violet eyes "
    "with sharp dark eyebrows, dark midnight-plum cloth half-mask with silver crescent embroidery and "
    "a round silver eclipse collar clasp, fitted charcoal-indigo tactical leather brigandine vest with "
    "diagonal brown leather chest strap holding three tiny silver throwing knives, full dark charcoal "
    "sleeves under wrapped leather forearm bracers and fingerless gloves, a SINGLE antique-silver left "
    "shoulder guard, iconic vibrant midnight-violet swallowtail scarf with TWO slim ragged violet tails "
    "(never ballooning into a full cape), brown leather utility belt with side pouches and thigh straps, "
    "cuffed strapped dark brown leather boots, and TWO dark curved crescent daggers etched with subtle "
    "amethyst-violet runes and silver crescent ring pommels (strictly two daggers total)"
)

DIR_SPECS = {
    "se": {
        "sprite": "../../views/view-se/assassin_se.png",
        "size_str": "83x95",
        "view": "3/4 slanted top-down JRPG front-right view, clearly facing FRONT-RIGHT (SE)",
        "facing_word": "FRONT-RIGHT",
        "scarf_dir": "to the viewer's left",
        "measure": [26, 0, 66, 35],
        "pauldron_note": "single antique-silver left shoulder guard on viewer's right ONLY",
        "face_note": "fierce glowing open amethyst-violet eyes (NO blinking), pale moon-silver bang streak, and tailored dark plum half-mask with silver crescent embroidery",
        "boots": {
            "near right boot": {
                "area": [[19, 72], [38, 72], [38, 95], [19, 95]],
                "colors": ["#361c27", "#391d24", "#492725", "#512d29", "#61372c", "#a86553"],
                "signal": "cyan",
            },
            "far left boot": {
                "area": [[53, 72], [69, 72], [69, 95], [53, 95]],
                "colors": ["#361c27", "#391d24", "#492725", "#512d29", "#61372c", "#a86553"],
                "signal": "red",
            },
        },
        "daggers_idle": "viewer's left hand holds one curved dark amethyst-runed crescent dagger low-left while viewer's right hand holds the second curved crescent dagger raised in sharp reverse-grip",
        "slash_dir": "forward toward the FRONT-RIGHT (viewer's right)",
    },
    "s": {
        "sprite": "../../views/view-s/assassin_s.png",
        "size_str": "84x95",
        "view": "straight-on front top-down JRPG view, facing DIRECTLY TOWARD THE VIEWER (SOUTH)",
        "facing_word": "STRAIGHT FORWARD toward the viewer",
        "scarf_dir": "lightly behind his shoulder to the viewer's left",
        "measure": [26, 0, 63, 35],
        "pauldron_note": "single antique-silver left shoulder guard on viewer's right ONLY",
        "face_note": "fierce glowing open amethyst-violet eyes (NO blinking), pale moon-silver bang streak, and clean tailored dark plum half-mask with silver crescent embroidery (ZERO stray dark horizontal chin bar!)",
        "boots": {
            "near right boot": {
                "area": [[24, 72], [42, 72], [42, 95], [24, 95]],
                "colors": ["#361c27", "#391d24", "#492725", "#512d29", "#61372c", "#a86553"],
                "signal": "cyan",
            },
            "far left boot": {
                "area": [[49, 72], [67, 72], [67, 95], [49, 95]],
                "colors": ["#361c27", "#391d24", "#492725", "#512d29", "#61372c", "#a86553"],
                "signal": "red",
            },
        },
        "daggers_idle": "viewer's left hand holds one curved dark amethyst-runed crescent dagger angled out-left while viewer's right hand holds the second curved crescent dagger angled out-right",
        "slash_dir": "forward and downward toward the viewer (SOUTH)",
    },
    "e": {
        "sprite": "../../views/view-e/assassin_e.png",
        "size_str": "63x94",
        "view": "pure side profile top-down JRPG view, clearly facing DIRECTLY RIGHT (EAST)",
        "facing_word": "DIRECTLY RIGHT in crisp side profile",
        "scarf_dir": "cleanly behind to the viewer's left",
        "measure": [21, 0, 58, 35],
        "pauldron_note": "antique-silver shoulder/collar accent peeking on far edge",
        "face_note": "fierce glowing open amethyst-violet eye in crisp side profile (NO blinking), pale moon-silver front bang streak, and tailored dark plum half-mask",
        "boots": {
            "near right boot": {
                "area": [[24, 72], [39, 72], [39, 94], [24, 94]],
                "colors": ["#361c27", "#391d24", "#492725", "#512d29", "#61372c", "#a86553"],
                "signal": "cyan",
            },
            "far left boot": {
                "area": [[39, 72], [55, 72], [55, 94], [39, 94]],
                "colors": ["#361c27", "#391d24", "#492725", "#512d29", "#61372c", "#a86553"],
                "signal": "red",
            },
        },
        "daggers_idle": "near right hand holds one curved amethyst-runed crescent dagger angled back-down on viewer's left while far left hand holds the second curved crescent dagger forward to viewer's right",
        "slash_dir": "straight ahead horizontally toward the RIGHT (EAST)",
    },
    "ne": {
        "sprite": "../../views/view-ne/assassin_ne.png",
        "size_str": "87x96",
        "view": "3/4 rear top-down JRPG back-right view, facing AWAY AND RIGHT (NE)",
        "facing_word": "BACK-RIGHT away from the viewer",
        "scarf_dir": "trailing cleanly down and to the viewer's left across the upper back (slim swallowtail ribbons, NOT a wide cape)",
        "measure": [25, 0, 61, 35],
        "pauldron_note": "antique-silver shoulder guard on the upper shoulder, crossed brown back straps and brown utility belt cleanly visible below the slim scarf",
        "face_note": "back and right-side profile of short spiky dark charcoal-indigo hair (NO hood, NO hat) with slight glimpse of cheek/ear/dark plum half-mask on viewer's right",
        "boots": {
            "near right boot": {
                "area": [[23, 72], [39, 72], [39, 96], [23, 96]],
                "colors": ["#361c27", "#391d24", "#492725", "#512d29", "#61372c", "#a86553"],
                "signal": "cyan",
            },
            "far left boot": {
                "area": [[49, 72], [67, 72], [67, 96], [49, 96]],
                "colors": ["#361c27", "#391d24", "#492725", "#512d29", "#61372c", "#a86553"],
                "signal": "red",
            },
        },
        "daggers_idle": "both hands hold one curved amethyst-runed crescent dagger cleanly out to each side (strictly two daggers total)",
        "slash_dir": "forward-upward toward the BACK-RIGHT (NE)",
    },
    "n": {
        "sprite": "../../views/view-n/assassin_n.png",
        "size_str": "83x94",
        "view": "straight-on rear top-down JRPG view, facing DIRECTLY AWAY FROM THE VIEWER (NORTH)",
        "facing_word": "DIRECTLY AWAY (NORTH)",
        "scarf_dir": "trailing cleanly to the viewer's right (slim swallowtail ribbons leaving crossed leather back straps and brown utility belt visible, NOT a full cape)",
        "measure": [18, 0, 56, 35],
        "pauldron_note": "single antique-silver left shoulder guard on viewer's LEFT ONLY, crossed brown leather straps across dark back armor",
        "face_note": "full back of short spiky windswept dark charcoal-indigo anime hair (NO hood, NO hat, clean tapered nape)",
        "boots": {
            "near right boot": {
                "area": [[13, 72], [30, 72], [30, 94], [13, 94]],
                "colors": ["#361c27", "#391d24", "#492725", "#512d29", "#61372c", "#a86553"],
                "signal": "cyan",
            },
            "far left boot": {
                "area": [[45, 72], [63, 72], [63, 94], [45, 94]],
                "colors": ["#361c27", "#391d24", "#492725", "#512d29", "#61372c", "#a86553"],
                "signal": "red",
            },
        },
        "daggers_idle": "viewer's left hand holds one curved amethyst-runed crescent dagger raised in reverse-grip while viewer's right hand holds the second curved crescent dagger low-right",
        "slash_dir": "upward and forward away from the viewer (NORTH, crescent cross-slash arc crowning cleanly above his shoulders/head)",
    },
}


def build_plans_for(d: str) -> None:
    sp = DIR_SPECS[d]
    base = ROOT / f"art/assassin/anim_{d}"

    # 1. idle_breath (drawn organic breathing: sprite + 3 keys -> 4 drawn frames = 1360ms)
    idle_dir = base / "idle_breath"
    idle_dir.mkdir(parents=True, exist_ok=True)
    idle_plan = {
        "sprite": sp["sprite"],
        "key": "green",
        "who": BASE_WHO,
        "view": sp["view"],
        "limbs": f"two nimble arms in dark charcoal sleeves and wrapped brown leather bracers gripping strictly TWO dark curved amethyst-runed crescent daggers ({sp['daggers_idle']}), and two athletic legs in cuffed strapped brown leather boots planted 100% motionless on the ground line",
        "keep": f"exact {sp['size_str']} proportions, {sp['face_note']}, {sp['pauldron_note']}, TWO slim ragged midnight-violet swallowtail scarf tails flowing {sp['scarf_dir']} (never a wide cape), CRITICAL ARM & DAGGER LOCK: in EVERY drawing both arms and hands stay in the EXACT SAME position and grip as the reference sprite ({sp['daggers_idle']} — NEVER lower a raised arm, NEVER flip a blade direction, NEVER drop a dagger!), BOTH strapped brown leather boots planted 100% motionless on the exact same ground spots, NO floating particles or dust outside the silhouette",
        "measure": sp["measure"],
        "moves": {
            "idle_breath": {
                "what": f"a poised, predatory RPG idle breathing loop standing in place facing {sp['facing_word']}: subtle organic chest/shoulder rise and settle, rhythmic breeze ripple along the two midnight-violet swallowtail scarf tails, and subtle steel-and-amethyst glint on the twin crescent daggers while both boots stay 100% planted motionless on the ground",
                "loop": True,
                "room": [104, 108],
                "order": "sprite:20 a1:19 a2:23 a3:19",
                "keys": [
                    f"PREDATORY INHALE RISE: standing poised in place facing {sp['facing_word']} with BOTH cuffed brown boots planted 100% motionless on the exact ground line, his chest, shoulders, and head lift subtly by 1 pixel as he inhales; both hands poise the two curved amethyst-runed crescent daggers 1 pixel higher with a crisp silver-steel highlight catching the curved edges, the two slim ragged midnight-violet swallowtail scarf tails ripple gently 2 pixels upward {sp['scarf_dir']}, and {sp['face_note']} stay razor-crisp and steady",
                    f"PEAK POISED BREATH WITH SCARF WAVE & DAGGER GLINT: at the calm predatory peak of his breath facing {sp['facing_word']} with BOTH cuffed brown boots planted 100% motionless on the exact ground line, his torso, shoulders, and spiky hair sit 2 pixels lifted; both hands hold the two curved crescent daggers poised steadily while bright amethyst-violet runes and moon-silver steel highlights glint subtly along both blades (contained strictly on the blades themselves, zero floating dust), the two slim ragged midnight-violet swallowtail scarf tails billow softly in a fluid wave {sp['scarf_dir']}, and {sp['face_note']} stay razor-crisp",
                    f"CONTROLLED EXHALE SETTLE: exhaling smoothly back toward ready guard facing {sp['facing_word']} with BOTH cuffed brown boots planted 100% motionless on the exact ground line, his chest, shoulders, and arms ease 1 pixel down toward neutral poise; the two curved crescent daggers lower smoothly with blade glint softening back to resting tempered steel, the two slim ragged midnight-violet swallowtail scarf tails drift gently downward {sp['scarf_dir']} toward neutral rest, and {sp['face_note']} stay razor-crisp",
                ],
            }
        },
        "sheets": {
            "k": {"keys": "idle_breath"},
            "a": {"fit": "k"},
        },
    }
    (idle_dir / "plan.json").write_text(json.dumps(idle_plan, indent=2) + "\n", encoding="utf-8")

    # 2. assassin_walk (nimble poised stealth-stride walk: grounded, non-sliding, NOT goofy hunch-sprint!)
    walk_dir = base / "assassin_walk"
    walk_dir.mkdir(parents=True, exist_ok=True)
    walk_plan = {
        "sprite": sp["sprite"],
        "key": "green",
        "who": BASE_WHO,
        "view": sp["view"],
        "limbs": f"two nimble arms in wrapped leather bracers holding strictly TWO dark curved amethyst-runed crescent daggers poised steadily at combat readiness ({sp['daggers_idle']}), and two athletic legs in cuffed strapped leather boots: {{near right boot}} (CYAN) and {{far left boot}} (RED)",
        "keep": f"NIMBLE POISED STEALTH-STRIDE WALK — controlled athletic upright-to-slight-poise torso (NEVER hunched over awkwardly, NEVER a goofy wide sprint!), ZERO airborne frames (at least one boot stays firmly grounded on the floor line in EVERY drawing), exact {sp['size_str']} proportions, {sp['face_note']}, {sp['pauldron_note']}, strictly TWO dark curved amethyst-runed crescent daggers held poised and steady (never flailing or vanishing), TWO slim ragged midnight-violet swallowtail scarf tails flowing fluidly {sp['scarf_dir']}, NO floating particles",
        "measure": sp["measure"],
        "marks": sp["boots"],
        "moves": {
            "assassin_walk": {
                "what": f"one nimble, poised stealth-stride walking half-cycle facing {sp['facing_word']} (controlled athletic upright-to-slight-poise posture, crisp alternating grounded boot steps with zero airborne frames, steady dual crescent daggers, and fluid secondary flow on the twin swallowtail scarf tails)",
                "loop": True,
                "legs": ["far left boot", "near right boot"],
                "beat": 6,
                "ticks": [5, 7],
                "room": [108, 108],
                "order": "a1 a2 a3 s1 s2 s3",
                "events": {"step_r": "a1", "step_l": "s1"},
                "keys": [
                    f"POISED STEALTH CONTACT: striding crisply facing {sp['facing_word']} with a controlled agile upright-to-slight-poise torso (NOT hunched over), {{near right boot}} steps cleanly FORWARD planting its sole solidly flat on the ground line while {{far left boot}} trails a neat athletic stride BEHIND with its toe still touching the ground line (ZERO airborne frame); both hands hold his two dark curved amethyst-runed crescent daggers poised and steady at combat readiness, the two slim ragged midnight-violet swallowtail scarf tails stream fluidly back {sp['scarf_dir']}, and {sp['face_note']} stay sharp and focused",
                    f"AGILE PASSING (+2 PX LIFT): smooth passing beat facing {sp['facing_word']} with controlled upright-athletic spine and head/shoulders rising cleanly 2 pixels; {{near right boot}} stands planted solidly flat on the ground line directly under his hips carrying his weight, while {{far left boot}} bends smoothly low passing neatly beside the planted ankle just 2 to 3 pixels above the floor (controlled agile step, NOT a goofy high kick); both hands keep his two curved amethyst-runed crescent daggers balanced and steady, the two ragged midnight-violet swallowtail scarf tails whip softly in rhythm {sp['scarf_dir']}, and {sp['face_note']} stay sharp",
                    f"GROUNDED PUSH-OFF: athletic grounded push-off facing {sp['facing_word']} with controlled poised spine (NOT bent forward), {{near right boot}} extends smoothly BACKWARD pushing off the ball of the boot still grounded on the floor line while {{far left boot}} reaches briskly FORWARD just 1 to 2 pixels above landing (ZERO airborne leap); both hands poise the two curved amethyst-runed crescent daggers steadily with slight natural combat counterbalance, the two slim ragged midnight-violet swallowtail scarf tails trail fluidly {sp['scarf_dir']}, and {sp['face_note']} stay locked ahead",
                ],
            }
        },
        "sheets": {
            "k": {"keys": "assassin_walk"},
            "a": {"fit": "k"},
            "s": {
                "swap": ["a1", "a2", "a3"],
                "say": "{near right boot} and {far left boot} exchange places completely for the opposite half-stride while keeping the exact same nimble poised upright-athletic stealth posture, steady twin crescent daggers, and flowing midnight-violet swallowtail scarf",
            },
        },
    }
    (walk_dir / "plan.json").write_text(json.dumps(walk_plan, indent=2) + "\n", encoding="utf-8")

    # 3. eclipse_slash (6 keys + 2 combat in-betweens a1->a2 & a4->a5, ZERO between a3->a4 for razor snap!)
    slash_dir = base / "eclipse_slash"
    slash_dir.mkdir(parents=True, exist_ok=True)
    slash_plan = {
        "sprite": sp["sprite"],
        "key": "green",
        "loose": True,
        "who": BASE_WHO,
        "view": sp["view"],
        "limbs": f"two agile arms in dark charcoal sleeves and wrapped brown leather bracers gripping strictly TWO dark curved amethyst-runed crescent daggers (never extra blades or extra hands), and two athletic legs in cuffed strapped brown leather boots planted solidly on the ground line",
        "keep": f"exact {sp['size_str']} proportions (compact 2.8-heads-tall heroic-chibi build, do NOT stretch legs), {sp['face_note']}, {sp['pauldron_note']}, strictly TWO dark curved amethyst-runed crescent daggers with silver crescent ring pommels (never 3 daggers!), TWO slim ragged midnight-violet swallowtail scarf tails flowing dynamically; all eclipse crescent slash arcs and blade glints are painted strictly as CRISP SOLID OPAQUE 1x PIXELS (pure moon-white #f4f2ff core, vivid bright amethyst #c864ff highlight, deep eclipse-violet #9432f0 trail — ZERO blurry glow or semi-transparent haze!) and stay well inside the canvas with generous edge margin",
        "measure": sp["measure"],
        "moves": {
            "eclipse_slash": {
                "what": f"one razor-sharp twin-dagger Eclipse Cross-Slash aimed {sp['slash_dir']}: poised ready stance, agile coil pulling both crescent daggers back as the violet scarf whips behind, peak telegraph hold with sharp moon-silver & amethyst glint along both blades, explosive forward twin amethyst-violet and moon-silver crescent cross-slash arc bursting along the cut, controlled agile follow-through with fading violet-silver trails, and crisp recovery back to guard",
                "room": [136, 128],
                "order": "a1:4 b1:4 a2:5 a3:9 a4:8 b2:6 a5:5 a6:4",
                "events": {"hit": "a4", "release": "a4"},
                "keys": [
                    f"POISED DUAL-DAGGER READY: braced low and sharp on both grounded brown boots facing {sp['facing_word']}, tightening his grip on both curved amethyst-runed crescent daggers as he begins shifting weight onto his rear foot, twin midnight-violet swallowtail scarf tails lifting slightly behind, {sp['face_note']} locked onto his target",
                    f"AGILE COIL WIND-UP: taking a nimble half-step coil on grounded boots facing {sp['facing_word']}, twisting his shoulders to draw BOTH curved crescent daggers tightly back near his ribs/shoulders while the two slim ragged midnight-violet swallowtail scarf tails whip dynamically back {sp['scarf_dir']}, faint crisp moon-silver pixel glints sparking along the curved steel edges",
                    f"PEAK TELEGRAPH CHARGE HOLD: at razor-tight coiled anticipation on firmly grounded boots facing {sp['facing_word']}, both arms pulled back to peak spring-loaded tension holding strictly TWO curved crescent daggers with vivid CRISP SOLID OPAQUE moon-silver white (#f4f2ff) and bright amethyst-violet (#c864ff) glint streaks flaring cleanly along both blade curves (contained on and tightly around the blades, zero blurry haze), twin ragged violet scarf tails streaming taut behind, {sp['face_note']} intense and focused",
                    f"EXPLOSIVE TWIN CRESCENT CROSS-SLASH (HIT / RELEASE FRAME): lunging decisively {sp['slash_dir']} with his lead boot planted solidly forward and rear boot anchored on the ground line, BOTH arms sweeping his twin curved crescent daggers across in a razor-sharp X / twin-crescent slash releasing a bold, crisp SOLID OPAQUE twin amethyst-violet and moon-silver crescent cross-slash arc (vivid moon-white #f4f2ff inner razor edge, bright amethyst #c864ff and eclipse-violet #9432f0 twin curved crescent arcs + 3 to 4 tiny crisp solid violet-white spark pixels — ZERO blurry glow, cleanly inside the frame with generous margin!), midnight-violet swallowtail scarf whipping dramatically behind, {sp['face_note']} fierce",
                    f"AGILE FOLLOW-THROUGH: balanced forward follow-through on both grounded brown boots facing {sp['facing_word']} right after the twin slash, both arms extended cleanly at the end of the cross-cut holding strictly TWO curved crescent daggers while the big crescent arc dissipates leaving only 4 to 5 crisp solid fading amethyst-violet and moon-silver pixel spark trails off the blade tips, twin violet swallowtail scarf tails billowing and starting to settle",
                    f"CRISP GUARD RECOVERY: pulling smoothly back upright onto balanced grounded brown boots facing {sp['facing_word']}, returning both curved amethyst-runed crescent daggers cleanly into his poised ready stance ({sp['daggers_idle']}), all slash arcs and sparks completely gone, twin midnight-violet swallowtail scarf tails settling neatly {sp['scarf_dir']}, {sp['face_note']} calm and ready",
                ],
            }
        },
        "sheets": {
            "k": {"keys": "eclipse_slash"},
            "a": {"fit": "k"},
            "b": {
                "between": [
                    {
                        "from": "a1",
                        "to": "a2",
                        "at": 0.5,
                        "say": f"strictly halfway between BEFORE (a1, poised ready stance) and AFTER (a2, agile wind-up coil) facing {sp['facing_word']}: both brown boots grounded cleanly while shoulders twist halfway into the coil pulling strictly TWO curved amethyst-runed crescent daggers halfway back, twin ragged midnight-violet swallowtail scarf tails starting to sweep back {sp['scarf_dir']}, crisp moon-silver edge highlight beginning to show on the blades",
                    },
                    {
                        "from": "a4",
                        "to": "a5",
                        "at": 0.5,
                        "say": f"strictly halfway between BEFORE (a4, explosive twin amethyst-violet and moon-silver crescent cross-slash burst) and AFTER (a5, agile follow-through with fading sparks) facing {sp['facing_word']}: both brown boots firmly grounded as arms carry both curved crescent daggers halfway toward follow-through rest, the bold solid crescent cross-slash arc breaking cleanly into two thinner crisp solid amethyst-violet and moon-white residual arc slivers and 4 to 5 tiny crisp pixel sparks, swallowtail scarf streaming and beginning to soften",
                    },
                ]
            },
        },
    }
    (slash_dir / "plan.json").write_text(json.dumps(slash_plan, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote Phase 3 plans for {d.upper()} under {base.relative_to(ROOT)}")


if __name__ == "__main__":
    targets = sys.argv[1:] or ["se"]
    for d in targets:
        build_plans_for(d.lower())
