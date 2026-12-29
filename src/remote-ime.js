// SPDX-License-Identifier: Apache-2.0

/*
 * Browsers hand keys to the local IME only while a text field has the focus.
 * Guacamole keeps a hidden text field focused, so the local IME takes
 * Hankaku/Zenkaku and the like before Guacamole sees them. This extension puts
 * a second hidden element, which is not a text field, beside that field and
 * focuses it instead while the remote IME is in use.
 */
(function remoteIme() {
    'use strict';

    const STORAGE_KEY = 'guacamole-remote-ime.enabled';
    const CHECKBOX_ID = 'remote-ime-enabled';

    /** The X11 keysym Zenkaku_Hankaku. */
    const ZENKAKU_HANKAKU = 0xFF2A;

    /**
     * A keydown this many milliseconds or less after the one before is a
     * repeat. A held key gives one about every 31 ms (74 ms at most), with
     * "repeat" false; a fast double press by hand takes over 100 ms.
     */
    const REPEAT_MS = 80;

    /**
     * Guacamole focuses a hidden text field of this class to use the clipboard,
     * then gives the focus back. Two uses that overlap leave the focus there.
     */
    const CLIPBOARD_CLASS = 'clipboard-service-target';

    /** Longer than any use of the clipboard field needs, in milliseconds. */
    const CLIPBOARD_MS = 400;

    let enabled = load();
    let sink = null;
    let keyboard = null;
    let lastKeydown = -Infinity;

    /** On, unless this browser has stored that it is off. */
    function load() {
        try {
            return window.localStorage.getItem(STORAGE_KEY) !== 'false';
        } catch {
            return true; // Storage can be blocked.
        }
    }

    function setEnabled(value) {
        enabled = value;
        try {
            window.localStorage.setItem(STORAGE_KEY, String(value));
        } catch {
            // The choice then lasts until the page is closed.
        }
        if (sink && sink.hasFocus())
            sink.focus();
    }

    /** Wraps a Guacamole.InputSink, which is left as it is. */
    function wrapSink(original) {
        const field = original.getElement();

        const keys = document.createElement('div');
        keys.tabIndex = -1;
        keys.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:0;outline:none';

        // Guacamole adds this to the page and listens to it; events of both
        // elements reach it.
        const container = document.createElement('div');
        container.append(field, keys);

        original.getElement = () => container;
        original.focus = () => {
            window.setTimeout(() => (enabled ? keys : field).focus(), 0);
        };
        // Something else may give the focus back to the text field.
        field.addEventListener('focus', () => {
            if (enabled)
                original.focus();
        });

        sink = {
            focus: original.focus,
            hasFocus: () => container.contains(document.activeElement)
        };
        return original;
    }

    function wrapConstructor(name, wrap) {
        Guacamole[name] = new Proxy(Guacamole[name], {
            construct: (target, args) => wrap(new target(...args))
        });
    }

    wrapConstructor('InputSink', wrapSink);
    wrapConstructor('Keyboard', created => (keyboard = created));

    function clipboardHasFocus() {
        return document.activeElement?.classList.contains(CLIPBOARD_CLASS) ?? false;
    }

    document.addEventListener('focusin', () => {
        if (!clipboardHasFocus())
            return;
        window.setTimeout(() => {
            if (enabled && sink && clipboardHasFocus())
                sink.focus();
        }, CLIPBOARD_MS);
    });

    /**
     * Whether the event is Hankaku/Zenkaku meant for the remote computer. The
     * browser names the key by the state it thinks the local IME is in, and
     * its release often by the other name.
     */
    function isOurs(e) {
        return enabled && sink && keyboard
            && (e.key === 'Hankaku' || e.key === 'Zenkaku' || e.key === 'ZenkakuHankaku')
            && (sink.hasFocus() || clipboardHasFocus() || document.activeElement === document.body);
    }

    // Guacamole would take the key as held, since its release has another name,
    // and repeat it. So each keydown is sent as one press and one release.
    window.addEventListener('keydown', e => {
        if (!isOurs(e))
            return;
        e.preventDefault();
        e.stopImmediatePropagation();
        sink.focus();

        const repeated = e.repeat || e.timeStamp - lastKeydown <= REPEAT_MS;
        lastKeydown = e.timeStamp;
        if (repeated)
            return;
        keyboard.press(ZENKAKU_HANKAKU);
        keyboard.release(ZENKAKU_HANKAKU);
    }, true);

    window.addEventListener('keyup', e => {
        if (isOurs(e)) {
            e.preventDefault();
            e.stopImmediatePropagation();
        }
    }, true);

    // The switch in Guacamole's menu (menu.html), which is created anew each
    // time a connection is opened.
    document.addEventListener('change', e => {
        if (e.target.id === CHECKBOX_ID)
            setEnabled(e.target.checked);
    });
    new MutationObserver(() => {
        const checkbox = document.getElementById(CHECKBOX_ID);
        if (checkbox && checkbox.checked !== enabled)
            checkbox.checked = enabled;
    }).observe(document.documentElement, { childList: true, subtree: true });
})();
