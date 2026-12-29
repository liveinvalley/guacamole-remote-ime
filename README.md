# guacamole-remote-ime

An extension for [Apache Guacamole](https://guacamole.apache.org/) for typing Japanese with the IME of the **remote** computer.

Without it, the browser gives keys such as Hankaku/Zenkaku to the IME of your own computer, so the IME of the remote computer cannot be turned on and off with them. With it:

- The local IME stays off while a connection has the focus.
- Hankaku/Zenkaku is sent once for each press, as the X11 keysym `Zenkaku_Hankaku` (0xFF2A), whatever name the browser gives the key.
- The other Japanese keys (Henkan, Muhenkan, Katakana/Hiragana) are sent by Guacamole itself.

A switch in the Guacamole menu (Ctrl+Alt+Shift), **Use the IME of the remote computer**, turns this off for those who type with their local IME. It is on by default, works at once, and is kept in the browser.

## Status

Early. The automated tests use Guacamole's keyboard code in a simulated page, without an IME. A trial version of the same approach worked in a real browser; this version has not been tried in a real Guacamole yet.

## Requirements

- Guacamole's web application. The tests use the keyboard code of 1.6.0. The manifest does not name a version, so Guacamole does not check it: try the extension again after an update.
- A remote desktop server that knows the keysym `Zenkaku_Hankaku` and turns it into the key of the IME. Not every VNC server does.

## Install

1. Build the extension (below), or take the `.jar` from the artifacts of a CI run.
2. Copy `guacamole-remote-ime-<version>.jar` into `GUACAMOLE_HOME/extensions`, usually `/etc/guacamole/extensions`.
3. Restart the servlet container, for example Tomcat, and reload the page in the browser.

## Limits

- Holding Hankaku/Zenkaku for longer than the repeat delay of your keyboard (about half a second) toggles the IME twice: the browser reports the first repeat like a new press.
- The menu text is in English only.

## Development

Open the folder in its dev container (VS Code: **Reopen in Container**). It has Node.js, `zip` and the GitHub CLI `gh`; run `gh auth login` once to use `gh`.

```sh
npm test        # run the tests
npm run build   # write dist/guacamole-remote-ime-<version>.jar
```

| Path | Content |
|---|---|
| `src/remote-ime.js` | The extension |
| `src/menu.html` | The switch in Guacamole's menu |
| `src/guac-manifest.json` | The manifest that Guacamole reads |
| `test/` | Tests |

## License

[Apache License 2.0](LICENSE). Apache Guacamole is a trademark of the Apache Software Foundation; this project is not affiliated with it.
