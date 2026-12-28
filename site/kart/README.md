# Spux Kart

![Six robots in team colours at the start line of a pixel race track](assets/poster.png)

A small racing game for the browser. Six Zumo robots race three laps on a track from [TuxKart](https://tuxkart.sourceforge.net), the open source classic by Steve and Oliver Baker. Made by [Spark](https://github.com/spark-hpi), the maker club that lets robots like these compete at its Maker Night.

## Play

```sh
python3 tools/serve.py
```

Then open http://localhost:4800. There is nothing to build and nothing to install. The browser needs WebGL 2.

| | Keyboard | Phone |
|---|---|---|
| Drive | arrow keys or WASD | drives by itself, steer by tilting or with your thumb |
| Drift, let go for a boost | Space | Drift |
| Use item | E | Item |
| Pause, restart, sound | P, R, M | Pause |

Tilting only works over https or on localhost, and an iPhone asks for permission first.

## In a page

```html
<link rel="stylesheet" href="/kart/window.css">
<div class="kart" data-src="/kart/">
 <div class="bar"><span>Spux Kart</span><button type="button" class="size">Full screen</button></div>
 <div class="view"><img src="/kart/assets/poster.png" alt=""><button type="button" class="play"><span>Play</span></button></div>
</div>
<script src="/kart/window.js"></script>
```

Until somebody presses play, only the small picture is loaded.

## How it works

- `race.js` holds the rules, without picture or sound, so it also runs in Node. Many numbers come straight from TuxKart.
- `track.js` turns TuxKart's track into a mesh of road and hills.
- `draw.js` lets the graphics chip draw about 300 rows of pixels, which the browser enlarges in whole steps.
- `tilt.js` steers by the direction of gravity, `sound.js` makes every sound and the music.
- `main.js` puts it together. `window.js` and `window.css` are the window on a page.

`tools/drive.py` plays a lap by itself in Chromium or WebKit and checks speed and console.

## Licence

The code is a derivative work of TuxKart 0.4.0 and is under the [GPL, version 2](LICENSE). What was taken and what was changed is listed in [CREDITS.md](CREDITS.md). The pictures of the Zumos and the Spark logo belong to Spark and are not covered by the GPL.
