# @mimor/game-of-life

[Conway's Game of Life](https://en.wikipedia.org/wiki/Conway%27s_Game_of_Life)
as a [swamp](https://swamp-club.com) extension. The game runs in swamp and the
app only watches it:

- The **`@mimor/game-of-life` behavior type** keeps a world as swamp data.
  `seed` writes generation 0 and every `step` reads the newest board and stores
  the one after it, so each generation is a version of `board`.
- The **`@mimor/game-of-life-tick` workflow** is the clock: one run is ninety
  generations, half a second apart. Scheduled every minute under `swamp serve`,
  it keeps a world running with nobody watching.
- The **`@mimor/game-of-life` app** draws the newest board and the live cells
  per generation. Its grant is `data:read` and nothing else: it holds no rule of
  the game and can start nothing.

Nothing in it calls an LLM or any service outside swamp.

## Installation

```sh
swamp extension pull @mimor/game-of-life
```

## Requirements

- swamp `20261219.032850.0` or newer.
- `swamp serve` for the clock and for the app's live updates. Without it a world
  still advances by hand, one `step` or one tick at a time.

## Usage

One definition is one world. Create it and start it:

```sh
swamp behavior create @mimor/game-of-life game-of-life
swamp behavior run game-of-life seed
```

Advance it by hand, one generation or one tick of ninety:

```sh
swamp behavior run game-of-life step
swamp workflow run @mimor/game-of-life-tick
```

To let it run by itself, give the workflow a schedule, enable the app and start
serve. The extension sets no schedule of its own, so nothing runs until you ask
for it:

```sh
swamp workflow trigger set @mimor/game-of-life-tick --schedule "* * * * *"
swamp app approve @mimor/game-of-life
swamp serve --dashboard
```

The app is then on the dashboard at `/apps/@mimor/game-of-life`. It shows the
world written last, whatever its definition is named.

A world under another name is advanced by passing that name to the workflow:

```sh
swamp workflow trigger set @mimor/game-of-life-tick \
  --schedule "* * * * *" --input world=my-world
```

## Global arguments

| Argument       | Default  | Meaning                                                                                                              |
| -------------- | -------- | -------------------------------------------------------------------------------------------------------------------- |
| `width`        | `64`     | Cells across, 3 to 200.                                                                                              |
| `height`       | `40`     | Cells down, 3 to 200.                                                                                                |
| `rule`         | `B3/S23` | The rule in B/S notation: the neighbour counts at which a cell is born, and those at which it survives.              |
| `wrap`         | `true`   | Whether the edges meet. Without it everything beyond the edge is dead.                                               |
| `restartAfter` | `20`     | How many generations a world that has come to rest is left to be seen before a new one starts. `0` never starts one. |

Set them when creating the definition, or edit its file under `models/`:

```sh
swamp behavior create @mimor/game-of-life highlife \
  --global-arg width=100 --global-arg height=60 --global-arg rule=B36/S23
```

- A changed `rule` or `wrap` holds from the next `step` on, in the running
  world. Some rules to try: `B36/S23` (HighLife), `B3678/S34678` (Day & Night),
  `B2/S` (Seeds), `B3/S12345` (Maze).
- A changed size needs a new world: `step` refuses a stored board of another
  size and asks for a `seed`.

## Methods

| Method | Does                                                                                                                              |
| ------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `seed` | Starts the world over at generation 0.                                                                                            |
| `step` | Stores the generation after the newest one. For a world that has rested for `restartAfter` generations, starts a new one instead. |

`seed` takes:

| Argument  | Default | Meaning                                                                                                |
| --------- | ------- | ------------------------------------------------------------------------------------------------------ |
| `pattern` | `soup`  | `soup` for a random board, or `blinker`, `glider`, `r-pentomino`, `acorn`, `glider-gun` in the middle. |
| `density` | `0.3`   | For a soup, the chance that a cell starts alive.                                                       |
| `seed`    | none    | For a soup, the number it is drawn from. The same number gives the same soup.                          |

`step` takes `pause`, the seconds to hold before advancing. Workflows have no
delay step, so this is how the tick workflow keeps its beat.

A pattern has to fit the board; the glider gun needs 36 by 9.

## The board

Every `seed` and `step` stores one record, `board`:

| Field        | Holds                                                                         |
| ------------ | ----------------------------------------------------------------------------- |
| `generation` | Counted from the seed.                                                        |
| `rows`       | One text per row, `#` for a live cell and `.` for a dead one.                 |
| `population` | The number of live cells.                                                     |
| `start`      | What generation 0 was: a pattern name, or the soup with its density and seed. |
| `settled`    | Whether this board is one of the sixteen before it.                           |
| `resting`    | For how many generations in a row the world has been settled.                 |

```sh
swamp data query 'modelType == "@mimor/game-of-life" && specName == "board"' \
  --select '{"generation": attributes.generation, "population": attributes.population}' --json
```

A world counts as settled when it has died out, stands still, or goes round with
a period of sixteen or less. A lone glider crossing a wrapped board for ever is
not caught, and such a world never starts over by itself.

## Keep the history bounded

A running world writes ninety boards and one workflow run a minute, and swamp
keeps all of it until it is told otherwise. Measured on a 64 by 40 board, a
repository grew by some 20 MB a minute. `board` asks to keep its newest 120
versions, but that only happens when garbage collection runs. Turn it on in
`.swamp.yaml`, where serve applies it hourly:

```yaml
garbageCollection:
  automatic: true
  retention: 1d
```

Or collect by hand:

```sh
swamp data gc --force
swamp run gc --older-than 1h --force
```

## Limits

- A tick that is still running when the next one is due makes that one skip.
  Ninety generations half a second apart take some fifty seconds on a 64 by 40
  board; a much larger board, or a repository with a long uncollected history,
  takes longer.
- The app shows one world: the one written last.
- Tested with swamp `20261219.032850.0` on Linux.

## Development

```sh
deno task fmt:check && deno task lint && deno task check && deno task test
cd extensions/apps/game-of-life
mise install && mise exec -- bun install
swamp app build                      # also writes the types the checks below need
mise exec -- bunx tsc --noEmit && mise exec -- bun test
```

The built app is not in the repository; `swamp app build` has to run before
`swamp extension push`.

## License

[MIT](LICENSE)
