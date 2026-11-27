# Default: use PixelLab cache/API, auto-switch to local skill on limit
npm run generate:warrior

# Unlimited free local 8-POV generation (writes to public/sprites/warrior/)
npm run generate:warrior -- --provider=local

# Strict PixelLab only (fails if quota hit)
npm run generate:warrior -- --provider=pixellab

# Dry-run preview (0 credits)
npm run generate:warrior -- --provider=auto --dry-run


# Regenerate and re-stitch ONLY idle (keeps base/ and attack/ untouched)
npm run gen:idle

# Regenerate and re-stitch ONLY idle + walk together
npm run generate:warrior -- --only=idle,walk --force

# Regenerate ONLY idle using the free local skill
npm run gen:idle -- --provider=local

# Re-stitch atlases from existing cached frames after manual edits (0 API calls)
npm run stitch:warrior
npm run stitch:warrior -- --only=idle

# Indonesian prompt (Ksatria Perak)
npm run gen:char -- --name=ksatria --desc="ksatria zirah perak, jubah merah, helm, membawa perisai dan pedang"

# Fire Mage
npm run gen:char -- --name=fire_mage --desc="fire mage wearing crimson robe, gold trim, pointed wizard hat, holding glowing staff"

# 128x128 Boss (Orc Warlord -> 512x1024 atlases)
npm run gen:char -- --name=orc_boss --desc="horned orc warlord wearing black armor, purple cape, holding massive battle axe" --size=128