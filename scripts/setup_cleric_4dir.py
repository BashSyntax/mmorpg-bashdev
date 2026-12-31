#!/usr/bin/env python3
"""Generate all 12 painted_motion.py plan.json + ask-k sheets for Cleric S, E, NE, N (0 API spend)."""
from __future__ import annotations
import json, subprocess, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PM = Path("/Users/bash/.agents/skills/generate2dsprite/scripts/painted_motion.py")
BOOT_COLS = ["#391f1e", "#4e2f2a", "#603a31", "#7c523c", "#8f6543", "#a1764c", "#af8354", "#c2945d"]

SPECS = {
    "s": {
        "sprite": "../../views/view-s/cleric_s.png",
        "size_str": "65x96",
        "measure": [12, 0, 53, 37],
        "view": "straight front-facing 3/4 slanted top-down JRPG view, facing directly FORWARD toward the viewer",
        "who": "a compact heroic-chibi young female holy cleric (65x96, about 2.8 heads tall) facing straight FORWARD toward the viewer, wearing a symmetrical full ivory-white rounded cloth hood with royal-blue inner lining and royal-blue-and-gold arched filigree border trim framing her silver-white bangs, golden winged-cross forehead diadem, warm golden-violet eyes, gentle smile, and soft warm chin contour (NO harsh dark chin bar); dressed in an ivory clerical vestment coat with royal-blue inner cape lining flanking both sides, ivory front cross tabard with golden fringe, hanging golden censer on viewer-left hip, tiny sky-blue and warm-amber glass potion vials on viewer-right hip, cuffed brown leather boots, holding ONE ornate brown-and-gold winged-cross open spellbook centered steadily in front of her waist with BOTH hands",
        "limbs_idle": "two symmetrical slender clerical arms in white gold-trimmed sleeves gripping the left and right edges of ONE centered open brown-and-gold winged-cross spellbook with both bare hands, and two short cuffed brown boots planted evenly on the ground line",
        "limbs_walk": "two symmetrical arms holding ONE centered open brown-and-gold spellbook calmly at waist height with both hands, and two short cuffed brown boots beneath the ivory robe hem: {near right boot} (LIME, viewer-left boot) and {far left boot} (VIOLET, viewer-right boot)",
        "keep_face": "symmetrical full ivory-white rounded hood pulled up over her head, crisp open warm golden-violet eyes (NO blinking), soft warm chin contour (STRICTLY NO dark or black bar under the chin), ONE centered open brown-and-gold spellbook held with both hands, hanging golden censer on viewer-left hip, tiny sky-blue and amber vials on viewer-right hip",
        "marks": {
            "near right boot": {"area": [18, 82, 28, 96], "colors": BOOT_COLS, "signal": "lime"},
            "far left boot": {"area": [35, 82, 45, 96], "colors": BOOT_COLS, "signal": "violet"},
        },
        "idle_keys": [
            "GENTLE INHALE RISE (FRONT): standing calmly facing straight FORWARD with both cuffed brown boots planted 100% motionless on the exact ground line, her shoulders, chest, and hooded head rise subtly 1 pixel as she inhales; both hands lift the centered open brown-and-gold spellbook 1 pixel higher as soft warm pale-gold highlights begin shimmering on the open pages, both royal-blue-lined ivory cape flanks ease softly outward by 1 pixel, golden censer on viewer-left hip tilts gently, open warm golden-violet eyes and soft warm chin contour crisp and serene",
            "PEAK SERENE BREATH (FRONT): at the calm peak of her inhale facing straight FORWARD with both cuffed brown boots planted 100% motionless on the exact ground line, her chest, shoulders, hood rim, and silver bangs sit 2 pixels lifted; both hands poise the centered open spellbook 2 pixels higher while its open pages gleam warmly with bright ivory-gold pixel highlights (contained on the pages, zero floating particles), ivory-and-blue cape flanks breathe softly outward, golden censer sways subtly, open golden-violet eyes and soft warm chin spotless",
            "SOFT EXHALE SETTLE (FRONT): exhaling calmly back toward rest facing straight FORWARD with both cuffed brown boots planted 100% motionless on the exact ground line, her chest, shoulders, and ivory hood settle 1 pixel downward; both hands ease the centered open spellbook gently back down as the warm golden page shimmer softens back to cream parchment, cape flanks and golden censer settle softly inward, open golden-violet eyes and soft warm chin spotless"
        ],
        "walk_what": "one calm, dignified, STRICTLY UPRIGHT walking half-stride walking straight FORWARD toward the viewer (0-degree upright spine, zero sprint lean, short natural forward stepping boots beneath the robe hem, at least one foot planted flat on the ground in every drawing, centered spellbook held calmly in both hands)",
        "walk_keys": [
            "COMPOSED FRONT WALK CONTACT (UPRIGHT): walking calmly straight FORWARD toward the viewer with a 100% UPRIGHT 0-degree spine, {near right boot} (viewer-left) steps moderately FORWARD closer toward the viewer planting firmly flat on the ground line, while {far left boot} (viewer-right) trails gently a short step BEHIND beneath the robe hem with its toe still touching the ground line (NO airborne frame); both hands hold the centered open brown-and-gold spellbook steadily at waist height, ivory-and-blue cape flanks and golden censer sway subtly, open golden-violet eyes and soft warm chin spotless facing straight FORWARD",
            "UPRIGHT FRONT WALK PASSING (+2 PX GENTLE BOB): calm passing beat walking straight FORWARD with a 100% UPRIGHT 0-degree spine and hooded head/shoulders rising gently 2 pixels; {near right boot} (viewer-left) stands planted solidly flat on the ground line bearing her weight, while {far left boot} (viewer-right) lifts gently 1 to 2 pixels beneath the ivory robe hem swinging neatly forward for the next step (calm low step, NEVER a high knee); centered open spellbook held smoothly in both hands, cape flanks settling gently, open eyes and soft warm chin spotless facing straight FORWARD",
            "GENTLE FRONT WALK PUSH-OFF (UPRIGHT): calm grounded push-off beat walking straight FORWARD with a 100% UPRIGHT 0-degree spine, {near right boot} (viewer-left) pushes gently off the toe slightly back beneath the robe hem still grounded on the floor line, while {far left boot} (viewer-right) reaches calmly FORWARD ahead ready to plant on the ground line just 1 pixel up; centered open spellbook poised steadily in both hands with tiny natural rhythm, ivory-and-blue cape flanks and golden censer following through softly, open eyes and soft warm chin spotless facing straight FORWARD"
        ],
        "cast_what": "one crisp holy spellcast facing straight FORWARD toward the viewer from her centered open winged-cross grimoire: poised lift, swirling golden gather, peak blazing holy charge hold, explosive radiant golden-white cross-star flare and rising crisp golden runes bursting forward and upward from the open book while keeping her face clearly visible above the book, gentle recoil with fading golden motes, and smooth composed return to idle",
        "cast_keys": [
            "POISED BOOK LIFT (FRONT): grounded solidly facing straight FORWARD with both cuffed brown boots planted on the ground line, both hands lift the centered open brown-and-gold winged-cross spellbook slightly higher in front of her lower chest (clearly below her soft warm chin so her smiling face and eyes stay 100% uncovered), warm sunlit-gold light brightening across the open parchment pages, cape flanks and golden censer poised calmly",
            "SWIRLING RADIANT GATHER (FRONT): bracing gracefully facing straight FORWARD on both grounded brown boots, both hands hold the centered open spellbook chest-high (below her chin) tilted slightly forward as crisp solid bright-gold and ivory-white ribbons of holy light curl 6 to 8 pixels upward from the open pages with 2 to 3 tiny crisp solid golden pixel sparkles rising past either side of the book (never covering her eyes), ivory-and-blue cape flanks flaring slightly outward",
            "PEAK HOLY CHARGE HOLD (FRONT): at full dramatic holy anticipation facing straight FORWARD with both boots grounded firmly slightly wider, both hands hold the centered open spellbook poised brightly in front of her chest (her eyes and soft warm chin fully visible above it), the open pages blazing brilliant solid ivory-white and sunlit gold with a crisp golden-white radiance crest rising cleanly from the book pages, silver bangs, cape flanks, and golden censer lifted subtly by a warm holy updraft",
            "RADIANT RELEASE BURST (FRONT HIT / RELEASE): bracing symmetrically in a decisive grounded stance facing straight FORWARD, both hands thrust the centered open spellbook crisply forward unleashing a vivid, razor-crisp SOLID OPAQUE golden-white 8-point cross-star light burst (24 to 30 pixels across, bright ivory-white core, vivid sunlit gold rays, warm amber edge — ZERO blurry halo!) centered directly over the open book chest area (leaving her eyes, diadem, and hood clearly visible above the burst!) plus 4 to 6 crisp solid rising golden holy runes and diamond sparks flanking left and right, ivory-and-blue cape billowing wide on both sides",
            "GENTLE HOLY RECOIL (FRONT): easing smoothly back upright facing straight FORWARD on both grounded brown boots, both hands lowering the centered open spellbook slightly toward waist height as the big cross-star burst vanishes leaving 4 to 5 tiny crisp solid fading gold and ivory pixel motes drifting upward off the cooling parchment pages, cape flanks and golden censer settling softly downward, soft warm chin and open golden-violet eyes serene",
            "COMPOSED RETURN TO IDLE (FRONT): standing smoothly upright facing straight FORWARD with both brown boots planted squarely on the ground line, both hands lowering the centered open brown-and-gold spellbook cleanly back to calm waist rest (all golden motes gone, warm cream parchment pages), cape flanks and censer resting neatly, open warm golden-violet eyes and spotless soft warm chin"
        ],
        "cast_b1": "strictly halfway between BEFORE (a1, poised front book lift) and AFTER (a2, swirling golden gather): facing straight FORWARD with both boots planted, both hands raising the centered open spellbook halfway higher (below her chin) while warm golden light brightens halfway across the open pages with 1 to 2 tiny crisp solid golden sparkles beginning to rise cleanly off the book, open eyes and soft warm chin spotless",
        "cast_b2": "strictly halfway between BEFORE (a4, blazing front golden-white cross-star burst) and AFTER (a5, gentle front recoil with tiny motes): facing straight FORWARD on grounded boots, both hands drawing the centered open spellbook halfway back toward waist height as the golden cross-star shrinks halfway into a crisp smaller golden sparkle star on the open pages plus 4 tiny rising solid golden holy runes drifting upward past either cheek (face & eyes clear), cape flanks settling halfway down"
    },
    "e": {
        "sprite": "../../views/view-e/cleric_e.png",
        "size_str": "61x96",
        "measure": [0, 0, 42, 37],
        "view": "strict pure right-facing side profile (90 degrees right) in 32-bit HD-2D JRPG view, facing strictly RIGHT",
        "who": "a compact heroic-chibi young female holy cleric (61x96, about 2.8 heads tall) in strict PURE RIGHT-FACING SIDE PROFILE (90 degrees right), wearing a full ivory-white rounded cloth hood in crisp side profile with pointed back hood tail extending left, royal-blue-and-gold arched filigree border trim, silver bangs, golden diadem edge, and warm golden-violet eye in side profile; dressed in an ivory clerical coat with royal-blue inner cape lining sweeping gently back-left, hanging golden censer cleanly at her hip, cuffed brown leather boots in side stance, holding ONE ornate brown-and-gold winged-cross open spellbook steadily forward to the RIGHT with both hands",
        "limbs_idle": "her near right arm in a white gold-trimmed sleeve extending forward to hold ONE single ornate brown-and-gold winged-cross open spellbook steadily forward to the RIGHT (with far hand supporting the far edge), and two short legs in cuffed brown leather boots planted solidly in side stance on the ground line",
        "limbs_walk": "her clerical arms holding ONE single open brown-and-gold spellbook calmly forward to the RIGHT at waist height, and two short legs in cuffed brown leather boots peeking beneath the robe hem in crisp side profile: {near right boot} (LIME, nearer side boot) and {far left boot} (VIOLET, farther side boot)",
        "keep_face": "strict pure right-facing 90-degree side profile, full ivory-white rounded hood with pointed back hood tail pointing left, crisp open golden-violet eye in profile (NO blinking), ONE single open brown-and-gold spellbook held forward to the RIGHT, hanging golden censer at hip, royal-blue inner cape lining sweeping back-left",
        "marks": {
            "near right boot": {"area": [[17, 83], [27, 83], [31, 96], [17, 96]], "colors": BOOT_COLS, "signal": "lime"},
            "far left boot": {"area": [[27, 82], [35, 82], [37, 94], [28, 94]], "colors": BOOT_COLS, "signal": "violet"},
        },
        "idle_keys": [
            "GENTLE INHALE RISE (SIDE RIGHT): standing calmly in strict RIGHT side profile with both cuffed brown boots planted 100% motionless on the exact ground line, her shoulders, chest, and hooded profile head lift subtly 1 pixel as she inhales; her hands lift the forward open brown-and-gold spellbook 1 pixel higher with faint warm pale-gold highlights beginning along the open pages, the royal-blue-lined ivory cape back eases 1 pixel gently back-left, hanging golden censer tilts 1 pixel softly, crisp open golden-violet profile eye serene facing RIGHT",
            "PEAK SERENE BREATH (SIDE RIGHT): at the calm peak of her breath in strict RIGHT side profile with both boots planted 100% motionless on the exact ground line, her chest, shoulders, hood rim, and pointed back hood tail sit 2 pixels gently lifted; her hands poise the single forward open spellbook 2 pixels higher as its open pages gleam warmly with bright ivory-gold pixel highlights (contained on the pages, zero floating particles), ivory-and-blue cape hem breathes softly outward back-left, golden censer sways subtly, crisp open profile eye facing RIGHT",
            "SOFT EXHALE SETTLE (SIDE RIGHT): exhaling smoothly back toward rest in strict RIGHT side profile with both boots planted 100% motionless on the exact ground line, her chest, shoulders, and ivory hood settle 1 pixel back down; her hands lower the single forward open spellbook smoothly as the warm golden page shimmer softens back to cream parchment, cape hem and hanging golden censer settle softly inward, crisp open profile eye facing RIGHT"
        ],
        "walk_what": "one calm, dignified, STRICTLY UPRIGHT walking half-stride in strict pure RIGHT side profile (0-degree upright spine, zero sprint lean, crisp short natural side-profile walking stride beneath the robe hem, at least one boot planted flat on the ground in every drawing, spellbook held calmly forward to the RIGHT)",
        "walk_keys": [
            "COMPOSED SIDE WALK CONTACT (UPRIGHT): walking calmly to the RIGHT in strict 90-degree side profile with a 100% UPRIGHT 0-degree spine, {near right boot} steps moderately FORWARD to the RIGHT planting flat on the ground line, while {far left boot} extends gently a short walking step BACKWARD to the LEFT beneath the robe hem with its toe still touching the ground line (NO airborne frame, NO high heel kick); hands hold the single open brown-and-gold spellbook steadily forward to the RIGHT at waist height, ivory-and-blue cape back and hanging golden censer sway softly back-left, crisp open profile eye looking RIGHT",
            "UPRIGHT SIDE WALK PASSING (+2 PX GENTLE BOB): calm passing beat in strict RIGHT side profile with a 100% UPRIGHT 0-degree spine and hooded head/shoulders rising gently 2 pixels; {near right boot} stands planted solidly flat on the ground line directly beneath her torso carrying her weight, while {far left boot} passes neatly right beside the planted ankle lifted just 1 to 2 pixels above the floor beneath the robe hem (calm low passing step, NEVER a high knee); hands hold the single open spellbook smoothly forward to the RIGHT, cape back and golden censer hanging with soft rhythm, profile eye calm facing RIGHT",
            "GENTLE SIDE WALK PUSH-OFF (UPRIGHT): calm grounded push-off beat in strict RIGHT side profile with a 100% UPRIGHT 0-degree spine, {near right boot} pushes gently off its toe a short walking step BACKWARD to the LEFT still grounded on the floor line, while {far left boot} swings calmly FORWARD to the RIGHT beneath the front robe hem just 1 pixel above landing; hands keep the single open spellbook poised steadily forward to the RIGHT with subtle 1-pixel rhythm, royal-blue-lined ivory cape back and hanging golden censer trailing softly back-left, profile eye serene facing RIGHT"
        ],
        "cast_what": "one crisp holy spellcast aimed straight RIGHT in pure side profile from her forward open winged-cross grimoire: poised lift, swirling golden gather, peak blazing holy charge hold, explosive radiant golden-white cross-star flare and rising crisp golden runes bursting straight RIGHT from the open spellbook, gentle recoil with fading golden motes, and smooth composed return to idle",
        "cast_keys": [
            "POISED BOOK LIFT (SIDE RIGHT): grounded solidly in strict RIGHT side profile with both cuffed brown boots planted on the ground line, she lifts her single open brown-and-gold spellbook slightly higher forward-right (clearly below her profile face), warm sunlit-gold light beginning to brighten across the open pages, cape back and hanging golden censer poised calmly",
            "SWIRLING RADIANT GATHER (SIDE RIGHT): bracing gracefully in strict RIGHT side profile on both grounded boots, she raises the single open spellbook chest-high forward-right as crisp solid bright-gold and ivory-white ribbons of holy light curl 6 to 8 pixels upward from the open pages with 2 to 3 tiny crisp solid golden pixel sparkles rising cleanly above the book, royal-blue-lined ivory cape sweeping slightly back-left, golden censer tilting back",
            "PEAK HOLY CHARGE HOLD (SIDE RIGHT): at full dramatic holy anticipation in strict RIGHT side profile with both boots planted firmly, leaning slightly back as she holds the single open spellbook raised forward-right at chest height, the open pages blazing brilliant solid ivory-white and sunlit gold with a crisp upright golden-white radiance crest rising 12 to 15 pixels cleanly above the book spine, pointed hood tail, royal-blue-lined ivory cape, and golden censer lifted subtly back-left by holy updraft",
            "RADIANT RELEASE BURST (SIDE RIGHT HIT / RELEASE): lunging into a crisp grounded side-profile casting stance (forward boot braced right, rear boot grounded back-left), thrusting the single open spellbook decisively forward to the RIGHT to unleash a vivid, razor-crisp SOLID OPAQUE golden-white 8-point cross-star light burst (22 to 28 pixels across, bright ivory-white core, vivid sunlit gold rays, warm amber outer edge — ZERO blurry halo!) plus 4 to 6 crisp solid tiny golden holy runes and diamond sparks bursting forward-right cleanly out of the open book pages, ivory-and-blue cape billowing dramatically back-left, golden censer swinging back",
            "GENTLE HOLY RECOIL (SIDE RIGHT): easing smoothly back upright in strict RIGHT side profile on both grounded brown boots, lowering the single open spellbook slightly back toward waist height as the big cross-star burst vanishes leaving 4 to 5 tiny crisp solid fading gold and ivory pixel motes drifting upward off the cooling parchment pages, cape back and golden censer settling softly downward",
            "COMPOSED RETURN TO IDLE (SIDE RIGHT): standing smoothly upright in strict RIGHT side profile with both brown boots planted neatly on the ground line, holding the single open brown-and-gold spellbook calmly forward-right at waist rest (all golden motes completely gone, warm cream parchment pages), cape back and hanging golden censer resting cleanly, open golden-violet profile eye serene"
        ],
        "cast_b1": "strictly halfway between BEFORE (a1, poised side-right book lift) and AFTER (a2, swirling golden gather): strict RIGHT side profile with grounded boots, hands lifting the single open spellbook halfway higher forward-right while warm golden light brightens halfway across the open pages with 1 to 2 tiny crisp solid golden sparkles beginning to rise cleanly off the book spine, cape starting to lift slightly back-left",
        "cast_b2": "strictly halfway between BEFORE (a4, blazing side-right golden-white cross-star burst) and AFTER (a5, gentle side-right recoil with tiny motes): strict RIGHT side profile on grounded boots, drawing the single open spellbook halfway back toward waist height as the golden cross-star shrinks halfway into a crisp smaller golden sparkle star on the open pages plus 4 tiny rising solid golden holy runes drifting upward off the book, cape billowing halfway back down"
    },
    "ne": {
        "sprite": "../../views/view-ne/cleric_ne.png",
        "size_str": "61x96",
        "measure": [8, 0, 51, 37],
        "view": "back-right three-quarter (NE) slanted top-down JRPG view, turned away from the viewer and facing up-right",
        "who": "a compact heroic-chibi young female holy cleric (61x96, about 2.8 heads tall) seen from BACK-RIGHT 3/4 VIEW (NE, turned away facing up-right, NO face visible), wearing a smooth ivory-white rounded cloth hood from behind with small pointed hood tip on the upper-left and royal-blue-and-gold rim peeking along the far right edge, ivory shoulder capelet with golden filigree trim, flowing ivory clerical cloak back with golden filigree hem border and deep royal-blue inner lining peeking along the bottom hem corners, grounded cuffed brown leather boots angled away up-right, holding ONE ornate brown-and-gold open spellbook whose corner and hand peek forward on the right side",
        "limbs_idle": "her cloaked back and shoulders with the outer corner of her single brown-and-gold open spellbook and right hand peeking cleanly forward on the right side, and two cuffed brown boots planted solidly beneath the ivory cloak hem on the ground line",
        "limbs_walk": "her cloaked back and shoulders with the outer edge of her open brown-and-gold spellbook held steadily forward on the right side, and two short cuffed brown boots peeking cleanly beneath the golden-trimmed ivory cloak hem: {far left boot} (VIOLET, viewer-left rear boot) and {near right boot} (LIME, viewer-right forward boot)",
        "keep_face": "back-right 3/4 view turned away up-right (NO face visible!), smooth ivory-white rounded hood back with pointed tip upper-left, ivory shoulder capelet with golden filigree border, flowing ivory cloak back with golden filigree lower hem and deep royal-blue inner lining at bottom corners, single open brown-and-gold spellbook corner peeking calmly on the right side",
        "marks": {
            "far left boot": {"area": [16, 84, 27, 95], "colors": BOOT_COLS, "signal": "violet"},
            "near right boot": {"area": [33, 83, 47, 96], "colors": BOOT_COLS, "signal": "lime"},
        },
        "idle_keys": [
            "GENTLE INHALE RISE (BACK-RIGHT NE): standing calmly turned away up-right (NO face visible) with both cuffed brown boots planted 100% motionless on the exact ground line, her cloaked shoulders and ivory hood back lift subtly 1 pixel as she inhales; the peeking right edge of her open brown-and-gold spellbook lifts 1 pixel higher with faint warm pale-gold highlights glowing softly along the page edge, the golden-trimmed ivory cloak hem eases outward 1 pixel softly revealing a sliver more royal-blue inner lining",
            "PEAK SERENE BREATH (BACK-RIGHT NE): at the calm peak of her breath turned away up-right (NO face visible) with both cuffed brown boots planted 100% motionless on the exact ground line, her ivory hood back, pointed hood tip, and golden-trimmed shoulder capelet sit 2 pixels gently lifted; the peeking open spellbook on the right side sits 2 pixels higher with warm sunlit-gold highlights gleaming along its open pages (zero floating particles), the ivory cloak hem breathes gently outward with soft royal-blue lining accent",
            "SOFT EXHALE SETTLE (BACK-RIGHT NE): exhaling smoothly back toward rest turned away up-right (NO face visible) with both cuffed brown boots planted 100% motionless on the exact ground line, her ivory hood back and shoulder capelet settle 1 pixel back down; the peeking open spellbook lowers smoothly back as the warm page shimmer fades to cream parchment, ivory cloak hem settles gently inward"
        ],
        "walk_what": "one calm, dignified, STRICTLY UPRIGHT walking half-stride walking away UP-RIGHT (NE, back-right 3/4 view, NO face visible, 0-degree upright spine, zero sprint lean, short natural alternating boots peeking beneath the ivory cloak hem, at least one boot grounded on the floor line every drawing)",
        "walk_keys": [
            "COMPOSED NE WALK CONTACT (UPRIGHT): walking calmly away UP-RIGHT (back-right 3/4 view, NO face visible) with a 100% UPRIGHT 0-degree spine, {near right boot} (viewer-right) steps moderately FORWARD up-right planting flat on the ground line, while {far left boot} (viewer-left) trails gently a short step BACKWARD beneath the ivory cloak hem with its toe still touching the ground line (NO airborne frame); the right edge of her open brown-and-gold spellbook stays steady forward-right, ivory cloak hem with golden filigree and royal-blue inner corners sways subtly",
            "UPRIGHT NE WALK PASSING (+2 PX GENTLE BOB): calm passing beat walking away UP-RIGHT (NO face visible) with a 100% UPRIGHT 0-degree spine and ivory hood/shoulders rising gently 2 pixels; {near right boot} (viewer-right) stands planted solidly flat on the ground line bearing her weight, while {far left boot} (viewer-left) lifts gently 1 to 2 pixels beneath the ivory cloak hem passing neatly forward for the next step (calm low step, NEVER a high heel kick); ivory cloak hem and peeking spellbook corner move smoothly in gentle rhythm",
            "GENTLE NE WALK PUSH-OFF (UPRIGHT): calm grounded push-off beat walking away UP-RIGHT (NO face visible) with a 100% UPRIGHT 0-degree spine, {near right boot} (viewer-right) pushes gently off its toe a short step back still grounded on the floor line, while {far left boot} (viewer-left) swings calmly forward-right beneath the cloak hem just 1 pixel above landing; golden-trimmed ivory cloak back and peeking open spellbook edge follow through softly"
        ],
        "cast_what": "one crisp holy spellcast facing away UP-RIGHT (back-right 3/4 NE view, NO face visible): raising her open spellbook up-right past her right shoulder as golden light gathers, peak holy charge updraft on her ivory cloak back, explosive radiant golden-white cross-star flare and rising golden runes bursting clearly upward-right past her right shoulder/hood, gentle cloak recoil with fading golden motes, and smooth composed return to idle",
        "cast_keys": [
            "POISED BOOK LIFT (BACK-RIGHT NE): grounded solidly in back-right 3/4 view (NO face visible) with both brown boots planted on the ground line, she lifts her open brown-and-gold spellbook slightly higher up-right past her right shoulder as warm sunlit-gold light begins glowing on the visible open pages, ivory cloak back and golden capelet poised steadily",
            "SWIRLING RADIANT GATHER (BACK-RIGHT NE): bracing gracefully in back-right 3/4 view on both grounded boots, she raises the open spellbook higher on the right side as crisp solid bright-gold and ivory-white ribbons of holy light curl 6 to 8 pixels upward past her right hood edge with 2 to 3 tiny crisp solid golden pixel sparkles rising cleanly, ivory cloak back and royal-blue inner hem lifting slightly from gathering magic",
            "PEAK HOLY CHARGE HOLD (BACK-RIGHT NE): at full dramatic holy anticipation in back-right 3/4 view with both boots planted firmly, her raised spellbook on the right side blazes brilliant solid ivory-white and sunlit gold with a crisp upright golden-white radiance crest rising 12 to 15 pixels cleanly above her right shoulder/book spine, her ivory hood tip, golden-trimmed capelet, and flowing ivory cloak hem lifted dramatically by warm holy updraft revealing deep royal-blue inner lining underneath",
            "RADIANT RELEASE BURST (BACK-RIGHT NE HIT / RELEASE): lunging into a decisive grounded back-right 3/4 casting stance (boots braced solidly on the ground line), thrusting the open spellbook decisively up-right to unleash a vivid, razor-crisp SOLID OPAQUE golden-white 8-point cross-star light burst (22 to 28 pixels across, bright ivory-white core, vivid sunlit gold rays, warm amber edge — ZERO blurry halo!) plus 4 to 6 crisp solid tiny golden holy runes and diamond sparks bursting clearly up-and-right past her right shoulder/hood (her clean ivory hood & golden-trimmed cloak back staying 100% readable on the left!), ivory cloak billowing back-left revealing royal-blue inner lining",
            "GENTLE HOLY RECOIL (BACK-RIGHT NE): easing smoothly back upright in back-right 3/4 view on both grounded brown boots, lowering the peeking open spellbook slightly on the right side as the big cross-star burst vanishes leaving 4 to 5 tiny crisp solid fading gold and ivory pixel motes drifting upward off the right page edge, ivory cloak hem settling softly downward",
            "COMPOSED RETURN TO IDLE (BACK-RIGHT NE): standing smoothly upright in back-right 3/4 view (NO face visible) with both brown boots planted squarely on the ground line, open brown-and-gold spellbook corner lowered cleanly back to calm rest on the right (all golden motes completely gone), ivory hood back and golden-trimmed cloak resting neatly"
        ],
        "cast_b1": "strictly halfway between BEFORE (a1, poised NE book lift) and AFTER (a2, swirling golden gather): back-right 3/4 view (NO face visible) with grounded boots, spellbook peeking halfway higher on the right side while warm golden light brightens halfway on the visible open pages with 1 to 2 tiny crisp solid golden sparkles starting to rise cleanly past her right hood edge",
        "cast_b2": "strictly halfway between BEFORE (a4, blazing NE golden-white cross-star burst) and AFTER (a5, gentle NE recoil with tiny motes): back-right 3/4 view on grounded boots, drawing the spellbook halfway back on the right side as the golden cross-star shrinks halfway into a crisp smaller golden sparkle star on the peeking book edge plus 4 tiny rising solid golden holy runes drifting skyward right of her hood, ivory cloak settling halfway back down"
    },
    "n": {
        "sprite": "../../views/view-n/cleric_n.png",
        "size_str": "67x96",
        "measure": [13, 0, 53, 37],
        "view": "straight pure back view (N) in 32-bit HD-2D JRPG view, turned directly AWAY from the viewer",
        "who": "a compact heroic-chibi young female holy cleric (67x96, about 2.8 heads tall) seen from STRAIGHT PURE BACK VIEW (N, turned directly away, NO face visible), wearing a smooth symmetrical ivory-white rounded cloth hood from behind with small pointed hood tip resting gently at upper center back, symmetrical ivory shoulder capelet featuring a prominent centered golden cross and golden filigree border trim, flowing symmetrical ivory clerical cloak back with golden filigree hem border and deep royal-blue inner lining visible in the lower center split and outer corners, and grounded symmetrical cuffed brown leather boots facing straight away",
        "limbs_idle": "her symmetrical cloaked back and shoulders (book held in front out of sight except during raised cast), and two symmetrical cuffed brown leather boots planted squarely on the ground line facing away",
        "limbs_walk": "her symmetrical cloaked back with centered golden cross on the shoulder capelet, and two short symmetrical cuffed brown boots peeking cleanly beneath the golden-trimmed ivory cloak hem: {near right boot} (LIME, viewer-left boot) and {far left boot} (VIOLET, viewer-right boot)",
        "keep_face": "straight pure back view turned directly away (NO face visible!), symmetrical ivory-white rounded hood back with centered pointed hood tip, prominent centered golden cross on her ivory shoulder capelet back, flowing ivory cloak back with golden filigree hem and deep royal-blue inner lining at center split and outer corners",
        "marks": {
            "near right boot": {"area": [16, 85, 29, 96], "colors": BOOT_COLS, "signal": "lime"},
            "far left boot": {"area": [38, 85, 51, 96], "colors": BOOT_COLS, "signal": "violet"},
        },
        "idle_keys": [
            "GENTLE INHALE RISE (PURE BACK N): standing calmly facing straight AWAY (NO face visible) with both symmetrical cuffed brown boots planted 100% motionless on the exact ground line, her ivory hood back and golden-cross shoulder capelet rise subtly 1 pixel as she inhales; the symmetrical ivory cloak hem billows gently outward 1 pixel on both sides softly revealing a crisp touch more deep royal-blue lining at the lower center split and outer corners",
            "PEAK SERENE BREATH (PURE BACK N): at the calm peak of her breath facing straight AWAY (NO face visible) with both cuffed brown boots planted 100% motionless on the exact ground line, her symmetrical ivory hood back, pointed center hood tip, and golden-cross shoulder capelet sit 2 pixels gently lifted; the ivory cloak back breathes gracefully outward with soft subtle warm gold glint along the capelet cross and lower hem filigree",
            "SOFT EXHALE SETTLE (PURE BACK N): exhaling smoothly back toward rest facing straight AWAY (NO face visible) with both cuffed brown boots planted 100% motionless on the exact ground line, her symmetrical ivory hood back and golden-cross shoulder capelet settle 1 pixel back down; the ivory cloak hem drifts gently inward back toward neutral symmetry"
        ],
        "walk_what": "one calm, dignified, STRICTLY UPRIGHT walking half-stride walking straight AWAY from the viewer (N pure back view, NO face visible, 0-degree upright spine, zero sprint lean, short natural alternating boots peeking beneath the symmetrical ivory cloak hem, at least one boot grounded on the floor line every drawing)",
        "walk_keys": [
            "COMPOSED BACK WALK CONTACT (UPRIGHT): walking calmly straight AWAY from the viewer (pure back view, NO face visible) with a 100% UPRIGHT 0-degree spine, {near right boot} (viewer-left) steps moderately FORWARD away from the viewer planting flat on the ground line, while {far left boot} (viewer-right) trails gently a short step closer behind with its heel slightly lifted and toe still touching the ground line (NO airborne frame); symmetrical ivory hood back, golden-cross capelet, and royal-blue split cloak hem sway with subtle gentle walk rhythm",
            "UPRIGHT BACK WALK PASSING (+2 PX GENTLE BOB): calm passing beat walking straight AWAY (NO face visible) with a 100% UPRIGHT 0-degree spine and symmetrical ivory hood/shoulders rising gently 2 pixels; {near right boot} (viewer-left) stands planted solidly flat on the ground line carrying her weight, while {far left boot} (viewer-right) lifts gently 1 to 2 pixels beneath the ivory cloak hem swinging neatly forward away from the viewer (calm low step, NEVER a high heel kick); ivory cloak hem and centered golden cross stay crisp and steady",
            "GENTLE BACK WALK PUSH-OFF (UPRIGHT): calm grounded push-off beat walking straight AWAY (NO face visible) with a 100% UPRIGHT 0-degree spine, {near right boot} (viewer-left) pushes gently off its toe still grounded on the floor line, while {far left boot} (viewer-right) reaches calmly forward away from the viewer just 1 pixel above landing; symmetrical golden-trimmed ivory cloak back and blue lower split sway gently in natural follow-through"
        ],
        "cast_what": "one crisp holy spellcast facing straight AWAY from the viewer (pure back view N, NO face visible): raising her spellbook upward in front of her so warm golden light & ribbons surge above her shoulders/hood, peak blazing holy updraft lifting her ivory cloak back, explosive radiant golden-white cross-star rays and rising holy runes bursting cleanly upward and outward above her hood/shoulders, gentle settling recoil with fading golden motes, and smooth composed return to idle",
        "cast_keys": [
            "POISED CAST START (PURE BACK N): grounded solidly facing straight AWAY (NO face visible) with both symmetrical brown boots planted on the ground line, her cloaked elbows lift slightly outward as she raises her spellbook in front of her chest, subtle warm sunlit-gold edge light peeking slightly past both sides of her ivory shoulder capelet",
            "SWIRLING RADIANT GATHER (PURE BACK N): bracing gracefully facing straight AWAY on both grounded boots, crisp solid bright-gold and ivory-white ribbons of holy light curl 8 to 10 pixels upward symmetrically from behind both shoulders and past the sides of her ivory hood with 2 to 3 tiny crisp solid golden pixel sparkles rising cleanly above her hood, ivory cloak hem and golden-cross capelet lifting subtly from gathering magic",
            "PEAK HOLY CHARGE HOLD (PURE BACK N): at full dramatic holy anticipation facing straight AWAY with both boots braced slightly wider on the ground line, a blazing solid ivory-white and vivid sunlit-gold radiance crown surges 14 to 16 pixels straight upward cleanly above her symmetrical ivory hood and golden-cross shoulder capelet, her flowing ivory cloak hem lifted dramatically upward revealing the deep royal-blue inner lining underneath",
            "RADIANT RELEASE BURST (PURE BACK N HIT / RELEASE): bracing wide and solidly in a decisive grounded stance facing straight AWAY, unleashing a vivid, razor-crisp SOLID OPAQUE golden-white 8-point cross-star light burst (26 to 32 pixels wide, bright ivory-white core, vivid sunlit gold rays, warm amber outer edge — ZERO blurry halo!) soaring cleanly just above and behind the top of her ivory hood and shoulders (leaving her symmetrical hood, golden-cross capelet, and billowing royal-blue-lined ivory cloak 100% readable below!) plus 4 to 6 crisp solid tiny golden holy runes and diamond sparks rising outward on both sides",
            "GENTLE HOLY RECOIL (PURE BACK N): easing smoothly back upright facing straight AWAY on both grounded brown boots as the blazing overhead cross-star vanishes leaving 4 to 5 tiny crisp solid fading gold and ivory pixel motes drifting upward above her ivory hood and shoulders, symmetrical ivory cloak hem settling softly downward",
            "COMPOSED RETURN TO IDLE (PURE BACK N): standing smoothly upright facing straight AWAY (NO face visible) with both symmetrical brown boots planted squarely on the ground line, all golden motes completely gone, symmetrical ivory hood back, centered golden-cross capelet, and royal-blue split cloak hem resting calmly"
        ],
        "cast_b1": "strictly halfway between BEFORE (a1, poised pure back cast start) and AFTER (a2, swirling golden gather above shoulders): straight pure back view (NO face visible) with grounded boots, subtle warm sunlit-gold glow rising halfway around her shoulders with 1 to 2 tiny crisp solid golden sparkles beginning to float cleanly beside her ivory hood, symmetrical cloak hem starting to stir gently",
        "cast_b2": "strictly halfway between BEFORE (a4, blazing overhead golden-white cross-star burst) and AFTER (a5, gentle pure back recoil with tiny motes): straight pure back view on grounded boots, the overhead golden cross-star shrinking halfway into a crisp smaller golden sparkle star crowning just above her ivory hood plus 4 tiny rising solid golden holy runes drifting skyward on both sides, symmetrical ivory cloak settling halfway back down"
    },
}

for d, sp in SPECS.items():
    base = ROOT / f"art/cleric/anim_{d}"
    # 1. idle_breath plan
    idle_dir = base / "idle_breath"
    idle_dir.mkdir(parents=True, exist_ok=True)
    idle_plan = {
        "sprite": sp["sprite"],
        "key": "magenta",
        "who": sp["who"],
        "view": sp["view"],
        "limbs": sp["limbs_idle"],
        "keep": f"exact {sp['size_str']} proportions, {sp['keep_face']}, BOTH cuffed brown boots planted 100% motionless on the exact same ground spots, NO floating runes or stray sparkles outside the silhouette",
        "measure": sp["measure"],
        "moves": {
            "idle_breath": {
                "what": f"a calm, serene RPG idle breathing loop standing in place ({d.upper()} view): subtle organic rise and settle of shoulders, hood, coat hem, and gentle warm golden shimmer while both boots remain 100% planted motionless on the ground",
                "loop": True,
                "room": [92, 108],
                "order": "sprite:22 a1:20 a2:24 a3:20",
                "keys": sp["idle_keys"],
            }
        },
        "sheets": {"k": {"keys": "idle_breath"}, "a": {"fit": "k"}},
    }
    (idle_dir / "plan.json").write_text(json.dumps(idle_plan, indent=2), encoding="utf-8")

    # 2. cleric_walk plan
    walk_dir = base / "cleric_walk"
    walk_dir.mkdir(parents=True, exist_ok=True)
    walk_plan = {
        "sprite": sp["sprite"],
        "key": "magenta",
        "who": sp["who"],
        "view": sp["view"],
        "limbs": sp["limbs_walk"],
        "keep": f"STRICTLY COMPOSED UPRIGHT WALK — ZERO forward sprint lean (0-degree upright spine!), ZERO airborne frames (at least one boot stays grounded on the floor line in EVERY drawing), ZERO high rear heel kick, exact {sp['size_str']} proportions, {sp['keep_face']}, NO floating runes or stray pixels",
        "measure": sp["measure"],
        "marks": sp["marks"],
        "moves": {
            "cleric_walk": {
                "what": sp["walk_what"],
                "loop": True,
                "legs": ["far left boot", "near right boot"],
                "beat": 6,
                "ticks": [5, 7],
                "room": [96, 108],
                "order": "a1 a2 a3 s1 s2 s3",
                "events": {"step_r": "a1", "step_l": "s1"},
                "keys": sp["walk_keys"],
            }
        },
        "sheets": {
            "k": {"keys": "cleric_walk"},
            "a": {"fit": "k"},
            "s": {
                "swap": ["a1", "a2", "a3"],
                "say": "{near right boot} and {far left boot} exchange places completely beneath the ivory clerical robe hem while keeping the exact same 0-degree upright walk posture",
            },
        },
    }
    (walk_dir / "plan.json").write_text(json.dumps(walk_plan, indent=2), encoding="utf-8")

    # 3. radiant_cast plan
    cast_dir = base / "radiant_cast"
    cast_dir.mkdir(parents=True, exist_ok=True)
    cast_plan = {
        "sprite": sp["sprite"],
        "key": "magenta",
        "loose": True,
        "who": sp["who"],
        "view": sp["view"],
        "limbs": sp["limbs_idle"],
        "keep": f"exact {sp['size_str']} proportions, {sp['keep_face']}; all holy golden light/cross-star/rune VFX are painted strictly as CRISP SOLID OPAQUE 1x PIXELS (bright ivory-white core, vivid sunlit gold body, warm amber edge — ZERO blurry glow or semi-transparent halo!) and stay well inside the cell bounds with generous margin",
        "measure": sp["measure"],
        "moves": {
            "radiant_cast": {
                "what": sp["cast_what"],
                "room": [128, 128],
                "order": "a1:4 b1:4 a2:5 a3:10 a4:8 b2:6 a5:5 a6:5",
                "events": {"hit": "a4", "release": "a4"},
                "keys": sp["cast_keys"],
            }
        },
        "sheets": {
            "k": {"keys": "radiant_cast"},
            "a": {"fit": "k"},
            "b": {
                "between": [
                    {"from": "a1", "to": "a2", "at": 0.5, "say": sp["cast_b1"]},
                    {"from": "a4", "to": "a5", "at": 0.5, "say": sp["cast_b2"]},
                ]
            },
        },
    }
    (cast_dir / "plan.json").write_text(json.dumps(cast_plan, indent=2), encoding="utf-8")

    # Run ask --sheet k for all 3 moves
    for mv in ["idle_breath", "cleric_walk", "radiant_cast"]:
        ask_dir = base / mv / "ask-k"
        if ask_dir.exists():
            continue
        cmd = [sys.executable, str(PM), "ask", "--plan", str(base / mv / "plan.json"), "--sheet", "k", "--output-dir", str(ask_dir)]
        r = subprocess.run(cmd, cwd=str(ROOT), capture_output=True, text=True)
        if r.returncode != 0:
            print(f"ERROR {d}/{mv}:", r.stdout, r.stderr)
            sys.exit(1)
        out = json.loads(r.stdout.strip().splitlines()[-1])
        print(f"OK {d.upper()}/{mv}: drawings={out['drawings']} warnings={out['warnings']}")

# Build 4-panel boot-dye QA check for cleric_walk across S, E, NE, N
imgs = [Image.open(ROOT / f"art/cleric/anim_{d}/cleric_walk/ask-k/1-sprite.png").convert("RGB").resize((300, 300), Image.NEAREST) for d in ["s", "e", "ne", "n"]]
sheet = Image.new("RGB", (300 * 4, 300), (255, 0, 255))
for i, im in enumerate(imgs):
    sheet.paste(im, (i * 300, 0))
sheet.save("/Users/bash/.gemini/antigravity/brain/e3d9b47f-bb9f-4d82-a071-9b4b53f609ad/cleric_review/cleric_4dir_walk_dyes.png")
print("Saved cleric_4dir_walk_dyes.png")
