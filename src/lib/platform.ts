/** True in the Android build (and in a browser preview started with VITE_PHONE=1): the phone layout is used. Fixed at build time. */
export const isPhone: boolean = typeof __PHONE__ !== 'undefined' && __PHONE__;
