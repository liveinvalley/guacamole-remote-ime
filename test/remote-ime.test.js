// SPDX-License-Identifier: Apache-2.0
'use strict';

// Runs the extension with Guacamole's own keyboard code in a simulated page.
// jsdom has no IME: that the local IME stays off needs a real browser.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');

const GUACAMOLE = fs.readFileSync(
    path.join(__dirname, '../node_modules/guacamole-common-js/dist/cjs/guacamole-common.js'), 'utf8');
const EXTENSION = fs.readFileSync(path.join(__dirname, '../src/remote-ime.js'), 'utf8');
const MENU = fs.readFileSync(path.join(__dirname, '../src/menu.html'), 'utf8');

const TOGGLE = ['down ff2a', 'up ff2a'];

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/** A page set up as Guacamole's indexController does it. */
async function openPage(t, stored) {
    const { window } = new JSDOM('<!DOCTYPE html><body></body>',
        { url: 'https://guacamole.test/', runScripts: 'outside-only' });
    t.after(() => window.close());
    if (stored !== undefined)
        window.localStorage.setItem('guacamole-remote-ime.enabled', stored);

    window.eval(`var module = {}; ${GUACAMOLE}; window.Guacamole = Guacamole;`);
    window.eval(EXTENSION);
    const { document, Guacamole } = window;

    const sink = new Guacamole.InputSink();
    document.body.appendChild(sink.getElement());
    const keyboard = new Guacamole.Keyboard(document);
    keyboard.listenTo(sink.getElement());

    const sent = [];
    keyboard.onkeydown = keysym => { sent.push(`down ${keysym.toString(16)}`); return false; };
    keyboard.onkeyup = keysym => { sent.push(`up ${keysym.toString(16)}`); };

    sink.focus();
    await wait(10);

    function key(type, name, keyCode, timeStamp) {
        const event = new window.KeyboardEvent(type,
            { key: name, keyCode, bubbles: true, cancelable: true });
        if (timeStamp !== undefined)
            Object.defineProperty(event, 'timeStamp', { value: timeStamp });
        document.activeElement.dispatchEvent(event);
        return event;
    }
    return { window, document, sent, key };
}

async function openMenu(document) {
    const menu = document.createElement('div');
    menu.innerHTML = MENU;
    document.body.appendChild(menu);
    await wait(0);
    return document.getElementById('remote-ime-enabled');
}

for (const name of ['Hankaku', 'Zenkaku', 'ZenkakuHankaku']) {
    test(`${name} is sent as one press and release of Zenkaku_Hankaku`, async t => {
        const { key, sent } = await openPage(t);
        const down = key('keydown', name, 243, 1000);
        key('keyup', name === 'Hankaku' ? 'Zenkaku' : 'Hankaku', 244, 1050);
        assert.deepEqual(sent, TOGGLE);
        assert.ok(down.defaultPrevented);
    });
}

test('repeats of a held key are dropped', async t => {
    const { key, sent } = await openPage(t);
    key('keydown', 'Hankaku', 243, 1000);
    // The first repeat comes after the keyboard's delay and counts as a press.
    for (let time = 1500; time < 3000; time += 74)
        key('keydown', 'Hankaku', 243, time);
    assert.deepEqual(sent, [...TOGGLE, ...TOGGLE]);
});

test('a fast double press toggles twice', async t => {
    const { key, sent } = await openPage(t);
    key('keydown', 'Hankaku', 243, 1000);
    key('keydown', 'Zenkaku', 244, 1100);
    assert.deepEqual(sent, [...TOGGLE, ...TOGGLE]);
});

test('other keys go through Guacamole', async t => {
    const { key, sent } = await openPage(t);
    key('keydown', 'NonConvert', 29);
    key('keyup', 'NonConvert', 29);
    assert.deepEqual(sent, ['down ff22', 'up ff22']);
});

test('the focus is on an element that is not a text field', async t => {
    const { document } = await openPage(t);
    assert.equal(document.activeElement.tagName, 'DIV');
    document.querySelector('textarea').focus();
    await wait(10);
    assert.equal(document.activeElement.tagName, 'DIV');
});

test('a clipboard field that keeps the focus loses it', async t => {
    const { document } = await openPage(t);
    const field = document.createElement('textarea');
    field.className = 'clipboard-service-target';
    document.body.appendChild(field);
    field.focus();
    await wait(100);
    assert.equal(document.activeElement, field);
    await wait(400);
    assert.equal(document.activeElement.tagName, 'DIV');
});

test('keys typed into a visible text field are left alone', async t => {
    const { document, key, sent } = await openPage(t);
    const field = document.createElement('input');
    document.body.appendChild(field);
    field.focus();
    key('keydown', 'Hankaku', 243, 1000);
    // Guacamole's own keysym for the key, not the one of the extension.
    assert.deepEqual(sent, ['down ff29']);
});

test('the switch in the menu works at once and is stored', async t => {
    const { window, document } = await openPage(t);
    const checkbox = await openMenu(document);
    assert.ok(checkbox.checked);

    checkbox.click();
    assert.equal(window.localStorage.getItem('guacamole-remote-ime.enabled'), 'false');
    document.querySelector('textarea').focus();
    await wait(10);
    assert.equal(document.activeElement.tagName, 'TEXTAREA');

    checkbox.click();
    assert.equal(window.localStorage.getItem('guacamole-remote-ime.enabled'), 'true');
    document.querySelector('textarea').focus();
    await wait(10);
    assert.equal(document.activeElement.tagName, 'DIV');
});

test('when stored as off, Guacamole works as without the extension', async t => {
    const { document, key, sent } = await openPage(t, 'false');
    assert.equal(document.activeElement.tagName, 'TEXTAREA');
    assert.ok(!(await openMenu(document)).checked);
    key('keydown', 'Hankaku', 243, 1000);
    assert.ok(!sent.includes('down ff2a'));
});
