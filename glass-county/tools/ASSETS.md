# Asset sources (all CC0, by Quaternius)

Fetched with `tools/itch_fetch.py <itch page> <outdir>` (the free "just take me to the downloads" flow), unzipped into `assets/raw/` (git-ignored), then packed:

    python3 -I tools/pack.py assets/raw assets/packed <files...>

- Universal Animation Library 1 + 2 (UAL1_Standard.glb, UAL2_Standard.glb): 86 clips, shared 65-bone rig
- Universal Base Characters: Superhero_Male/Female_FullBody, hairstyles rigged to the head bone
- Modular Character Outfits - Fantasy: Male/Female Peasant and Ranger outfits (same rig)
- Ultimate Gun Pack

Characters are assembled at runtime: bare body masked to head and neck, outfit and hair rebound to the body's skeleton.
