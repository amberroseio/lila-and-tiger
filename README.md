# Lila & Tiger

A 3D Christmas Eve adventure in Lantern Hollow, a fictional neighborhood in Shrewsbury, England. Play as Lila with her kitten Tiger beside her. Visit Mango, Lilly, and Scrappy, Tiger’s siblings, inside their cottages. Chase a mouse along the paths in Snowdrop’s Garden, pick up the missing ornaments, and shoo the mice from the yard. The village map marks Home, where Marley is hosting Christmas supper, as well as the garden and optional tasks. Every cottage has a furnished upstairs, a resident, and a plant Tiger can knock over. After a spill, Lila has ten seconds to tidy up before a neighbor chases the cats out. Nearby task items get a gold highlight. The Christmas journal lists eight optional village errands and tells you where to deliver the things you find. Standing still builds Tiger’s mischief. Walking and grooming calm him, while a mess or five minutes of active play costs a heart. With low hearts, he gets into trouble sooner. At zero, he hides in a nearby snowbank. Look for Tiger’s small pawprints at each fork, choose the right direction, then tap Dig 24 times, using the pace and progress display. At Frozen Lake, steady Tiger when he skids after a snowball. Dog and mouse chases have dedicated courses. Lila runs forward automatically while you time jumps and turns. When Marley calls, get both cats home and keep Tiger away from the Christmas cheese.

[Play on GitHub Pages](https://amberroseio.github.io/lila-and-tiger/)

- **Walk** with W, A, S, D. Hold Shift to run.
- **Look** by dragging the scene or pressing Left and Right. On a desktop, click the scene for mouse-look and press Esc to release it.
- **Interact** with E or tap the on-screen action. Get close to Tiger to nudge him away from trouble.
- **See a cat up close** by tapping Lila or Tiger. Press F or select **Cat faces** to see both.
- **During a chase**, press Left or Right when a turn comes up and Space to jump. On touchscreens, swipe or tap the arrow and Jump buttons. The chase menu lets you exit or skip.
- **Open the map or journal** with M or J.
- **On touchscreens**, use the left thumbstick to move, drag the scene to look around, and hold Run to sprint. Tap Jump or press Space on a keyboard to hop onto sofas and tables.

Task progress saves to the browser. Use Controls to restart Christmas Eve.

Run locally with `python3 -m http.server 8000 --bind 127.0.0.1` and open [localhost:8000](http://127.0.0.1:8000). The game requires WebGL 2. The Three.js engine is bundled under its MIT license in `vendor`.

## The pictures

There are no shadow maps and no lights to work out while you play. A set of Node scripts in `art/` models the cats, cottages, trees and snow, works out the evening sun, the lamps and the soft shade once, and writes the result to `assets/`. The game then only draws it, which is what keeps it smooth on a tablet without WebGPU. Tablets also get lighter copies of far things, made as the game loads.

The scripts need Node 22 or later and nothing else. Run the ones whose models you changed:

```sh
node art/ground.mjs                 # the snow, paths and ice
node art/cottages.mjs               # houses and rooms
node art/nature.mjs                 # trees, hills and small plants
node art/things.mjs                 # lamps, Marley, the snowman and other objects
node art/creatures.mjs lila tiger   # name the animals to build; all share the moves in gaits.mjs
node art/sky.mjs
```

`art/faces.png` holds the cats' face pictures that the models wear. `art/vendor` holds a modeling library under the MIT license; see `art/vendor/LICENSE-MIT`.
