# Song history and favorites

The first version of the "Your songs" screen. The game in `../tunnel-game/` has its own, newer copy.

- `js/library.js` and `library.css` drop into the game folder. The comment at the top of library.js describes the calls.
- Everything is stored in the player's browser only: localStorage `tunnel.library` (list, favorites, best stars per level) and IndexedDB `tunnel-songs` (copies of the player's own files, keyed by file name and size).
- `test/library.test.mjs` drives the game in Chrome. It expects the game in `./game`, a 24-second `./short.mp3`, and a fake second player in the songEnded call.
