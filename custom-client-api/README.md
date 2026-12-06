
## Custom client api

the game exposes various functions to the window which are meant to give custom clients more control over the game environment in a safe manner

all functions can be found in window.protox

```protox.chat.add(text, options?)``` shows a local message in the ingame chat, options are name, color, tag and tagColor, all optional. Returns true if the message was shown or false if it was invalid, rate limited, or there’s no chat yet.

```protox.chat.clear()``` removes all chat messages added through the API.

```protox.menu.showJoinButton()``` shows the hidden JOIN button in the main menu next to the region selector, used to join game links from the clipboard.

