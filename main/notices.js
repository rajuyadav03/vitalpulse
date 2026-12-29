/**
 * notices.js — Shows corner cards one after another, so no reminder is lost.
 * Cards wait while you are away or paused, and are dropped when they are too old.
 */

const TOO_OLD = 30 * 60000; // a card can ask to be kept longer with `keepFor`

class Notices {
    /** @param {{ show: Function, hide: Function }} view */
    constructor(view) {
        this.view = view;
        this.queue = [];
        this.current = null;
        this.held = false;
        this.nextId = 1;
    }

    /**
     * @param {Object} card - { type, title, body, seconds, height, keepFor, onAction }
     *   onAction gets the name of the button, or 'timeout'.
     */
    push(card) {
        this.queue.push({ ...card, id: this.nextId++, addedAt: Date.now() });
        this._next();
    }

    hold(held) {
        if (this.held === held) return;
        this.held = held;
        if (!held) this._next();
    }

    act(id, action) {
        if (!this.current || this.current.id !== id) return;
        const card = this.current;
        clearTimeout(this.timer);
        this.current = null;
        if (card.onAction) card.onAction(action);
        this._next();
    }

    /** You are answering it now, so it does not close by itself any more. */
    stay(id) {
        if (!this.current || this.current.id !== id) return;
        clearTimeout(this.timer);
        this.current.seconds = 0;
    }

    clear() {
        clearTimeout(this.timer);
        this.queue = [];
        this.current = null;
        this.view.hide();
    }

    /** What the card window needs to know. */
    visible() {
        if (!this.current) return null;
        const { onAction, addedAt, ...card } = this.current;
        return card;
    }

    _next() {
        if (this.current) return;
        this.queue = this.queue.filter((card) => Date.now() - card.addedAt < (card.keepFor || TOO_OLD));
        // A card about a running break is always shown, everything else can wait.
        const index = this.queue.findIndex((card) => !this.held || card.urgent);
        if (index < 0) {
            this.view.hide();
            return;
        }
        const [card] = this.queue.splice(index, 1);
        this.current = card;
        if (card.seconds) {
            card.endsAt = Date.now() + card.seconds * 1000;
            this.timer = setTimeout(() => this.act(card.id, 'timeout'), card.seconds * 1000);
        }
        this.view.show();
    }
}

module.exports = Notices;
