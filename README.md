# Snowball Showdown

A 2–6 player turn-based snowball fight PWA (3D, 3rd-person view).

## Put it online (GitHub Pages)
Repo: `nevartu10-dotcom/snowball-war`. Turn on Settings → Pages → Deploy from branch → `main` / root,
then open `https://nevartu10-dotcom.github.io/snowball-war/` on your phone.

## How to play
- Type your name and tap **Create new game**, then tap **Invite via WhatsApp**.
- Come back to the game after sharing so your friends can connect.
- The host chooses the number of players (2–6). Everyone picks a shirt colour.
  The game starts automatically when that many players have joined.
- On your turn, drag **down** to pull the slingshot back (more = stronger) and **sideways** to aim
  (pull left → throw right, like a real slingshot). Release to throw. Watch the wind!
- 15 seconds per turn. 3 hits and you're out. The last player standing wins.
- Tap 💬 during the battle to send a quick message or type your own. It shows in the chat feed
  and as a speech bubble above your character for everyone.

## Testing on one computer
Open `.../index.html?local=1` in one tab and create a game. Open the invite link
(it contains `&local=1`) in more tabs of the same browser. This mode does not use the internet connection between players.

## Tech
- Three.js (3D) and PeerJS (WebRTC phone-to-phone) are loaded from cdn.jsdelivr.net.
- The host's phone acts as the referee; the others connect directly to it.
- No own server needed. PeerJS's free public server is used only to find the host.
