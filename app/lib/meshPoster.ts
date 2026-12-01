/**
 * Saved first frame of the hero mesh gradient (see components/dashboard/MeshGradient.tsx).
 * Kept separate so root.tsx can inline the script without pulling in the three.js chunk.
 * Bump the version when the shader scene or IDLE palette changes so browsers drop the stale poster.
 */
export const MESH_POSTER_KEY = "mo-mesh-poster-v3";

/** Runs in <head> before first paint: exposes the saved frame as the --mesh-poster CSS var. */
export const MESH_POSTER_SCRIPT = `try{var p=localStorage.getItem("${MESH_POSTER_KEY}");if(p)document.documentElement.style.setProperty("--mesh-poster",'url("'+p+'")')}catch(e){}`;
