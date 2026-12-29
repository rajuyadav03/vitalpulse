/**
 * Which stretch to show now. The clock of a computer can jump, so the result always stays inside the list.
 * @returns {{ index: number, done: number, part: number }} done: the whole break, part: this stretch, both from 0 to 1
 */
export function breakProgress(left, seconds, steps) {
    const done = Math.min(1, Math.max(0, 1 - left / seconds));
    const index = Math.min(Math.max(0, steps - 1), Math.floor(done * steps));
    return { done, index, part: steps ? Math.min(1, done * steps - index) : done };
}
