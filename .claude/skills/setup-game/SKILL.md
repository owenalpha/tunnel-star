---
name: setup-game
description: Install, start and configure the Tunnel Star dance game on this computer (Windows or Mac), including camera, TV, own songs, easier moves and fixing problems. Use when someone wants to set up, play or configure the game, or it does not work.
---

# Set up Tunnel Star

Tunnel Star is a dance game played in front of the computer's camera. It runs in the browser on this computer, with no internet, account or installation.

The person is probably a friend or family member with no technical background. Do the steps yourself, use plain words, give one instruction at a time, and never ask them to type commands. Ask only what you cannot find out. Change nothing on the computer outside this folder without asking first.

Follow part 1 the first time. For a request such as "put it on the TV", go straight to that part.

## 1. Install and start

1. **Find the game folder.** It holds `play-windows.bat`, `play-mac.command` and `tunnel-game/`. This skill is in its `.claude/skills/` folder.
2. **Check that it is complete.** `tunnel-game/index.html` and `tunnel-game/vendor/pose_landmarker_lite.task` (about 5.8 MB) must exist. If not, the ZIP was not fully unpacked: on Windows, right-click it and choose Extract All.
3. **Check for Chrome or Edge.** Windows always has Edge. On a Mac, look for `/Applications/Google Chrome.app`. If it is missing, suggest installing Chrome from google.com/chrome; the game has not been tested in Safari.
4. **Start it in its own window**, so it keeps running after this conversation:
   - Windows, PowerShell: `Start-Process .\play-windows.bat`
   - Windows, Git Bash: `cmd //c start "" play-windows.bat`
   - Mac: `chmod +x play-mac.command; xattr -d com.apple.quarantine play-mac.command 2>/dev/null; open play-mac.command`
   - Linux: `sh play-linux.sh`, in the background
5. **Check it.** http://localhost:4747/ must answer with a page titled "Tunnel Star". The launcher also opens it in the browser.
6. **Tell them how to start it next time:** double-click `play-windows` or `play-mac`, keep the small window open while playing, close it afterwards. Offer a desktop shortcut.

## 2. First game

Guide them through this, one step at a time:

1. Put the computer about waist to chest high, with the camera facing the play area. Clear the floor, with room to step to both sides and to jump.
2. Press "Test my camera" and choose "Allow". Step back until the whole body shows, feet included. The figure should copy them.
3. Press "Move guide" to see the moves, or pick the song "Practice: it waits for you".
4. Choose a song and level 1, then "Play with camera". The game asks for a few claps to match its timing.

"Watch demo" shows a game without a camera.

## 3. Configure

Everything here is on the game's start page. The game remembers the choices in that browser.

- **TV:** connect with HDMI. Windows: press Windows+P and choose Duplicate. Mac: Control Center, Screen Mirroring, or System Settings, Displays. Send the sound to the TV too. Keep the camera by the TV, facing the players. Then press "Full screen". Wireless casting adds delay; HDMI is better.
- **Moves that feel early or late:** "Keys and timing", then "Redo the clap test". If the TV picture lags behind its sound, move "Draw the picture earlier".
- **More than one camera:** Chrome: `chrome://settings/content/camera`. Edge: `edge://settings/content/camera`. Pick the camera there and reload the game.
- **Own songs:** "Use my own song" opens a music file from the computer (MP3, M4A or WAV without copy protection). The game makes the moves. Songs from streaming apps do not work.
- **Songs from their own Plex server (optional):** "Your songs", then the "Plex" tab, then "Sign in to Plex". Plex's own page opens for the sign-in; never ask for the password or a token. This is the only part that uses the internet. The server must be on, and on the same home network works best. Apple Lossless and WMA files cannot be added, and neither can songs over 30 minutes.
- **Two players:** under Players, "Team up" or "Face off". Stand side by side with both whole bodies in view.
- **Small children, sore knees, playing seated:** choose "Feet only" or "Arms only" for each player. "Arms only" works sitting down. Jumps, ducks, twists, holds, leg lifts, combos and turning around can each be switched off.
- **Slower:** tick "Practice". The tunnel waits until each move is done.
- **Points and favorites from another computer or the web version:** "Move progress" on the start page. Copy the code from the old copy and paste it in the new one. Music files do not travel.
- **Menus without the mouse:** "Use my hand", then raise a hand and hold it on a button.

## 4. When something is wrong

- **Page does not open:** the small game window was probably closed. Start it again.
- **Camera blocked:** click the camera icon in the address bar, choose Allow, and reload. Then check the computer's own setting. Windows: Settings, Privacy & security, Camera, turn on "Camera access" and "Let desktop apps access your camera". Mac: System Settings, Privacy & Security, Camera, turn on the browser, then restart the browser.
- **"Another app is using the camera":** close Zoom, Teams, FaceTime or similar.
- **"The game could not start on port 4747":** find which program uses the port, and ask before closing it. Do not switch ports: the browser keeps points and favorites per address, so they would seem lost.
- **Windows shows a blue warning:** "More info", then "Run anyway". It appears because the file came from the internet.
- **Mac says the file cannot be opened:** run the Mac commands from part 1.
- **Windows does not allow the script (work or school computer):** if Python is there, use `python -m http.server 4747 --bind 127.0.0.1 --directory tunnel-game`, and open http://localhost:4747. The same works with `python3` on a Mac.
- **Figure is jumpy or slow:** add light, avoid a bright window behind the player, plug in the computer, close other tabs, and turn on hardware or graphics acceleration in the browser's System settings.
- **Playing from a phone or another computer by address:** not possible. Browsers allow the camera only on this computer's `localhost`.

## 5. Finish

Say in two or three sentences that it works, how to start it next time, and one thing to try. If something still fails, say what, and what you tried.
