// A hard conflict needs strong evidence. A softer "worth a look" needs less.
export const MIN_CONFIDENCE = { contradicts: 0.75, threatens: 0.55 } as const;
export const MAX_ASSUMPTIONS_PER_CHECK = 40;

// A ticket's flag is only removed when the model is no longer even mildly
// concerned (below this). Stops a borderline ticket flip-flopping between runs.
export const RESOLVE_BELOW = 0.4;
