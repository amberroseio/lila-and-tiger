# Lila & Tiger

A 3D Christmas Eve adventure in Lantern Hollow, a fictional neighborhood in Shrewsbury, England. Play as Lila with her kitten Tiger beside her. Visit Mango, Lilly, and Scrappy, Tiger’s siblings, inside their cottages. Chase a mouse along the paths in Snowdrop’s Garden, pick up the missing ornaments, and shoo the mice from the yard. The village map marks Home, where Marley is hosting Christmas supper, as well as the garden and optional tasks. Every cottage has a furnished upstairs, a resident, and a plant Tiger can knock over. After a spill, Lila has ten seconds to tidy up before a neighbor chases the cats out. Nearby task items get a gold highlight. The Christmas journal lists eight optional village errands and tells you where to deliver the things you find. Standing still builds Tiger’s mischief. Walking and grooming calm him, while a mess or five minutes of active play costs a heart. With low hearts, he gets into trouble sooner. At zero, he hides in a nearby snowbank. Look for Tiger’s small pawprints at each fork, choose the right direction, then tap Dig 24 times, using the pace and progress display. At Frozen Lake, steady Tiger when he skids after a snowball. Dog and mouse chases have dedicated courses. Lila runs forward automatically while you time jumps and turns. When Marley calls, get both cats home and keep Tiger away from the Christmas cheese.

[Play on GitHub Pages](https://amberroseio.github.io/lila-and-tiger/)

- **Walk** with W, A, S, D. Hold Shift to run.
- **Look** by moving the mouse, dragging the scene, or pressing Left and Right. The game holds the mouse from the start so you can look all the way round; press Esc to release it and click the scene to hold it again. While it is held, a click does what the on-screen button offers.
- **Climb** by pressing Space at a wall, a tree, a lamp post or a snowman. W and S go up and down, A and D sideways; Space again scrambles, S with Space springs off, and E lets go. At the edge of a roof E climbs down.
- **Leap** when you are high up and a mark shows on a chimney, a treetop or a snowbank: Space takes you there. Strings of lights are paths between roofs and trees. Tiger comes along.
- **Find the 18 lost stars** on roofs, chimneys, treetops, a lamp post and the strings of lights. Each one goes back on the village tree, and the map shows those still missing.
- **Interact** with E or tap the on-screen action. Get close to Tiger to nudge him away from trouble.
- **See a cat up close** by tapping Lila or Tiger. Press F or select **Cat faces** to see both.
- **During a chase**, press Left or Right when a turn comes up and Space to jump. On touchscreens, swipe or tap the arrow and Jump buttons. The chase menu lets you exit or skip.
- **Open the map or journal** with M or J.
- **On touchscreens**, use the left thumbstick to move, drag the scene to look around, and hold Run to sprint. Tap Jump or press Space on a keyboard to hop onto sofas and tables.

Task progress saves to the browser. Use Controls to restart Christmas Eve.

Run locally with `python3 -m http.server 8000 --bind 127.0.0.1` and open [localhost:8000](http://127.0.0.1:8000). The game requires WebGL 2. The Three.js engine is bundled under its MIT license in `vendor`.

**In a VR headset** (made for Meta Quest, also for one on a computer) open the game in its browser, start it and choose **Play in VR**. One stands behind Lila. The left stick walks where you look and the right stick turns; A jumps, climbs and leaps, B or the trigger acts, X grooms Tiger, a grip runs and Y opens the menu. It needs the controllers.

The game can go on the home screen of a phone or tablet (Add to Home Screen or Install in the browser menu) and then opens without the browser around it. `manifest.webmanifest` describes it; the icons in `icons/` are cut from `christmas.jpg`. It still needs a connection to load.

## The pictures

There are no shadow maps and no lights to work out while you play. A set of Node scripts in `art/` models the cats, cottages, trees and snow, works out the evening sun, the lamps and the soft shade once, and writes the result to `assets/`. The game then only draws it, which is what keeps it smooth on a tablet without WebGPU. Every model has lighter copies, made as the game loads; `detail.js` picks one by its size on the screen.

Needles, leaves and grass (`foliage.js`) grow near the camera and thin out with distance. `detail.js` holds one range for all these distances: the game shortens it by itself on a device that cannot keep up, and lengthens it again when it can. One wind (`wind.js`) moves them all, along with loose leaves, drifting snow and chimney smoke; it stops when the system asks for reduced motion. Footprints (`imprints.js`) are normal and depth maps that light the snow again, so they read as dents.

Every surface is physically based. `matter-kinds.js` lists fifteen materials with their roughness, metal and sheen, `art/matter.mjs` draws the relief, tone and roughness of each, and `matter.js` lets the sun, the sky or the room fall on them. A model carries the material of every corner, chosen by the name of its part. On a tablet this reaches only the things nearby.

On a device with the power for it, `post.js` finishes each frame: smooth edges, glow around lamps, rays of the low sun, soft shade in corners and balanced colours. `mirror.js` draws the village once more for the ice. Lit windows show a room behind the glass.

Every costly effect has a switch in `effects.js`, and the game works the switches by itself. When frames take too long it turns off one effect after the other, then shortens the distances, then lowers the resolution. When there is time to spare it brings them back, and does not try again what made it slow. A new costly effect needs a place in that list, and must cost nothing while its `value` is 0.

`headset.js` is the game in VR. Only the player's head and right stick turn the view: the game must never do it, or people get sick. Bends in a chase are steps with a short blink, and quick movement narrows the view. A headset does not show the page, so its texts and menus are read from there and drawn on boards; a new menu made of headings, paragraphs, lists and buttons works by itself. The switches in `effects.js` get other limits there, because a headset has less time for a frame.

What stays in place has its shadow in `assets/snow.jpg`. Place new things in `yard.js`, so that the game and `art/ground.mjs` both know them. What moves or comes and goes throws its shadow through `shadows.js`. `spray.js` holds the snow that flies when a cat runs through a mound.

`climb.js` holds everything one can climb. As the game loads it reads from the models how high every roof, chimney and woodpile is, so a cat stands on what one sees, also after a model changes. A new thing to stand on needs an `addTop`, and a new tree or post an `addRound`, both in `learnToClimb` in `world.js`. The strings of lights and the places of the stars are lists in `climb.js`.

The scripts need Node 22 or later and nothing else. Run the ones whose models you changed:

```sh
node art/cottages.mjs               # houses and rooms
node art/nature.mjs                 # trees, hills and small plants
node art/things.mjs                 # lamps, Marley, the snowman and other objects
node art/creatures.mjs lila tiger   # name the animals to build; all share the moves in gaits.mjs
node art/matter.mjs                 # relief and roughness of all materials
node art/sky.mjs
node art/ground.mjs                 # the snow and its shadows; after houses, trees and things
```

`art/faces.png` holds the cats' face pictures that the models wear. `art/vendor` holds a modeling library under the MIT license; see `art/vendor/LICENSE-MIT`.
