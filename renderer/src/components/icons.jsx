/** Icons for parts of the body, in the same style as the other icons. */
const icon = (lines) => function BodyIcon({ size = 24, strokeWidth = 2 }) {
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{lines}</svg>;
};

export const Neck = icon(<><circle cx="12" cy="7" r="4.6" /><path d="M9.6 11v3.4c0 1.5-1 2.5-2.6 3.1l-3.4 1.2M14.4 11v3.4c0 1.5 1 2.5 2.6 3.1l3.4 1.2" /></>);
export const Shoulders = icon(<><circle cx="12" cy="6" r="3.4" /><path d="M3.2 20v-2.4a5 5 0 0 1 5-5h7.6a5 5 0 0 1 5 5V20" /><path d="M7.6 20v-2.6M16.4 20v-2.6" /></>);
export const Spine = icon(<><path d="M12.6 2.8c-3 2.7-2.6 5.2 0 7.8s2.9 6.4-.6 10.6" /><path d="M8.8 5.4h5.6M8.8 9.2h5.6M11 13.2h5.6M10.6 17.2h5.6" /></>);
