# Snowball Showdown

A 2–6 player turn-based snowball fight PWA (3D, 3rd-person view).

## Put it online (GitHub Pages)
Repo: `nevartu10-dotcom/snowball-war`. Turn on Settings → Pages → Deploy from branch → `main` / root,
then open `https://nevartu10-dotcom.github.io/snowball-war/` on your phone.

## How to play
- Choose **English** or **Suomi** at the top of the start screen (remembered on each phone;
  Finnish phones start in Finnish). Each player sees the game in their own language.
- Type your name and tap **Create new game**, then tap **Invite via WhatsApp**.
- Come back to the game after sharing so your friends can connect.
- The host chooses the number of players (2–6).
- Invited friends open the link, tap **Join**, then write their name, pick a shirt colour and press
  **Ready – join the game!** The game starts when the lobby is full and everyone is ready.
- On your turn, drag **down** to pull the slingshot back (more = stronger) and **sideways** to aim
  (pull left → throw right, like a real slingshot). Release to throw. Watch the wind!
- 15 seconds per turn. 3 hits and you're out. The last player standing wins.
- Tap 💬 during the battle to send a quick message or type your own. It shows in the chat feed
  and as a speech bubble above your character for everyone.

- Sound effects for throws, misses, hits, knock-outs and the winner. Tap 🔊 to mute.

## Testing on one computer
Open `.../index.html?local=1` in one tab and create a game. Open the invite link
(it contains `&local=1`) in more tabs of the same browser. This mode does not use the internet connection between players.

## Tech
- Texts live in `js/i18n.js`. To add a language, copy the `en` block and translate it.
- Three.js (3D) and MQTT.js are loaded from cdn.jsdelivr.net.
- Players talk through a free public MQTT broker (EMQX, with HiveMQ and Mosquitto as fallbacks)
  over secure WebSocket, so it works on mobile data and any Wi-Fi. No own server needed.
- The host's phone acts as the referee. Anyone who knows a game code could in theory
  listen in, so don't put private information in the chat.
