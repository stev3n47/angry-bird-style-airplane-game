# Slingwing

Fling a furious little plane as far and as high as it will go. Pick your crash landings, fire your rockets, spend the coins on a better plane and fly it round the world. It runs in the browser, on a computer or a phone.

![Flying over Kansas, with the strip at the bottom showing what is underneath](docs/fly.png)

| Six countries | Up to the edge of space |
| --- | --- |
| ![Kyoto](docs/kyoto.png) | ![The black sky above Cairo](docs/space.png) |

## How to play

Drag the plane back and let go. Distance and height both pay.

| | Computer | Phone |
| --- | --- | --- |
| Climb | Hold the mouse or Space | Hold the right side |
| Dive | Hold right-click or Down | Hold the left side |
| Rocket | X, Shift or Right | Rocket button |
| Drop a bag | B | Bag button |

The strip at the bottom shows what is coming up, and the arrow shows where you will hit.

- **Bouncy castles, haystacks, belts and fireworks sheds** throw you back into the air.
- **Runways** refuel you. Hold to take off again, or stop there for double coins.
- **Lakes** skip you like a stone if you come in flat.
- **Glue** ends the flight.

Drop a bag just above the ground and the blast throws you back up. Every country also has four gremlin forts to knock down, on the map.

## Run it

There is nothing to build or install.

```sh
node tools/serve.mjs   # then open http://localhost:4173
```

Any other static file server works too.

## Put it online for free

In this repository on GitHub, open **Settings, Pages**, set the source to **Deploy from a branch**, choose `main` and `/ (root)`, and save. GitHub shows the address there after about a minute.

## Find your way around

| Folder | What is in it |
| --- | --- |
| `src/sim` | The rules and physics, with no drawing. `run.js` is the long haul, `stats.js` the upgrades and prices |
| `src/gfx` | Everything painted on the canvas |
| `src/ui`, `css` | Menus and buttons |
| `src/audio` | Music and sound effects |
| `tools` | The local server, and bots that play the game to check the balance: `npm run check:haul` and `npm run check:forts` |

## Licence

MIT. See [CREDITS.md](CREDITS.md) for the libraries and fonts it uses.
