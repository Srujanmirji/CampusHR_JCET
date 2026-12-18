// Vercel serves this as the single /api function. vercel.json rewrites
// /api/v1/* and /iclock/* (biometric devices) to it; Express does the routing.
export { default } from '../backend/dist/handler.js';
