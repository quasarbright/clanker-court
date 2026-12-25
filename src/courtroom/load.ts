// three.js is most of the download, so each scene is fetched on its own. The courtroom comes while
// the player reads the case file.
export const loadStage = () => import("./stage");

// The name is drawn onto the building, so its font has to be there first.
export async function loadSteps() {
  const [scene] = await Promise.all([import("./steps"), document.fonts.load('700 40px "Zilla Slab"').catch(() => {})]);
  return scene;
}
