# Where Spux Kart comes from

Spux Kart is a derivative work of **TuxKart 0.4.0** by Steve Baker and Oliver Baker, released under the
GNU General Public License. The game code in this folder is therefore under the GPL as well (version 2, see `LICENSE`).
The JavaScript served to the browser is the source, nothing is compiled or minified.

- Original: https://tuxkart.sourceforge.net, files from Debian's unchanged upstream archive
  http://archive.debian.org/debian/pool/main/t/tuxkart/tuxkart_0.4.0.orig.tar.gz (20 March 2004)
  SHA-256 `2d9048435ac558debf92d430efa55ccf15c68e1253c97648babe67437ff82c12`
- The original files used here are kept unchanged in `tuxkart-0.4.0/`.

## Taken from TuxKart
- the track "Tux Tollway": driveline, heights of the road, zippers and the places of the herring (`track-data.js`, written by `tools/track.py` and `tools/heights.py`)
- the rules and numbers of driving, laps, zippers, item pick-up, homing shots and the waiting and catching up of rivals (`race.js`)

## Changed (December 2026)
- rewritten from C++ and OpenGL to JavaScript; the land around the road is new and drawn as a pixel picture (`draw.js`)
- 1.4 times faster, drifting with a boost, softer crashes, walls along the road, six Zumos
- herring became Sparks, batteries and screws; two herring where the grid stands are left out
- no picture, sound, music or character from TuxKart is used

## Not from TuxKart
- Zumo pictures `assets/zumo.png`, `zumo.js`: Spark, drawn by its own sprite renderer from the Pololu Zumo 2040. Data, not part of the GPL code.
- Spark logo `assets/spark_filled.svg`: Spark
- Sound and music (`sound.js`): written for this game
- Font Google Sans Flex: SIL Open Font License, `assets/OFL_GoogleSansFlex.txt`
